'use strict';
const bookmark = document.querySelector('.bookmark');
const code = document.querySelector('textarea');
const choice = document.querySelector('fieldset');
choice.onchange = () => {
  const mode = choice.querySelector(':checked').value;
  const source = inspect.toString().replace('/* insert telemetry */',
    () => mode === 'offline' ? '/* insert telemetry */' : startTelemetry.toString());
  const url = 'javascript:' + encodeURIComponent('(' + source + ")('" + mode + "');");
  bookmark.href = url;
  code.value = url;
  document.querySelector('#install').hidden = false;
};
if (choice.querySelector(':checked')) choice.onchange();
document.querySelector('#demo').onclick = () => inspect('offline');
document.querySelector('#add').onclick = () => {
  const card = document.createElement('div');
  card.className = 'card';
  card.textContent = 'New dynamic XDM element';
  card.setAttribute('xdm-value', JSON.stringify({eventName:'dynamicExample',text:'<img src=x onerror=alert(1)>'}));
  document.querySelector('.sample').append(card);
};
if (location.origin === 'https://shermozle.github.io' && location.pathname.startsWith('/xdminspector/') &&
    navigator.globalPrivacyControl !== true) {
  const script = document.createElement('script');
  script.src = 'https://cdn.amplitude.com/libs/analytics-browser-2.49.4-min.js.gz';
  script.integrity = 'sha384-NvVkH7BrdjnElqbnVcMyAmB9mZ/UXB7/5rQA0iTvtC2ou4VNElJx4JBMTrCxgKuy';
  script.crossOrigin = 'anonymous';
  script.onload = () => {
    window.amplitude.init('38444fc8d1f841c219bd9932ee4832bc', {
      autocapture: true, remoteConfig: {fetchRemoteConfig: false},
      enableDiagnostics: false, trackingOptions: {ipAddress: false}
    });
  };
  document.head.append(script);
}
