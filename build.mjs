import {readFileSync, writeFileSync} from 'node:fs';
const file = name => new URL(name, import.meta.url);
const source = readFileSync(file('xdm-inspector.js'), 'utf8').trim();
const telemetry = readFileSync(file('telemetry.js'), 'utf8').trim();
const url = 'javascript:' + encodeURIComponent('(' + source + ')(' + telemetry + ');');
writeFileSync(file('xdm-inspector-bookmarklet.txt'), url + '\n');
