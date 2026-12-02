// App Store screenshots: the real page (site/, with its data) played through scripts/screenshot-scenes.mjs, then framed
// under a caption. Writes opaque PNGs to fastlane/screenshots/en-US:
//   iPhone 6.3"  1206x2622 (402x874 points at 3x)   always
//   iPad 13"     2064x2752 (1032x1376 points at 2x)  when store-captions.json says "ipad": true
// and fastlane/review/contact-sheet.png. Captions live in scripts/store-captions.json, one per scene, in order.
//   node scripts/store-screenshots.mjs   (needs network for the flag images)
// Look at every image before uploading.
import { createServer } from 'node:http';
import { readFile, mkdir, rm } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const www = join(root, 'site');
const cfg = JSON.parse(readFileSync(join(root, 'scripts', 'store-captions.json'), 'utf8'));
const outDir = join(root, 'fastlane', 'screenshots', 'en-US');
await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });
await mkdir(join(root, 'fastlane', 'review'), { recursive: true });
const TYPES = { '.json': 'application/json', '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = createServer(async (req, res) => {
  const p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^[\\/]+/, '') || 'index.html';
  try { const body = await readFile(join(www, p)); res.writeHead(200, { 'content-type': TYPES[extname(p)] ?? 'application/octet-stream' }).end(body); }
  catch { res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ channel: 'msedge' });
const { scenes } = await import(new URL('./screenshot-scenes.mjs', import.meta.url));

const DEVICES = {
  iPhone: { w: 402, h: 874, dpr: 3, s: 0.74, capTop: 46, devTop: 206, pad: 22, h1: 29, sub: 15, r: 40, bezel: 7, mobile: true },
  iPad: { w: 1032, h: 1376, dpr: 2, s: 0.74, capTop: 64, devTop: 250, pad: 90, h1: 50, sub: 22, r: 28, bezel: 9, mobile: false },
};
const [c1, c2, accent] = cfg.colors;
const frame = (d, cap, img) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>
html,body{margin:0;width:${d.w}px;height:${d.h}px;overflow:hidden;background:radial-gradient(120% 70% at 50% 0%,${c1} 0%,${c2} 64%);font-family:system-ui,-apple-system,"Segoe UI",sans-serif;color:#f4f7fa}
.cap{position:absolute;left:0;right:0;top:${d.capTop}px;text-align:center;padding:0 ${d.pad}px}
h1{margin:0;font-weight:800;font-size:${d.h1}px;line-height:1.08;letter-spacing:-.02em;text-wrap:balance}
h1 em{font-style:normal;color:${accent}}
p{margin:${d.h1 * 0.32}px 0 0;font-size:${d.sub}px;line-height:1.3;color:rgba(244,247,250,.78);text-wrap:balance}
.dev{position:absolute;left:50%;top:${d.devTop}px;width:${d.w * d.s}px;height:${d.h * d.s}px;transform:translateX(-50%);border-radius:${d.r}px;overflow:hidden;
box-shadow:0 0 0 ${d.bezel}px #05080c,0 0 0 ${d.bezel + 2}px rgba(255,255,255,.25),0 30px 80px rgba(0,0,0,.5)}
img{width:100%;height:100%;display:block}
</style><div class="cap"><h1>${cap.h}</h1><p>${cap.p}</p></div><div class="dev"><img src="${img}"></div>`;

const made = [];
for (const [name, d] of Object.entries(DEVICES)) {
  if (name === 'iPad' && !cfg.ipad) continue;
  const ctx = await browser.newContext({ viewport: { width: d.w, height: d.h }, deviceScaleFactor: d.dpr, isMobile: d.mobile, hasTouch: true, locale: 'en-US', timezoneId: 'America/New_York', colorScheme: cfg.scheme || 'light' });
  await ctx.route(/googletagmanager/, (r) => r.abort());
  if (cfg.init) await ctx.addInitScript(cfg.init);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.error('page error:', String(e)));
  const raw = [];
  // Windows has no flag emoji: borrow Google's Noto Color Emoji for the screenshots (iPhones show Apple's).
  await page.addInitScript(() => addEventListener('DOMContentLoaded', () => {
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Noto+Color+Emoji&display=block'; document.head.append(l);
    const st = document.createElement('style'); st.textContent = 'body, .chip, .stamp-flag, .days-flag, .result-flag, .clue-emoji, .hero-flag.emoji { font-family: system-ui, -apple-system, "Segoe UI", "Noto Color Emoji", sans-serif; }'; document.head.append(st);
  }));
  const shot = async (n) => { await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(300); await page.addStyleTag({ content: '#toast, .toast { visibility: hidden !important; }' }); raw.push([n, await page.screenshot({ type: 'png' })]); };
  const go = async (q = '') => { await page.goto(base + q); await page.waitForSelector(cfg.ready || '#app > *'); };
  await scenes({ page, go, shot });
  await ctx.close();
  if (raw.length !== cfg.captions.length) throw new Error(`${raw.length} scenes but ${cfg.captions.length} captions`);
  const fctx = await browser.newContext({ viewport: { width: d.w, height: d.h }, deviceScaleFactor: d.dpr });
  const fp = await fctx.newPage();
  for (const [i, [n, buf]] of raw.entries()) {
    if (cfg.skip && cfg.skip.includes(n)) continue;
    await fp.setContent(frame(d, cfg.captions[i], 'data:image/png;base64,' + buf.toString('base64')), { waitUntil: 'load' });
    await fp.waitForTimeout(150);
    const out = join(outDir, `${name}-${i + 1}-${n}.png`);
    await sharp(await fp.screenshot({ type: 'png' })).removeAlpha().png().toFile(out);
    made.push(out);
  }
  await fctx.close();
  console.log(`${name}: ${raw.length} screenshots`);
}
// a contact sheet to look at
const tiles = await Promise.all(made.map((f) => sharp(f).resize({ height: 600 }).toBuffer({ resolveWithObject: true })));
let x = 0; const comp = tiles.map((t) => { const o = { input: t.data, left: x, top: 0 }; x += t.info.width + 10; return o; });
await sharp({ create: { width: x, height: 600, channels: 3, background: '#333' } }).composite(comp).png().toFile(join(root, 'fastlane', 'review', 'contact-sheet.png'));
await browser.close();
server.close();
