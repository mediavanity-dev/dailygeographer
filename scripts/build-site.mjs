// Builds _site/, what GitHub Pages serves: a copy of site/ plus plain HTML that search engines can read.
//  - places/<name>/  one page for each place whose day has passed (never today's or tomorrow's: no spoilers)
//  - places/         the list of those places
//  - how-many-countries/  the guide in scripts/how-many-countries.mjs, counted from countries.json
//  - teachers/       the warm-up guide and its printable sheet, scripts/teachers.mjs
//  - index.html      the same page, with a short section under the app; today's answer and the past names are
//                    inside closed <details>, because the site hides names a reader hasn't met yet
//  - sitemap.xml     all of the above
// site/ itself is never changed, so the iPhone app's copy (scripts/build-www.mjs) has none of this.
// Run: node scripts/build-site.mjs [YYYY-MM-DD]   (the date stands in for today)
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { flagEmoji, frame } from '../site/js/map.js';
import { howManyBody } from './how-many-countries.mjs';
import { sheetBody, teachersBody } from './teachers.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://dailygeographer.com/';
const APP = '6842185737';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const slug = (name) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const words = (date, opts = { month: 'long', day: 'numeric', year: 'numeric' }) => new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', ...opts });
const web = (u) => (/^https:\/\//.test(u ?? '') ? esc(u) : null);

// The newest day for each place, newest first, leaving out today and anything prepared ahead.
export function pastPlaces(days, today) {
  const seen = new Set();
  return days.filter((d) => d.date < today).sort((a, b) => b.date.localeCompare(a.date)).filter((d) => !seen.has(d.qid) && seen.add(d.qid));
}

// The locator map from js/map.js as a string, with only the outlines that fall inside the frame.
export function mapSvg(day, world, places) {
  if (!day.center && !world[day.code]) return '';
  const f = frame(world[day.code], day.center ?? [0, 0]);
  const near = new Set((day.neighbours ?? []).map((n) => n.code));
  let out = '';
  for (const dx of [-360, 0, 360]) {
    let g = '';
    for (const [code, d] of Object.entries(world)) {
      const kept = d.split('M').filter(Boolean).filter((r) => {
        const n = r.match(/-?\d+(?:\.\d+)?/g).map(Number), xs = n.filter((_, i) => i % 2 === 0), ys = n.filter((_, i) => i % 2);
        return Math.max(...xs) + dx >= f.x && Math.min(...xs) + dx <= f.x + f.w && Math.max(...ys) >= f.y && Math.min(...ys) <= f.y + f.h;
      });
      if (kept.length) g += `<path class="${code === day.code ? 'here' : near.has(code) ? 'near' : 'land'}" d="M${kept.join('M')}"/>`;
    }
    if (g) out += dx ? `<g transform="translate(${dx} 0)">${g}</g>` : g;
  }
  for (const p of places) if (near.has(p.code)) for (const dx of [-360, 0, 360]) {
    const x = p.lon + dx, y = -p.lat;
    if (x >= f.x && x <= f.x + f.w && y >= f.y && y <= f.y + f.h) out += `<text x="${x}" y="${y}" class="near-label" font-size="${(f.w / 34).toFixed(2)}" text-anchor="middle">${esc(p.name)}</text>`;
  }
  if ((f.small || !world[day.code]) && day.center) out += `<circle class="ring" cx="${day.center[1]}" cy="${-day.center[0]}" r="${(f.w / 28).toFixed(2)}"/>`;
  return `<svg class="map locator" role="img" aria-label="Map showing where ${esc(day.name)} is" viewBox="${f.x} ${f.y} ${f.w} ${f.h}">${out}</svg>`;
}

const shell = ({ path, title, description, body }) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="apple-itunes-app" content="app-id=${APP}">
<meta name="color-scheme" content="light dark">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${SITE}${path}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${SITE}${path}">
<link rel="stylesheet" href="/css/app.css">
</head>
<body>
<div id="app">
  <header class="site"><a class="masthead" href="/"><span class="brand">The Daily Geographer</span><span class="tagline">A new country or territory every day</span></a></header>
  <main>
${body}
  </main>
  <p class="note small"><a href="/places/">Places so far</a> · <a href="/how-many-countries/">How many countries are there?</a> · <a href="/teachers/">For teachers</a> · <a href="/support.html">Support</a> · <a href="/privacy.html">Privacy</a></p>
</div>
</body>
</html>
`;

export function placePage(day, { world, places, slugs }) {
  const f = { ...day.facts }, name = esc(day.name), flag = web(day.flag?.svg);
  // "Pacific/Port_Moresby, UTC+10:00" reads better as "UTC+10:00"; keep the raw name only if it's all there is.
  const zones = (f['Time zones'] ?? '').split(', ').filter((z) => z && !/^[A-Za-z]+\/\S+$/.test(z));
  if (zones.length) f['Time zones'] = zones.join(', ');
  const bits = [f.Capital && `capital ${f.Capital}`, f.Population && `population ${f.Population}`, f.Currency && `currency ${f.Currency}`].filter(Boolean);
  const nb = (day.neighbours ?? []).map((n) => (slugs.has(n.code)
    ? `<a class="chip" href="/places/${slugs.get(n.code)}/">${flagEmoji(n.code)} ${esc(n.name)}</a>` : `<span class="chip off">${flagEmoji(n.code)} ${esc(n.name)}</span>`)).join('');
  const map = mapSvg(day, world, places), wiki = web(day.summary?.url), hist = web(day.history?.url);
  const body = `
    <div class="hero">${flag ? `<img class="hero-flag" src="${flag}" alt="${esc(day.flag.alt)}">` : `<span class="hero-flag emoji">${flagEmoji(day.code)}</span>`}
      <div><p class="kicker">${words(day.date)}</p><h1>${name}</h1>${day.officialName && day.officialName !== day.name ? `<p class="official">${esc(day.officialName)}</p>` : ''}${day.status ? `<span class="standing">${esc(day.status)}</span>` : ''}</div></div>
    ${map || nb ? `<section class="card"><h2>Where it is</h2>${map ? `<div class="map-box">${map}</div>` : ''}${nb ? `<div class="chips"><span class="chips-label">Neighbors</span>${nb}</div>` : ''}</section>` : ''}
    <section class="card"><h2>At a glance</h2><dl>${Object.entries(f).filter(([, v]) => v).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl></section>
    ${day.hello ? `<section class="card now"><h2>Say hello</h2><p class="hello"><strong>${esc(day.hello.text)}</strong>${day.hello.say ? ` (${esc(day.hello.say)})` : ''} · ${esc(day.hello.lang)}${day.hello.note ? `, “${esc(day.hello.note)}”` : ''}</p></section>` : ''}
    ${day.summary?.extract ? `<section class="card"><h2>About</h2><p>${esc(day.summary.extract)}</p><p class="note small">${wiki ? `From <a href="${wiki}">Wikipedia</a>, CC BY-SA.` : 'From Wikipedia, CC BY-SA.'}${hist ? ` See also: <a href="${hist}">${esc(day.history.title)}</a>.` : ''}</p></section>` : ''}
    <div class="row center"><a class="btn primary" style="text-decoration:none" href="/">Guess today's place</a><a class="btn" style="text-decoration:none" href="/#/day/${day.date}">See the full day</a></div>
    <p class="note">The Daily Geographer visited on ${words(day.date)}. Each day brings one of the world's 243 countries and territories: guess it from six clues, then see the time, weather and news there. Facts and flag from Wikidata; map from Natural Earth.</p>`;
  return shell({ path: `places/${slug(day.name)}/`, title: `${day.name}: map, facts and neighbors · The Daily Geographer`,
    description: `${day.name} at a glance${bits.length ? `: ${bits.join(', ')}` : ''}. See it on the map, with its neighbors, languages and how to say hello.`, body });
}

const list = (days) => `<ol class="days">${days.map((d) => `<li><a href="/places/${slug(d.name)}/"><span class="days-flag">${flagEmoji(d.code)}</span><span class="days-name">${esc(d.name)}</span><span class="days-date">${words(d.date, { month: 'short', day: 'numeric' })}</span></a></li>`).join('')}</ol>`;

export function homeSection(today, past) {
  const first = today?.summary?.extract?.match(/^.{40,}?[.!?](?=\s[A-Z]|$)/)?.[0];
  return `
  <section id="below" style="padding:8px 0 24px">
    <section class="card">
      <h2>How it works</h2>
      <p>The Daily Geographer brings you one of the world's 243 countries and territories each day. Guess it from six clues, or go straight to the page: where it is, the time and weather there now, its facts, its history and the day's headlines. Each place comes round once before any repeats.</p>
      <p>Why 243? See <a href="/how-many-countries/">how many countries there are</a>. Teaching a class? Try the <a href="/teachers/">five-minute warm-up</a>.</p>
    </section>
    ${today ? `<section class="panel"><details><summary><h2>Show the answer for ${words(today.date, { month: 'long', day: 'numeric' })}</h2></summary><div class="body"><p><strong>${esc(today.name)}</strong></p>${first ? `<p>${esc(first)}</p><p class="note small">From Wikipedia, CC BY-SA.</p>` : ''}</div></details></section>` : ''}
    <section class="panel"><details><summary><h2>Show recent places (gives away past answers)</h2></summary><div class="body">${list(past.slice(0, 7))}<p><a href="/places/">All ${past.length} places so far</a></p></div></details></section>
  </section>
  <script>(function(){var s=document.getElementById('below'),f=function(){s.hidden=!/^(#\\/?)?$/.test(location.hash)};addEventListener('hashchange',f);f()})()</script>`;
}

export function build(out = join(root, '_site'), today = new Date().toISOString().slice(0, 10)) {
  const src = join(root, 'site'), read = (f) => JSON.parse(readFileSync(join(src, f), 'utf8'));
  const world = read('world.json'), places = read('places.json');
  const days = readdirSync(join(src, 'data')).filter((f) => /^\d{4}-\d\d-\d\d\.json$/.test(f)).map((f) => read(`data/${f}`));
  const codes = new Map(read('data/index.json').map((d) => [d.qid, d.code]));
  for (const d of days) d.code ??= codes.get(d.qid);
  const past = pastPlaces(days, today), slugs = new Map(past.map((d) => [d.code, slug(d.name)]));
  if (new Set(slugs.values()).size !== past.length) throw new Error('two places share an address');

  rmSync(out, { recursive: true, force: true });
  cpSync(src, out, { recursive: true });
  const write = (path, text) => { mkdirSync(join(out, path), { recursive: true }); writeFileSync(join(out, path, 'index.html'), text); };
  for (const d of past) write(`places/${slug(d.name)}`, placePage(d, { world, places, slugs }));
  write('places', shell({ path: 'places/', title: 'Countries and territories so far · The Daily Geographer',
    description: `The ${past.length} countries and territories The Daily Geographer has visited so far, each with a map, facts and neighbors. A new one every day.`,
    body: `    <div class="past"><h1>Places so far</h1><p class="lede">${past.length} of 243 countries and territories, newest first. This list gives away past answers. <a href="/">Guess today's place</a> first if you like.</p>${list(past)}</div>` }));

  write('how-many-countries', shell({ path: 'how-many-countries/', title: 'How many countries are there? 193, 195, 243 or 249',
    description: 'The usual answer is 195: 193 United Nations members and two observer states. Here is why you also see 193, 197 and 249, and the full list of 243 places where people live.',
    body: howManyBody(JSON.parse(readFileSync(join(root, 'countries.json'), 'utf8')), { esc, slugs }) }));

  write('teachers', shell({ path: 'teachers/', title: 'A five-minute geography warm-up for every school day',
    description: 'A free daily geography bell ringer: one mystery country, six clues, and a look at what it is like there right now. No login, with a printable passport sheet.', body: teachersBody }));
  write('teachers/passport-sheet', shell({ path: 'teachers/passport-sheet/', title: 'Printable geography passport sheet · The Daily Geographer',
    description: 'A free one-page sheet for students to record 20 countries and territories: date, place, capital, clues used and one thing to remember.', body: sheetBody }));

  const html = readFileSync(join(src, 'index.html'), 'utf8'), view = '<main id="view"><p class="status">Loading…</p></main>';
  if (!html.includes(view)) throw new Error('index.html: the place for the search-engine section was not found');
  writeFileSync(join(out, 'index.html'), html.replace(view, () => view + homeSection(days.find((d) => d.date === today), past))
    .replace('needs JavaScript.', 'needs JavaScript for the game. You can still read about <a href="/places/">the places so far</a>.'));
  const urls = [['', today], ['places/', past[0]?.date], ['how-many-countries/'], ['teachers/'], ['teachers/passport-sheet/'], ['support.html'], ['privacy.html'], ...past.map((d) => [`places/${slug(d.name)}/`, d.date])];
  writeFileSync(join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(([u, m]) => `  <url><loc>${SITE}${u}</loc>${m ? `<lastmod>${m}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>\n`);
  return past.length;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(`Built _site/ with ${build(undefined, process.argv[2])} place pages`);
