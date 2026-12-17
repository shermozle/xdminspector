// installer.js embeds this function only in bookmarks with sharing enabled.
function startTelemetry(mode, update, inventory) {
  if (!['usage', 'linked'].includes(mode) || navigator.globalPrivacyControl === true) return;
  const reece = location.protocol === 'https:' && /^(www\.)?reece\.(com\.au|co\.nz)$/.test(location.hostname);
  const country = reece ? (location.hostname.endsWith('.nz') ? 'NZ' : 'AU') : undefined;
  const source = reece ? 'reece' : /^(www\.)?actrol\.(com\.au|co\.nz)$/.test(location.hostname) ? 'actrol'
    : /^(www\.)?metalflex\.com\.au$/.test(location.hostname) ? 'metalflex' : 'other';
  function login() {
    if (!reece || mode !== 'linked') return;
    try {
      const layer = window.rceddl;
      if (!/^(true|yes|1)$/i.test(String(layer?.page?.isLoggedIn).trim())) return;
      const id = layer.user?.id;
      if (typeof id !== 'string' && !Number.isSafeInteger(id)) return;
      if (/^\d{3,24}$/.test(String(id)) && !/^0+$/.test(String(id))) return country + id;
    } catch { /* Unavailable data layer. */ }
  }

  // The SDK runs in a fresh opaque origin, without access to host cookies,
  // the DOM, the existing Amplitude instance or the site's storage.
  function receiver() {
    window.addEventListener('message', async e => {
      if (e.source !== parent || !e.ports[0]) return;
      const port = e.ports[0];
      try {
        const sdk = window.amplitude;
        await sdk.init('38444fc8d1f841c219bd9932ee4832bc', {
          autocapture: false, identityStorage: 'none', remoteConfig: {fetchRemoteConfig: false},
          trackingOptions: {ipAddress: false, language: false}, flushQueueSize: 1,
          enableDiagnostics: false, useBatch: false
        }).promise;
        const uploads = new Set();
        port.onmessage = async ({data}) => {
          if (data === 'finish') {
            await sdk.flush().promise;
            await Promise.allSettled(uploads);
            port.postMessage('done');
            return;
          }
          const upload = sdk.track(data).promise;
          uploads.add(upload);
          try {
            if ((await upload).code !== 200) port.postMessage('failed');
          } catch { port.postMessage('failed'); }
          finally { uploads.delete(upload); }
        };
        port.postMessage('ready');
      } catch { port.postMessage('failed'); }
    }, {once: true});
  }
  const channel = new MessageChannel();
  const frame = document.createElement('iframe');
  frame.hidden = true;
  frame.title = 'XDM Inspector usage statistics';
  frame.style.cssText = 'display:none!important';
  frame.setAttribute('sandbox', 'allow-scripts');
  frame.referrerPolicy = 'no-referrer';
  frame.srcdoc = '<!doctype html><meta name="referrer" content="no-referrer">' +
    '<script crossorigin="anonymous" integrity="sha384-NvVkH7BrdjnElqbnVcMyAmB9mZ/UXB7/5rQA0iTvtC2ou4VNElJx4JBMTrCxgKuy" src="https://cdn.amplitude.com/libs/analytics-browser-2.49.4-min.js.gz"><\/script>' +
    '<script>(' + receiver.toString() + ')()<\/script>';
  const started = Date.now();
  const initial = inventory();
  const port = channel.port1;
  let ended = false, disposed = false, ready = false, launched = false, person;
  let deadline, wait;
  const pending = [];
  function dispose(message) {
    disposed = true;
    clearTimeout(deadline);
    clearTimeout(wait);
    port.close();
    channel.port2.close();
    frame.remove();
    update(message);
  }
  function deliver(event_type, extra) {
    port.postMessage({event_type, ...(person ? {user_id: person} : {}),
      event_properties: {source, country, inspectorVersion: 2, ...extra}});
  }
  function launch() {
    if (disposed || launched) return;
    person = login();
    if (mode === 'linked' && reece && !person && !ended && Date.now() - started < 1500) {
      wait = setTimeout(launch, 150);
      return;
    }
    launched = true;
    deliver('XDM Inspector Opened', initial);
    for (const args of pending) deliver(...args);
    pending.length = 0;
    if (ready) update(person ? 'Sharing usage and your Reece ID' : 'Sharing usage only');
  }
  function track(name, extra) {
    if (disposed || ended) return;
    // Never bridge a logout or change of person on the same device.
    if (person && person !== login()) return dispose('Sharing stopped after login change');
    if (launched) deliver(name, extra);
    else pending.push([name, extra]);
  }
  port.onmessage = ({data}) => {
    if (data === 'ready') {
      ready = true;
      if (!ended) clearTimeout(deadline);
      if (launched) update(person ? 'Sharing usage and your Reece ID' : 'Sharing usage only');
    } else dispose(data === 'failed' ? 'Sharing unavailable' : 'Sharing off');
  };
  frame.onload = () => {
    frame.onload = null;
    if (!disposed) frame.contentWindow.postMessage('connect', '*', [channel.port2]);
  };
  deadline = setTimeout(() => dispose('Sharing unavailable'), 10000);
  document.documentElement.append(frame);
  launch();
  return {
    track,
    stop: () => dispose('Sharing off'),
    finish(reason, counts) {
      if (disposed || ended) return;
      track('XDM Inspector Closed', {...inventory(), ...counts, reason, elapsedSeconds: Math.round((Date.now() - started) / 1000)});
      if (disposed) return;
      ended = true;
      launch();
      port.postMessage('finish');
      clearTimeout(deadline);
      deadline = setTimeout(() => dispose('Sharing off'), 4000);
    }
  };
}
