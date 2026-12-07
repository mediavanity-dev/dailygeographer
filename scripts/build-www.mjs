// Builds www/, the copy of the site that Capacitor bundles into the iPhone app.
//  - Copies site/ without data/ (the app reads each day from dailygeographer.com, like the website).
//  - Removes the website's analytics and adds a content security policy that allows only the site's own
//    data, Wikimedia's flag images and nothing else, keeping the privacy label at "Data Not Collected".
//  - Vendors @capacitor/core so js/native.js can reach the app's own plugin.
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, copyFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'site');
const out = join(root, 'www');

rmSync(out, { recursive: true, force: true });
cpSync(src, out, { recursive: true, filter: (p) => !['data', 'CNAME'].includes(relative(src, p).split(sep)[0]) });
mkdirSync(join(out, 'js', 'vendor'), { recursive: true });
copyFileSync(join(root, 'node_modules', '@capacitor', 'core', 'dist', 'index.js'), join(out, 'js', 'vendor', 'capacitor-core.js'));

let html = readFileSync(join(src, 'index.html'), 'utf8');
const before = html;
html = html.replace(/<!-- analytics:[\s\S]*?<!-- \/analytics -->\n?/, '');
if (html === before) throw new Error('index.html: the analytics block markers were not found');
html = html.replace(/<!-- Safari's Smart App Banner[^\n]*\n<meta name="apple-itunes-app"[^\n]*\n/, '');
if (/apple-itunes-app/.test(html)) throw new Error('index.html: could not remove the Smart App Banner');
html = html.replace('initial-scale=1, viewport-fit=cover', 'initial-scale=1, viewport-fit=cover, user-scalable=no');
html = html.replace('<meta charset="utf-8">', `<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; connect-src 'self' https://dailygeographer.com; img-src 'self' data: https://commons.wikimedia.org https://upload.wikimedia.org; style-src 'self' 'unsafe-inline'; script-src 'self'; object-src 'none'; base-uri 'none'">`);
if (!/user-scalable=no/.test(html)) throw new Error('index.html: could not turn off zoom');
writeFileSync(join(out, 'index.html'), html);

const own = [html, ...readdirSync(join(out, 'js')).filter((f) => f.endsWith('.js')).map((f) => readFileSync(join(out, 'js', f), 'utf8'))];
for (const text of own) {
  if (/googletagmanager|google-analytics|gtag\(|fonts\.googleapis/.test(text)) throw new Error('analytics or a remote font found; refusing to build');
  if (/sendBeacon|new WebSocket/.test(text)) throw new Error('an unexpected network call found; the app sends nothing');
}
console.log('Built www/');
