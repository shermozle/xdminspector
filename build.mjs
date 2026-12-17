import {readFileSync, writeFileSync} from 'node:fs';
import {minify} from 'terser';

const file = name => new URL(name, import.meta.url);
const read = name => readFileSync(file(name), 'utf8');
const {code} = await minify('(' + read('xdm-inspector.js') + ')(' + read('telemetry.js') + ');', {
  ecma: 2020, format: {comments: false}
});
// Escape fragment and HTML delimiters without bloating the rest of the URL.
const url = 'javascript:' + encodeURI(code).replace(/[?#&']/g, c => '%' + c.charCodeAt(0).toString(16));
const anchor = /(<a class="bookmark" href=")[^"]*(")/g;
const html = read('index.html');
if (html.match(anchor)?.length !== 1) throw Error('Expected one bookmark link');
writeFileSync(file('index.html'), html.replace(anchor, (_, before, after) => before + url + after));
writeFileSync(file('xdm-inspector-bookmarklet.txt'), url + '\n');
