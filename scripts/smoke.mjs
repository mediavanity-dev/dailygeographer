// Headless walk-through, run before every app build: npm run build && npm run smoke
//  1. The website (site/): guess, the day's page, passport, past days, about.
//  2. The iPhone app (www/) with a stand-in for the native plugin: no analytics, data read from
//     dailygeographer.com, links open in the in-app browser, the coffee, and the passport surviving a
//     web-storage purge (it lives in a native file).
// Today's data is the newest local day that has the current fields, re-dated to today.
import { createServer } from 'node:http';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const today = new Date().toISOString().slice(0, 10);
const dataDir = join(root, 'site', 'data');
const fixtureFile = readdirSync(dataDir).filter((f) => /^\d{4}-\d\d-\d\d\.json$/.test(f)).sort().reverse()
  .find((f) => JSON.parse(readFileSync(join(dataDir, f), 'utf8')).capital);
const fixture = { ...JSON.parse(readFileSync(join(dataDir, fixtureFile), 'utf8')), date: today };
const index = JSON.parse(readFileSync(join(dataDir, 'index.json'), 'utf8')).filter((d) => d.date < today && d.qid !== fixture.qid);
index.unshift({ date: today, qid: fixture.qid, name: fixture.name, code: fixture.code });
console.log(`Today stands in as ${fixture.name} (from ${fixtureFile})`);

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
function data(path) {
  if (path === `/data/${today}.json`) return JSON.stringify(fixture);
  if (path === '/data/index.json') return JSON.stringify(index);
  const f = join(root, 'site', path);
  return existsSync(f) ? readFileSync(f) : null;
}
const serve = (dir) => createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const body = p.startsWith('/data/') ? data(p) : existsSync(join(dir, p)) ? readFileSync(join(dir, p)) : null;
  if (!body) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' }); r.end(body);
}).listen(0);

const browser = await chromium.launch({ channel: 'msedge' });
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'en-GB' };
const watch = (page) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  return errors;
};
const others = index.filter((d) => d.code !== fixture.code && d.date < today);
const wrongName = JSON.parse(readFileSync(join(root, 'site', 'places.json'), 'utf8')).find((p) => p.code !== fixture.code && !(fixture.neighbours ?? []).some((n) => n.code === p.code)).name;

