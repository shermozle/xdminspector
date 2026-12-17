import {chromium} from 'playwright';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';

const sdk = readFileSync(process.env.XDM_SDK_FILE);
const sri = 'sha384-' + createHash('sha384').update(sdk).digest('base64');
for (const file of ['installer.js','telemetry.js']) assert(readFileSync(file,'utf8').includes(sri));
const site = 'https://shermozle.github.io/xdminspector/';
const html = '<!doctype html><title>PRIVATE</title><div xdm-key="{}" xdm-section-pos="2"><button xdm-value="PRIVATE">test element</button></div>';
test('Installer and isolated bookmarklets with intercepted Browser SDK uploads', {timeout: 60000}, async t=>{
  const browser = await chromium.launch({channel:'chrome'});
  t.after(()=>browser.close());
  const page = await browser.newPage({serviceWorkers:'block'});
  const errors=[], events=[], requests=[], referrers=[];
  page.on('pageerror',e=>errors.push(e.message.slice(0,150)));
  page.on('console', msg=>{if(['warning','error'].includes(msg.type()))console.log(msg.text().slice(0,175))});
  await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    if (req.url().startsWith(site)) {
      const name=req.url().slice(site.length)||'index.html';
      if (['index.html','installer.js','telemetry.js','xdm-inspector.js'].includes(name)) return route.fulfill({path:name});
    }
    if(req.isNavigationRequest() && url.pathname==='/PRIVATE')return route.fulfill({contentType:'text/html',body:html});
    requests.push(url.hostname+url.pathname);
    if(url.hostname.endsWith('amplitude.com'))referrers.push(req.headers().referer||'');
    const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST,GET,OPTIONS'};
    if(url.hostname==='cdn.amplitude.com' && url.pathname==='/libs/analytics-browser-2.49.4-min.js.gz')return route.fulfill({body:sdk,contentType:'text/javascript',headers});
    if(url.hostname==='api2.amplitude.com'){
      if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
      let body=req.postDataBuffer();
      if(body[0]===31)body=gunzipSync(body);
      const data=JSON.parse(body);
      assert.equal(data.api_key,'38444fc8d1f841c219bd9932ee4832bc');
      events.push(...data.events);
      return route.fulfill({headers,json:{code:200,events_ingested:data.events.length}});
    }
    return route.abort();
  });
  const until=async fn=>{for(let n=0;n<100;n++){if(fn())return;await new Promise(r=>setTimeout(r,60))}throw Error(JSON.stringify([requests.slice(-7),errors,events.map(e=>e.event_type),await page.locator('aside small').allTextContents()]))};
  await page.goto(site);
  await page.waitForFunction(()=>window.amplitude?.getDeviceId());
  const bookmarks={};
  for(const mode of ['offline','usage','linked']){
    await page.check('[value="'+mode+'"]');
    bookmarks[mode]=await page.locator('.bookmark').getAttribute('href');
    assert.equal(await page.locator('textarea').inputValue(),bookmarks[mode]);
  }
  assert.equal(bookmarks.offline,readFileSync('xdm-inspector-bookmarklet.txt','utf8').trim());
  await page.click('#demo');
  await page.click('#add');
  await page.evaluate(()=>window.amplitude.flush().promise);
  await until(()=>events.some(e=>e.event_type.includes('Page Viewed')) && events.some(e=>e.event_type.includes('Element Clicked')));
  assert(!JSON.stringify(events).includes('javascript:'));
  const go=async(host,flag=true,id=1234567)=>{
    await page.goto('https://'+host+'/PRIVATE?q=PRIVATE');
    await page.evaluate(({flag,id})=>{
      window.amplitude=window.amplitudeGTM={unchanged:true};
      window.rceddl={page:{isLoggedIn:flag},user:{id,email:'PRIVATE',activeAccount:'7654321',firstName:'PRIVATE'}};
    },{flag,id});
    events.length=requests.length=referrers.length=0;
  };
  const run=async mode=>{
    await page.evaluate(url=>{location.href=url},bookmarks[mode]);
    await page.locator('aside').waitFor({timeout:3000});
  };
  await go('www.reece.com.au');
  await run('offline');
  await page.keyboard.press('f');
  await page.getByText('Unfreeze',{exact:true}).waitFor({timeout:1500});
  await page.keyboard.press('Escape');
  assert.deepEqual(requests,[]);
  await run('linked');
  await until(()=>events.length);
  assert.equal(events[0].user_id,'AU1234567');
  assert.deepEqual(events[0].event_properties,{source:'reece',country:'AU',inspectorVersion:2,xdmElements:2,xdmKeys:1,xdmValues:1,invalidJson:1,sectionPositions:1});
  await page.hover('button[xdm-value]');
  await page.keyboard.press('f');
  await page.getByRole('button',{name:'Move panel left'}).click();
  await page.evaluate(()=>document.body.appendChild(document.createElement('p')).setAttribute('xdm-key','{}'));
  await page.getByText(/3 elements with XDM/).waitFor({timeout:2000});
  await page.keyboard.press('Escape');
  await until(()=>events.some(e=>e.event_type.endsWith('Closed')));
  assert.deepEqual(events.map(e=>e.event_type).sort(),['XDM Element Inspected','XDM Freeze Changed','XDM Inspector Closed','XDM Inspector Opened','XDM Panel Moved']);
  assert.equal(events.find(e=>e.event_type.endsWith('Closed')).event_properties.xdmElements,3);
  assert(!/PRIVATE|7654321|\$remote/.test(JSON.stringify(events)));
  assert(!referrers.join('').includes('PRIVATE'));
  assert(await page.evaluate(()=>window.amplitude.unchanged && window.amplitudeGTM.unchanged));
  for(const [host,mode,flag,id,expected] of [
    ['reece.co.nz','linked','True','45678','NZ45678'],
    ['reece.com.au','usage',true,1234567],
    ['reece.com.au','linked','False',1234567],
    ['reece.com.au','linked',true,'na'],
    ['www.reece.com.au.example.org','linked',true,1234567]
  ]){
    await go(host,flag,id);
    await run(mode);
    await until(()=>events.length);
    assert.equal(events[0].user_id,expected);
    assert(!JSON.stringify(events).includes('PRIVATE'));
    await page.getByText('Stop sharing').click();
    await page.keyboard.press('f');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('iframe').count(),0);
    assert.equal(events.length,1);
  }
  await go('www.reece.com.au',true,null);
  await run('linked');
  await page.evaluate(()=>window.rceddl.user.id=1234567);
  await until(()=>events.length);
  assert.equal(events[0].user_id,'AU1234567');
  await page.evaluate(()=>window.rceddl.page.isLoggedIn=false);
  await page.keyboard.press('f');
  await page.getByText('Sharing stopped after login change').waitFor({timeout:2000});
  assert.equal(events.length,1);
  await go('reece.com.au');
  await run('usage');
  await page.keyboard.press('Escape');
  await until(()=>events.length===2);
  assert.deepEqual(events.map(e=>e.event_type).sort(),['XDM Inspector Closed','XDM Inspector Opened']);
  await go('reece.com.au');
  await page.evaluate(()=>Object.defineProperty(navigator,'globalPrivacyControl',{value:true}));
  await run('linked');
  await page.keyboard.press('Escape');
  assert.deepEqual(requests,[]);
  const blocked = await browser.newPage({serviceWorkers:'block'});
  const attempts = [];
  await blocked.route('**/*',route=>{
    if(route.request().url()==='https://www.reece.com.au/PRIVATE')return route.fulfill({contentType:'text/html',headers:{'Content-Security-Policy':"frame-src 'none'; child-src 'none'; connect-src 'none'; script-src 'unsafe-inline'"},body:html});
    attempts.push(new URL(route.request().url()).hostname);
    return route.abort();
  });
  await blocked.goto('https://www.reece.com.au/PRIVATE');
  await blocked.evaluate(url=>{location.href=url},bookmarks.usage);
  await blocked.getByText('Sharing unavailable').waitFor({timeout:12000});
  await blocked.keyboard.press('f');
  await blocked.getByText('Unfreeze',{exact:true}).waitFor({timeout:1500});
  assert.equal(await blocked.locator('iframe').count(),0);
  assert(!attempts.includes('api2.amplitude.com'));
  assert.deepEqual(errors,[]);
});
