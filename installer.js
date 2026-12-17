'use strict';
const tutorial = document.querySelector('.tutorial');
const player = document.querySelector('#player');
const video = player.querySelector('video');
if (player.showModal) {
  tutorial.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    player.showModal();
    video.play().catch(() => { /* Native controls remain available. */ });
  });
  player.querySelector('button').onclick = () => player.close();
  player.addEventListener('click', event => {
    if (event.target === player) player.close();
  });
  player.addEventListener('close', () => {
    video.pause();
    video.currentTime = 0;
    tutorial.focus({preventScroll:true});
  });
}
document.querySelector('#demo').onclick = () => inspect();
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
