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
const expected = readFileSync('xdm-inspector-bookmarklet.txt','utf8').trim();
async function dragBookmark(page) {
  const link = page.locator('.bookmark');
  assert.equal(await link.evaluate(el=>el.draggable),true);
  assert.equal(await link.getAttribute('href'),expected);
  assert(expected.length <= 13341, 'Keep the URL within the original working bookmark length');
  await page.evaluate(()=>{
    const target = document.querySelector('h1');
    // Chrome sanitises javascript: URIs dropped onto web pages. Check the
    // original URL at dragstart and the plain-text payload at the drop target.
    document.querySelector('.bookmark').addEventListener('dragstart',e=>{
      window.draggedUrl = e.dataTransfer.getData('text/uri-list');
    },{once:true});
    target.addEventListener('dragover',e=>e.preventDefault());
    target.addEventListener('drop',e=>{
      e.preventDefault();
      window.droppedBookmark = e.dataTransfer.getData('text/plain');
    });
  });
  await link.dragTo(page.locator('h1'),{timeout:4000});
  const payload = await page.evaluate(()=>window.droppedBookmark);
  assert(await page.evaluate(()=>window.draggedUrl===window.droppedBookmark),'Drag URL and dropped text should match');
  assert.equal(payload?.length,expected.length,'Drag should deliver the complete URL');
  assert(payload===expected,'Drag must preserve the exact bookmark');
  return payload;
}
test('Tutorial plays at viewport size and closes on desktop and mobile',async t=>{
  const browser=await chromium.launch({channel:'chrome'});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.goto(new URL('index.html',import.meta.url).href);
  const preview=page.getByRole('link',{name:/How to save the bookmarklet/});
  const modal=page.getByRole('dialog');
  for(const [width,height] of [[1280,800],[375,812]]){
    await page.setViewportSize({width,height});
    assert(await page.locator('.preview img').evaluate(img=>img.naturalWidth>0));
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await preview.click();
    await page.waitForFunction(()=>document.querySelector('video').currentTime>0,null,{timeout:4500});
    const rect=await modal.boundingBox();
    assert(rect.x>=0 && rect.y>=0 && rect.x+rect.width<=width+1 && rect.y+rect.height<=height+1);
    assert(rect.width>width*0.9 || rect.height>height*0.9);
    if(width>500)await page.keyboard.press('Escape');
    else await modal.getByRole('button',{name:'Close'}).click();
    await page.waitForFunction(()=>document.activeElement.matches('.tutorial')&&document.querySelector('video').paused&&document.querySelector('video').currentTime===0,null,{timeout:2000});
  }
});
test('Static installation link works even if the installer scripts are blocked',async t=>{
  const browser=await chromium.launch({channel:'chrome'});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.route('**/*',route=>route.request().url()===site
    ? route.fulfill({path:'index.html'}) : route.abort());
  await page.goto(site);
  await dragBookmark(page);
});
const html = '<!doctype html><title>PRIVATE</title><div xdm-key=\'{"componentName":"Carousel"}\'  xdm-section-pos="2"><button xdm-value=\'{"type":"card","title":"Tapware","extra":"PRIVATE"}\' >test element</button></div>';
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
      if (['index.html','installer.js','telemetry.js','xdm-inspector.js','save-bookmarklet.jpg','save-bookmarklet.mp4'].includes(name)) return route.fulfill({path:name});
    }
    if(req.isNavigationRequest() && ['/new-arrivals','/product/taps','/articles/taps','/max/PRIVATE'].includes(url.pathname))return route.fulfill({contentType:'text/html',body:html});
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
  assert.equal(await page.locator('input[type=radio],select').count(),0);
  assert.equal(await page.locator('a[href^="javascript:"]').count(),1);
  assert(await page.locator('.bookmark').isVisible());
  const bookmark = await dragBookmark(page);
  await page.click('#demo');
  await page.click('#add');
  await page.evaluate(()=>window.amplitude.flush().promise);
  await until(()=>events.some(e=>e.event_type.includes('Page Viewed')) && events.some(e=>e.event_type.includes('Element Clicked')));
  assert(!JSON.stringify(events).includes('javascript:'));
  const go=async(host,flag=true,id=1234567,path="/new-arrivals")=>{
    await page.goto('https://'+host+path+'?q=PRIVATE#PRIVATE');
    await page.evaluate(({flag,id})=>{
      window.amplitude=window.amplitudeGTM={unchanged:true};
      window.rceddl={page:{isLoggedIn:flag},user:{id,email:'PRIVATE',activeAccount:'7654321',firstName:'PRIVATE'}};
    },{flag,id});
    events.length=requests.length=referrers.length=0;
  };
  const run=async (share=true)=>{
    await page.evaluate(url=>{location.href=url},bookmark);
    await page.locator('aside').waitFor({timeout:3000});
    const button=page.getByRole('button',{name:/^Stop sharing/});
    assert.equal(await button.count(),share?1:0);
    if(!share) assert.deepEqual(requests,[]);
  };
  await go('www.reece.com.au');
  await run();
  await until(()=>events.length);
  assert.equal(events[0].event_type,'XDM Inspector Opened');
  assert.equal(events[0].user_id,undefined);
  assert.deepEqual(events[0].event_properties,{source:'reece',country:'AU',pageUrl:'https://www.reece.com.au/new-arrivals',inspectorVersion:4,xdmElements:2,xdmKeys:1,xdmValues:1,invalidJson:0,sectionPositions:1});
  await page.hover('button[xdm-value]');
  await page.hover('div[xdm-key]',{position:{x:350,y:8}});
  await page.hover('button[xdm-value]');
  await until(()=>events.filter(e=>e.event_type==='XDM Element Inspected').length===2);
  const item=events.find(e=>e.event_properties.itemName==='Tapware');
  assert.equal(item.event_properties.componentName,'Carousel');
  assert.equal(item.event_properties.itemType,'card');
  assert.equal(item.event_properties.domPath,'html:nth-of-type(1) > body:nth-of-type(1) > div:nth-of-type(1) > button:nth-of-type(1)');
  assert(events.every(e=>e.user_id===undefined&&e.event_properties.pageUrl==='https://www.reece.com.au/new-arrivals'));
  await page.keyboard.press('f');
  await page.getByRole('button',{name:'Move panel left'}).click();
  await page.evaluate(()=>document.body.appendChild(document.createElement('p')).setAttribute('xdm-key','{}'));
  await page.getByText(/3 elements with XDM/).waitFor({timeout:2000});
  await page.keyboard.press('Escape');
  await until(()=>events.some(e=>e.event_type.endsWith('Closed')));
  assert.deepEqual(events.map(e=>e.event_type).sort(),['XDM Element Inspected','XDM Element Inspected','XDM Freeze Changed','XDM Inspector Closed','XDM Inspector Opened','XDM Panel Moved']);
  assert.equal(events.find(e=>e.event_type.endsWith('Closed')).event_properties.xdmElements,3);
  assert(!/PRIVATE|7654321|\$remote/.test(JSON.stringify(events)));
  assert(!referrers.join('').includes('PRIVATE'));
  assert(await page.evaluate(()=>window.amplitude.unchanged && window.amplitudeGTM.unchanged));
  for(const [host,path] of [['actrol.com.au'],['www.reece.com.au.example.org'],['reece.com.au','/max/PRIVATE']]){
    await go(host,true,1234567,path);
    await run(false);
    await page.hover('button[xdm-value]');
    await page.keyboard.press('Escape');
    assert.deepEqual(requests,[]);
  }
  for(const [host,flag,id,expected] of [
    ['reece.co.nz','True','45678','NZ45678'],
    ['reece.com.au','False',1234567],
    ['reece.com.au',true,'na'],
  ]){
    await go(host,flag,id);
    await run();
    await until(()=>events.length);
    assert.equal(events[0].user_id,undefined);
    await page.getByRole('button',{name:/^Link this run/}).click();
    if(expected){
      await until(()=>events.length===2);
      assert.equal(events[1].user_id,expected);
      assert.equal(events[1].event_type,'XDM Inspector ID Linked');
      assert.equal(events[0].device_id,events[1].device_id);
    } else assert(await page.getByText('No signed-in ID. Retry').isVisible());
    assert(!JSON.stringify(events).includes('PRIVATE'));
    await page.getByText('Stop sharing').click();
    await page.keyboard.press('f');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('iframe').count(),0);
    assert.equal(events.length,expected?2:1);
  }
  await go('www.reece.com.au',true,1234567,'/product/taps');
  await run();
  await until(()=>events.length);
  assert.equal(events[0].event_properties.pageUrl,'https://www.reece.com.au/product/taps');
  await page.evaluate(()=>history.pushState({},'', '/max/PRIVATE'));
  await page.keyboard.press('f');
  await page.getByText('Page changed',{exact:true}).waitFor({timeout:2000});
  assert.equal(events.length,1);
  await go('www.reece.com.au',true,null,'/articles/taps');
  await run();
  await until(()=>events.length);
  await page.getByRole('button',{name:/^Link this run/}).click();
  await page.evaluate(()=>window.rceddl.user.id=1234567);
  await page.getByText('No signed-in ID. Retry').click();
  await until(()=>events.length===2);
  assert.equal(events[1].user_id,'AU1234567');
  await page.keyboard.press('f');
  await until(()=>events.length===3);
  assert.equal(events[2].user_id,'AU1234567');
  await page.evaluate(()=>window.rceddl.page.isLoggedIn=false);
  await page.keyboard.press('f');
  await page.getByText('Sharing stopped after login change').waitFor({timeout:2000});
  assert.equal(events.length,3);
  await go('reece.com.au');
  await run();
  await page.keyboard.press('Escape');
  await until(()=>events.length===2);
  assert.deepEqual(events.map(e=>e.event_type).sort(),['XDM Inspector Closed','XDM Inspector Opened']);
  await go('reece.com.au');
  await page.evaluate(()=>Object.defineProperty(navigator,'globalPrivacyControl',{value:true}));
  await run(false);
  await page.keyboard.press('Escape');
  assert.deepEqual(requests,[]);
  const blocked = await browser.newPage({serviceWorkers:'block'});
  const attempts = [];
  await blocked.route('**/*',route=>{
    if(route.request().url()==='https://www.reece.com.au/new-arrivals')return route.fulfill({contentType:'text/html',headers:{'Content-Security-Policy':"frame-src 'none'; child-src 'none'; connect-src 'none'; script-src 'unsafe-inline'"},body:html});
    attempts.push(new URL(route.request().url()).hostname);
    return route.abort();
  });
  await blocked.goto('https://www.reece.com.au/new-arrivals');
  await blocked.evaluate(url=>{location.href=url},bookmark);
  await blocked.getByText('Sharing unavailable').waitFor({timeout:12000});
  await blocked.keyboard.press('f');
  await blocked.getByText('Unfreeze',{exact:true}).waitFor({timeout:1500});
  assert.equal(await blocked.locator('iframe').count(),0);
  assert(!attempts.includes('api2.amplitude.com'));
  assert.deepEqual(errors,[]);
});
