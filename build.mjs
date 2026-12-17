import {readFileSync, writeFileSync} from 'node:fs';
const file = name => new URL(name, import.meta.url);
const source = readFileSync(file('xdm-inspector.js'), 'utf8').trim();
writeFileSync(file('xdm-inspector-bookmarklet.txt'), 'javascript:' + encodeURIComponent('(' + source + ")('offline');") + '\n');