// ---------- 1. the website ----------
{
  const server = serve(join(root, 'site'));
  const url = `http://127.0.0.1:${server.address().port}/`;
  const context = await browser.newContext(phone);
  await context.route(/googletagmanager|wikimedia/, (r) => r.abort());
  const page = await context.newPage();
  const errors = watch(page);
  await page.goto(url);
  await page.waitForSelector('.cover');
  await page.click('button:has-text("Guess it")');
  await page.waitForSelector('.clues li');
  await page.fill('.guess-input input', wrongName.slice(0, 5));
  await page.click(`.suggest button:has-text("${wrongName}")`);
  assert.equal((await page.$$('.clues li')).length, 2, 'a wrong guess shows the next clue');
  await page.reload();
  await page.waitForSelector('.clues li');
  assert.equal((await page.$$('.clues li')).length, 2, 'the guess in progress survives a reload');
  await page.fill('.guess-input input', fixture.name);
  await page.press('.guess-input input', 'Enter');
  await page.waitForSelector('.result');
  assert.match(await page.textContent('.result h2'), /Found it with 2 clues/);
  await page.click('.guess .btn.primary');
  await page.waitForSelector('.day .map.locator');
  assert.match(await page.textContent('.now'), /Right now there/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll');
  await page.click('[data-tab=passport]');
  await page.waitForSelector('.stamps li');
  assert.match(await page.textContent('.passport .lede'), /1 of 243 places met · 1 guessed/);
  await page.click('[data-tab=past]');
  await page.waitForSelector('.days li');
  if (others.length) {
    assert.match(await page.textContent('.days'), /Not met yet/, 'unmet past days stay hidden');
    await page.click('.days li:nth-child(2) a');
    await page.click('button:has-text("Guess it")');
    await page.click('button:has-text("Just show me")');
    await page.waitForSelector('.day .kicker');
  }
  await page.click('[data-tab=about]');
  assert.equal(await page.isVisible('.coffee'), false, 'no coffee on the website');
  await page.uncheck('.toggle input');
  await page.click('[data-tab=past]');
  await page.waitForSelector('.days li');
  if (others[1]) assert.match(await page.textContent('.days'), new RegExp(others[1].name), 'with guessing off, past days show their names');
  assert.deepEqual(errors, []);
  await context.close();
  server.close();
  console.log('website: passed');
}

// ---------- 2. the iPhone app ----------
{
  const server = serve(join(root, 'www'));
  const url = `http://127.0.0.1:${server.address().port}/`;
  const st = { files: {}, calls: [] };
  const open = async () => {
    const context = await browser.newContext(phone);
    const requests = [];
    context.on('request', (r) => requests.push(r.url()));
    await context.exposeFunction('__native', (name, args) => {
      st.calls.push([name, args]);
      if (name === 'readFile') return { text: st.files[args.name] ?? null };
      if (name === 'writeFile') { st.files[args.name] = args.text; return {}; }
      if (name === 'coffeePrice') return { price: '$2.99' };
      if (name === 'buyCoffee') return { ok: true };
      if (name === 'appInfo') return { version: '1.0', build: '1' };
      return {};
    });
    await context.addInitScript(() => (window.Capacitor = { isNativePlatform: () => true }));
    await context.route('**/js/vendor/capacitor-core.js', (route) => route.fulfill({ contentType: 'text/javascript',
      body: 'export const registerPlugin = () => new Proxy({}, { get: (_, k) => (args) => window.__native(String(k), args ?? {}) });' }));
    // The app reads its days from the website.
    await context.route('https://dailygeographer.com/**', (route) => {
      const body = data(new URL(route.request().url()).pathname);
      return body ? route.fulfill({ contentType: 'application/json', body, headers: { 'access-control-allow-origin': '*' } }) : route.fulfill({ status: 404 });
    });
    await context.route(/wikimedia/, (r) => r.abort());
    const page = await context.newPage();
    return { context, page, requests, errors: watch(page) };
  };

  let { context, page, requests, errors } = await open();
  await page.goto(url);
  await page.waitForSelector('.cover');
  await page.click('button:has-text("Show me")');
  await page.waitForSelector('.day .map.locator');
  assert.ok(requests.some((u) => u.startsWith(`https://dailygeographer.com/data/${today}.json`)), 'the day comes from dailygeographer.com');
  assert.ok(!requests.some((u) => /googletagmanager|google-analytics/.test(u)), 'no analytics in the app');
  await page.click('.panel summary:has-text("About")');
  await page.click('.panel a[target=_blank]');
  assert.ok(st.calls.some(([n, a]) => n === 'openLink' && /wikipedia/.test(a.url)), 'links open in the in-app browser');
  await page.click('button:has-text("Share this place")');
  assert.ok(st.calls.some(([n, a]) => n === 'shareText' && a.url.includes(`#/day/${today}`)), 'share sends a link to the day');
  await page.click('[data-tab=about]');
  await page.waitForSelector('.coffee');
  assert.match(await page.textContent('.coffee .btn'), /Buy me a cup of coffee · \$2\.99/);
  await page.click('.coffee .btn');
  await page.waitForFunction(() => /Thank you/.test(document.querySelector('.coffee [role=status]').textContent));
  assert.ok(JSON.parse(st.files['record.json']).met[fixture.code], 'the passport is written to the native file');
  assert.deepEqual(errors, []);
  await context.close();

  // A new launch with empty web storage: the passport comes back from the native file.
  ({ context, page, errors } = await open());
  await page.goto(url + '#/passport');
  await page.waitForSelector('.stamps li');
  assert.match(await page.textContent('.stamps'), new RegExp(fixture.name), 'passport restored from the native file');
  await page.click('[data-tab=about]');
  assert.match(await page.textContent('.coffee'), /Thank you for the coffee/);
  assert.deepEqual(errors, []);
  await context.close();
  server.close();
  console.log('app: passed');
}

await browser.close();
console.log('smoke: all runs passed');
