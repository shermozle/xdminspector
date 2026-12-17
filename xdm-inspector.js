function inspect(startTelemetry) {
  'use strict';
  const key = '__xdmInspector_v1';
  if (window[key]) { window[key].destroy('bookmark'); return; }
  const host = document.createElement('div');
  host.id = 'xdminspector';
  host.style.cssText = 'position:fixed!important;inset:0!important;z-index:2147483647!important;pointer-events:none!important;';
  const shadow = host.attachShadow({mode: 'open'});
  const style = document.createElement('style');
  style.textContent = `
    :host{all:initial} *{box-sizing:border-box}
    canvas{position:absolute;inset:0;pointer-events:none}
    aside{position:absolute;right:12px;top:12px;width:min(470px,calc(100vw - 24px));max-height:75vh;overflow:auto;pointer-events:auto;background:#111827;color:#f9fafb;border:2px solid #22d3ee;border-radius:10px;box-shadow:0 5px 25px #0006;font:13px/1.5 ui-monospace,monospace;padding:14px;text-align:left}
    header{display:flex;gap:8px;align-items:center;flex-wrap:wrap}strong{flex:1;font-size:16px}
    button{background:#25334b;color:white;border:1px solid #8190a6;border-radius:5px;padding:5px 9px;font:inherit;cursor:pointer}button:focus-visible{outline:3px solid #facc15}
    p{margin:10px 0;color:#cbd5e1}h3{font:600 13px/1.4 ui-monospace,monospace;margin:15px 0 5px;color:#67e8f9;overflow-wrap:anywhere}
    pre{white-space:pre-wrap;overflow-wrap:anywhere;font:12px/1.5 ui-monospace,monospace;margin:5px 0;padding:9px;background:#020617;border-radius:5px;color:#fff}
    .amber{color:#fbbf24}
  `;
  const canvas = document.createElement('canvas');
  const panel = document.createElement('aside');
  panel.setAttribute('aria-label', 'XDM inspector');
  const header = document.createElement('header');
  const title = document.createElement('strong'); title.textContent = 'XDM inspector';
  const freeze = document.createElement('button'); freeze.textContent = 'Freeze';
  freeze.setAttribute('aria-pressed', 'false');
  freeze.setAttribute('aria-keyshortcuts', 'f');
  freeze.title = 'Freeze or unfreeze details (F)';
  const horizontal = document.createElement('button');
  const vertical = document.createElement('button');
  const close = document.createElement('button'); close.textContent = 'Close';
  const status = document.createElement('p');
  const help = document.createElement('p');
  help.textContent = 'Hover an outlined element. Cyan = JSON key/value; amber = other XDM attributes. Press F or Freeze to hold the details. Arrow buttons move the panel to another corner. Escape or the bookmark again closes this.';
  const share = document.createElement('button');
  const pageUrl = location.origin + location.pathname;
  const eligible = /^https:\/\/(www\.)?reece\.(com\.au|co\.nz)\/((new-arrivals|trade)\/?|(articles|product)(\/[a-z0-9-]+)*\/?)?$/i.test(pageUrl);
  share.hidden = !startTelemetry || !eligible || navigator.globalPrivacyControl === true;
  share.textContent = 'Stop sharing URL and XDM with Amplitude';
  const link = document.createElement('button');
  link.hidden = share.hidden;
  link.textContent = 'Link this run to my Reece ID';
  function update(message) {
    share.textContent = message;
    share.disabled = link.hidden = true;
    telemetry = undefined;
  }
  const details = document.createElement('div');
  header.append(title, freeze, horizontal, vertical, close); panel.append(header, status, share, link, help, details);
  shadow.append(style, canvas, panel); document.documentElement.append(host);
  let elements = [], selected = null, frozen = false, frame = 0, timer = 0, stopped = false;
  let onRight = true, onTop = true;
  const positionKey = 'xdminspector.position.v1';
  try {
    const saved = JSON.parse(window.localStorage.getItem(positionKey));
    if (saved && typeof saved.onRight === 'boolean' && typeof saved.onTop === 'boolean') {
      onRight = saved.onRight; onTop = saved.onTop;
    }
  } catch { /* Storage may be blocked or contain invalid data. Use the default corner. */ }
  const roots = new Set();
  const attrs = el => Array.from(el.attributes || []).filter(a => /(^|-)xdm($|-)/i.test(a.name));
  const parent = el => el.parentElement || el.getRootNode()?.host || null;
  const describe = el => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.getAttribute('data-component') ? ' [data-component="' + el.getAttribute('data-component') + '"]' : '');
  const format = value => { try { return JSON.stringify(JSON.parse(value), null, 2); } catch { return value; } };
  function schedule() { if (!frame && !stopped) frame = requestAnimationFrame(draw); }
  function draw() {
    frame = 0;
    const width = innerWidth, height = innerHeight, scale = Math.min(devicePixelRatio || 1, 2);
    canvas.width = width * scale; canvas.height = height * scale;
    canvas.style.width = width + 'px'; canvas.style.height = height + 'px';
    const ctx = canvas.getContext('2d'); ctx.scale(scale, scale);
    for (const el of elements) {
      if (!el.isConnected) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || r.bottom < 0 || r.right < 0 || r.top > height || r.left > width) continue;
      ctx.strokeStyle = el === selected ? '#f472b6' : (el.hasAttribute('xdm-key') || el.hasAttribute('xdm-value') ? '#06b6d4' : '#f59e0b');
      ctx.lineWidth = el === selected ? 4 : 2;
      ctx.strokeRect(r.left + 1, r.top + 1, Math.max(0, r.width - 2), Math.max(0, r.height - 2));
    }
  }
  function show(el) {
    selected = el; details.replaceChildren();
    let current = el, first = true;
    while (current && current !== host) {
      const values = attrs(current);
      if (values.length) {
        const heading = document.createElement('h3');
        heading.textContent = (first ? 'Element: ' : 'Ancestor: ') + describe(current);
        details.append(heading);
        for (const a of values) {
          const label = document.createElement('h3'); label.textContent = a.name;
          const pre = document.createElement('pre'); pre.textContent = format(a.value);
          details.append(label, pre);
        }
        first = false;
      }
      current = parent(current);
    }
    schedule();
  }
  let telemetry, inspected = 0, moves = 0, freezes = 0;
  const seen = new WeakSet();
  function inventory() {
    const stats = {xdmElements: elements.length, xdmKeys: 0, xdmValues: 0, invalidJson: 0, sectionPositions: 0};
    for (const el of elements) {
      if (el.hasAttribute('xdm-section-pos')) stats.sectionPositions++;
      for (const name of ['xdm-key','xdm-value']) {
        if (!el.hasAttribute(name)) continue;
        if (name === 'xdm-key') stats.xdmKeys++;
        else stats.xdmValues++;
        try { JSON.parse(el.getAttribute(name)); } catch { stats.invalidJson++; }
      }
    }
    return stats;
  }
  function item(el) {
    function read(node, key) {
      try { return JSON.parse(node?.getAttribute('xdm-' + key)) || {}; }
      catch { return {}; }
    }
    const value = read(el, 'value'), path = [];
    let component;
    for (let node = el; node; node = parent(node)) {
      if (!component && node.hasAttribute('xdm-key')) component = read(node, 'key');
      let index = 1;
      for (let prev = node.previousElementSibling; prev; prev = prev.previousElementSibling)
        if (prev.localName === node.localName) index++;
      path.unshift(node.localName + ':nth-of-type(' + index + ')');
      if (!node.parentElement && node.getRootNode().host) path.unshift('::shadow');
    }
    const label = s => typeof s === 'string' && /^[\p{L}\p{N} &.,()'’-]{1,96}$/u.test(s) && !/\d{5}/.test(s) ? s : undefined;
    return {
      hasKey: el.hasAttribute('xdm-key'), hasValue: el.hasAttribute('xdm-value'),
      itemType: label(value.type) || label(value.eventName) || el.localName,
      itemName: [value.title,value.name,value.linkLabel,value.buttonText,value.sectionTitle,component?.componentName].map(label).find(Boolean),
      componentName: label(component?.componentName), domPath: path.join(' > ')
    };
  }
  function hover(event) {
    if (frozen || event.composedPath().includes(host)) return;
    let el = event.composedPath().find(e => e instanceof Element);
    while (el && !attrs(el).length) el = parent(el);
    if (el && el !== selected) {
      show(el);
      if (telemetry && event.isTrusted && !seen.has(el)) {
        seen.add(el);
        inspected++;
        telemetry.track('XDM Element Inspected', item(el));
      }
    }
  }
  function scan() {
    if (stopped) return;
    elements = []; observer.disconnect(); roots.clear();
    function walk(root) {
      roots.add(root);
      for (const el of root.querySelectorAll('*')) {
        if (el === host) continue;
        if (attrs(el).length) elements.push(el);
        if (el.shadowRoot) walk(el.shadowRoot);
      }
    }
    walk(document);
    for (const root of roots) observer.observe(root, {subtree:true, childList:true, attributes:true});
    status.textContent = elements.length + ' elements with XDM attributes' + (frozen ? ' · frozen' : '');
    if (selected?.isConnected && !frozen) show(selected);
    schedule();
  }
  function toggleFreeze(method) {
    if (!frozen) freezes++;
    telemetry?.track('XDM Freeze Changed', {method, frozen: !frozen});
    frozen = !frozen;
    freeze.textContent = frozen ? 'Unfreeze' : 'Freeze';
    freeze.setAttribute('aria-pressed', String(frozen));
    status.textContent = elements.length + ' elements with XDM attributes' + (frozen ? ' · frozen' : '');
    if (!frozen && selected?.isConnected) show(selected);
  }
  function positionPanel(save = false) {
    panel.style.left = onRight ? 'auto' : '12px';
    panel.style.right = onRight ? '12px' : 'auto';
    panel.style.top = onTop ? '12px' : 'auto';
    panel.style.bottom = onTop ? 'auto' : '12px';
    horizontal.textContent = onRight ? '←' : '→';
    vertical.textContent = onTop ? '↓' : '↑';
    horizontal.title = onRight ? 'Move panel left' : 'Move panel right';
    vertical.title = onTop ? 'Move panel down' : 'Move panel up';
    horizontal.setAttribute('aria-label', horizontal.title);
    vertical.setAttribute('aria-label', vertical.title);
    if (save) {
      moves++;
      telemetry?.track('XDM Panel Moved', {onRight, onTop});
      try { window.localStorage.setItem(positionKey, JSON.stringify({onRight, onTop})); }
      catch { /* Moving the panel still works when storage is unavailable. */ }
    }
  }
  function keyboard(event) {
    if (event.key === 'Escape') { destroy('escape'); return; }
    if (event.key.toLowerCase() !== 'f' || event.repeat || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    // Let users type normally, including inside editors in open shadow roots.
    if (event.composedPath().some(el => el instanceof Element &&
      (el.matches('input, textarea, select, [role="textbox"]') || el.isContentEditable))) return;
    event.preventDefault();
    toggleFreeze('keyboard');
  }
  function leave() { destroy('pagehide'); }
  function destroy(reason = 'close') {
    if (stopped) return;
    window.removeEventListener('pagehide', leave);
    telemetry?.finish(reason, {inspected, moves, freezes});
    stopped = true; clearTimeout(timer); cancelAnimationFrame(frame); observer.disconnect();
    window.removeEventListener('pointermove', hover, true);
    window.removeEventListener('scroll', schedule, true); window.removeEventListener('resize', schedule);
    window.removeEventListener('keydown', keyboard, true); host.remove(); delete window[key];
  }
  const observer = new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(scan, 200); });
  freeze.onclick = () => toggleFreeze('button');
  horizontal.onclick = () => { onRight = !onRight; positionPanel(true); };
  vertical.onclick = () => { onTop = !onTop; positionPanel(true); };
  positionPanel();
  close.onclick = () => destroy();
  window.addEventListener('pointermove', hover, true);
  window.addEventListener('scroll', schedule, true); window.addEventListener('resize', schedule);
  window.addEventListener('keydown', keyboard, true);
  window[key] = {destroy}; scan();
  window.addEventListener('pagehide', leave);
  if (!share.hidden) {
    try { telemetry = startTelemetry(update, inventory, pageUrl); }
    catch { update('Sharing unavailable'); }
  }
  share.onclick = () => telemetry?.stop();
  link.onclick = event => {
    if (!event.isTrusted || !telemetry || stopped) return;
    if (telemetry.link()) {
      link.textContent = 'Reece ID linked';
      link.disabled = true;
    } else link.textContent = 'No signed-in ID. Retry';
  };
}
