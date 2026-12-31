// The Daily Geographer: today's place, the guessing game, the passport, past days and about.
// The same page runs on dailygeographer.com and inside the iPhone app; globalThis.DG (native.js) is present
// only in the app and adds native storage, sharing, in-app links and the coffee.
import { el } from './dom.js';
import { game } from './guess.js';
import { flagEmoji, locator, passportMap } from './map.js';
import { meet, record, save } from './record.js';
import { offsetWords, partOfDay, sunTimes, temp, timeIn, usesFahrenheit, weatherIcon, weatherNow, weatherWords } from './sky.js';

const DG = globalThis.DG ?? null;
const SITE = 'https://dailygeographer.com/';
const APP_STORE = 'https://apps.apple.com/app/the-daily-geographer/id6842185737';
const BASE = DG ? SITE : new URL('../', import.meta.url).href;
const TOTAL = 243;
const app = document.getElementById('app');
const view = document.getElementById('view');

// ---------- data, with a copy kept for offline reading ----------
const utcDate = (offset = 0) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
const cacheGet = (k) => { try { return JSON.parse(localStorage.getItem(k) ?? 'null'); } catch { return null; } };
const cacheSet = (k, v) => {
  try { localStorage.setItem(k, JSON.stringify(v)); } catch {
    // Full: drop the oldest saved days and try once more.
    try { Object.keys(localStorage).filter((x) => x.startsWith('dg.day.')).sort().slice(0, 10).forEach((x) => localStorage.removeItem(x)); localStorage.setItem(k, JSON.stringify(v)); } catch {}
  }
};
async function getJSON(path, key) {
  try {
    const res = await fetch(BASE + path, { cache: 'no-cache' });
    if (res.ok) { const j = await res.json(); if (key) cacheSet(key, j); return j; }
    if (res.status === 404) return null;
  } catch {}
  return key ? cacheGet(key) : null;
}
const getDay = (date) => getJSON(`data/${date}.json`, `dg.day.${date}`);
const getIndex = () => getJSON('data/index.json', 'dg.index');
async function getToday() {
  for (const d of [utcDate(0), utcDate(-1)]) { const day = await getDay(d); if (day) return day; }
  // Offline with nothing for today: the newest saved day.
  const saved = Object.keys(localStorage).filter((k) => k.startsWith('dg.day.')).sort().pop();
  return saved ? cacheGet(saved) : null;
}

// ---------- helpers ----------
const dateWords = (date, opts = { weekday: 'long', month: 'long', day: 'numeric' }) =>
  new Date(date + 'T00:00:00Z').toLocaleDateString(undefined, { timeZone: 'UTC', ...opts });
const unit = () => record().settings.unit ?? (usesFahrenheit() ? 'F' : 'C');
const ext = (href, text, cls) => el('a', { href, textContent: text, target: '_blank', rel: 'noopener', className: cls });
const panel = (title, open, ...kids) => el('section', { className: 'panel' },
  el('details', { open }, el('summary', {}, el('h2', { textContent: title })), el('div', { className: 'body' }, ...kids)));
const flagImg = (day, cls) => {
  const fallback = el('span', { className: `${cls} emoji`, textContent: flagEmoji(day.code ?? 'UN'), hidden: !!day.flag?.svg });
  if (!day.flag?.svg) return fallback;
  const img = el('img', { src: day.flag.svg, alt: day.flag.alt, className: cls, onerror: () => { img.remove(); fallback.hidden = false; } });
  return [img, fallback];
};
function toast(text) {
  const t = document.getElementById('toast');
  t.textContent = text; t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600);
}
async function share(text, url) {
  if (DG) return DG.share(text, url);
  if (navigator.share) { try { await navigator.share({ text, url }); } catch {} return; }
  try { await navigator.clipboard.writeText(`${text} ${url}`); toast('Copied to share'); } catch {}
}
// Links out open in the app's own browser sheet; on the web they open a new tab.
document.addEventListener('click', (e) => {
  const a = e.target.closest?.('a[target="_blank"]');
  if (a && DG) { e.preventDefault(); DG.open(a.href); }
});

// ---------- right now there ----------
let clockTimer;
function rightNow(day) {
  const cap = day.capital;
  if (!cap?.tz && !day.hello) return null;
  const where = cap?.name ?? day.name;
  const line = el('p', { className: 'now-time' });
  const sub = el('p', { className: 'now-sub' });
  const paint = () => {
    const now = new Date();
    if (cap?.tz) {
      line.replaceChildren(el('strong', { textContent: timeIn(cap.tz, now) }), ` · ${partOfDay(cap.tz, now)} in ${where}`);
      const parts = [offsetWords(cap.tz, now)];
      if (cap.lat !== undefined && cap.lat !== null) {
        const s = sunTimes(now, cap.lat, cap.lon);
        parts.push(s.polar ? (s.polar === 'day' ? 'The sun stays up all day now' : 'The sun stays down all day now')
          : `sunrise ${timeIn(cap.tz, s.rise)}, sunset ${timeIn(cap.tz, s.set)}`);
      }
      sub.textContent = parts.filter(Boolean).join(' · ');
      sub.textContent = sub.textContent[0].toUpperCase() + sub.textContent.slice(1);
    }
  };
  paint();
  clearInterval(clockTimer); clockTimer = setInterval(paint, 30000);
  const w = weatherNow(day.weather);
  return el('section', { className: 'card now' },
    el('h2', { textContent: 'Right now there' }),
    cap?.tz ? [line, sub] : null,
    w ? el('p', { className: 'now-weather' }, el('span', { className: 'wx', textContent: weatherIcon(w.symbol), 'aria-hidden': 'true' }),
      ` ${temp(w.temp, unit())}, ${weatherWords(w.symbol).toLowerCase()} in ${where}`) : null,
    day.hello ? el('p', { className: 'hello' }, 'Say hello: ', el('strong', { textContent: day.hello.text, lang: '' }),
      day.hello.say ? ` (${day.hello.say})` : '', ` · ${day.hello.lang}${day.hello.note ? `, “${day.hello.note}”` : ''}`) : null,
    w ? el('p', { className: 'note small' }, 'Weather from ', ext('https://www.met.no/en', 'MET Norway'), '.') : null);
}

// ---------- the map ----------
function mapCard(day, index) {
  const box = el('div', { className: 'map-box' });
  locator(day).then((svg) => box.append(svg)).catch(() => box.remove());
  const seen = new Map((index ?? []).map((d) => [d.code, d.date]));
  const nb = day.neighbours;
  return el('section', { className: 'card' },
    el('h2', { textContent: 'Where it is' }),
    box,
    nb ? (nb.length ? el('div', { className: 'chips' }, el('span', { className: 'chips-label', textContent: 'Neighbors' }),
      ...nb.map((n) => seen.has(n.code) && seen.get(n.code) !== day.date
        ? el('a', { className: 'chip', href: `#/day/${seen.get(n.code)}`, title: `Open its day` }, `${flagEmoji(n.code)} ${n.name}`)
        : el('span', { className: 'chip off', title: 'Not featured yet' }, `${flagEmoji(n.code)} ${n.name}`)))
      : el('p', { className: 'note', textContent: 'No land borders with another place on the list.' })) : null,
    day.map ? el('p', { className: 'small' }, ext(day.map, 'Open a full map')) : null);
}

// ---------- one day's page ----------
const newsDate = (s) => {
  if (!s) return '';
  const d = new Date(s.replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/, '$1-$2-$3T$4:$5:$6Z'));
  return isNaN(d) ? '' : d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
};
function newsPanel(d, isToday) {
  const lists = d.news?.items ? { local: d.news } : d.news ?? {};
  const feed = (heading, via, list, missing) => el('div', {},
    el('h3', { textContent: heading }),
    el('p', { className: 'note', textContent: list?.items?.length ? `Via ${via} · ${list.label}` : missing }),
    list?.items?.length ? el('ol', { className: 'news' }, ...list.items.map((n) => el('li', {},
      ext(n.url, n.title),
      el('div', { className: 'meta', textContent: [n.source, newsDate(n.date), n.lang && n.lang !== 'English' ? n.lang : null].filter(Boolean).join(' · ') })))) : null);
  const cols = [
    lists.local?.items?.length || !lists.google ? feed('Local outlets', 'GDELT', lists.local, lists.local === null ? `GDELT doesn't track outlets based in ${d.name}.` : 'No recent headlines found via GDELT.') : null,
    lists.international !== undefined ? feed('International coverage', 'GDELT', lists.international, 'No recent headlines found via GDELT.') : null,
  ].filter(Boolean);
  return panel(isToday ? `News from ${d.name}` : `News from ${d.name}, as of that day`, false,
    el('p', { className: 'note', textContent: 'Collected automatically. Local outlets can include state-run media.' }),
    el('div', { className: cols.length > 1 ? 'feeds two' : 'feeds' }, ...cols),
    lists.google ? el('div', { className: 'google' },
      el('p', { className: 'note', textContent: "Google's algorithm picks and ranks the headlines below, which adds its own bias." }),
      feed('Local outlets, ranked by Google News', 'Google News', lists.google, 'No recent headlines found via Google News.')) : null);
}

function page(d, index, isToday) {
  const m = record().met[d.code];
  const facts = panel('At a glance', true,
    el('dl', {}, ...Object.entries(d.facts ?? {}).filter(([, v]) => v).flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', { textContent: v })])));
  const aboutP = d.summary?.extract ? panel('About', false,
    el('p', { textContent: d.summary.extract }),
    d.summary.url ? ext(d.summary.url, 'Read more on Wikipedia') : null) : null;
  const history = d.history ? panel('History', false, el('div', { className: 'history' },
    ...d.history.paragraphs.map((p) => el('p', { textContent: p })),
    el('p', { className: 'note' }, 'From ', ext(d.history.url, d.history.title), ' on Wikipedia, written collaboratively under its neutral-point-of-view policy.'))) : null;
  const link = `${SITE}#/day/${d.date}`;
  return el('div', { className: 'day' },
    el('div', { className: 'hero' },
      flagImg(d, 'hero-flag'),
      el('div', {},
        isToday ? null : el('p', { className: 'kicker', textContent: dateWords(d.date) }),
        el('h1', { textContent: d.name }),
        d.officialName && d.officialName !== d.name ? el('p', { className: 'official', textContent: d.officialName }) : null,
        d.status ? el('span', { className: 'standing', textContent: d.status, title: 'Political status' }) : null,
        m ? el('p', { className: 'stamped', textContent: m.clues ? `In your passport · guessed with ${m.clues} ${m.clues === 1 ? 'clue' : 'clues'}` : 'In your passport' }) : null)),
    rightNow(d), d.code ? mapCard(d, index) : null, facts, aboutP, newsPanel(d, isToday), history,
    el('div', { className: 'row center' }, el('button', { type: 'button', className: 'btn', onclick: () => share(`${isToday ? "Today's place" : `${dateWords(d.date, { month: 'long', day: 'numeric' })}'s place`} on The Daily Geographer: ${d.name}`, link) }, 'Share this place')),
    DG?.shop ? coffeeLine() : null);
}

// The guess comes first for a place the reader hasn't met, unless they turned that off.
async function showDay(d, isToday) {
  const index = await indexP;
  const r = record();
  const met = !!r.met[d.code];
  if (met || !r.settings.guessFirst) {
    if (!met) meet(d, 0);
    view.replaceChildren(page(d, index, isToday));
    return;
  }
  const cover = el('section', { className: 'cover' },
    el('p', { className: 'kicker', textContent: isToday ? `Today · ${dateWords(d.date)}` : dateWords(d.date) }),
    el('h1', { textContent: isToday ? "Today's place is ready" : 'A place you haven’t met' }),
    el('p', { textContent: 'Guess it from a few clues first, or go straight to the page.' }),
    el('div', { className: 'row' },
      el('button', { type: 'button', className: 'btn primary', onclick: play }, 'Guess it'),
      el('button', { type: 'button', className: 'btn', onclick: () => { meet(d, 0); view.replaceChildren(page(d, index, isToday)); scrollTo(0, 0); } }, 'Show me')));
  async function play() {
    const g = await game(d, (n, root) => {
      meet(d, n);
      if (!root) { view.replaceChildren(page(d, index, isToday)); scrollTo(0, 0); return; }
      root.append(el('div', { className: 'row' },
        n ? el('button', { type: 'button', className: 'btn', onclick: () => share(`I found ${isToday ? "today's place" : `the place for ${dateWords(d.date, { month: 'long', day: 'numeric' })}`} on The Daily Geographer with ${n} of 6 clues.`, `${SITE}#/day/${d.date}`) }, 'Share') : null,
        el('button', { type: 'button', className: 'btn primary', onclick: () => { view.replaceChildren(page(d, index, isToday)); scrollTo(0, 0); } }, `See ${d.name}`)));
    });
    view.replaceChildren(g);
  }
  if (r.play?.date === d.date) play(); else view.replaceChildren(cover);
}

// ---------- passport ----------
async function showPassport() {
  const r = record();
  const met = Object.entries(r.met).sort((a, b) => b[1].date.localeCompare(a[1].date));
  const guessed = met.filter(([, m]) => m.clues > 0);
  const box = el('div', { className: 'map-box world' });
  passportMap(r.met).then((svg) => box.append(svg)).catch(() => {});
  const index = (await indexP) ?? [];
  const dayOf = new Map(index.map((d) => [d.code, d.date]));
  view.replaceChildren(el('div', { className: 'passport' },
    el('h1', { textContent: 'Your passport' }),
    el('p', { className: 'lede', textContent: met.length ? `${met.length} of ${TOTAL} places met${guessed.length ? ` · ${guessed.length} guessed` : ''}.` : 'Each place you meet gets a stamp here. Every place on the list comes round once before any repeats.' }),
    box,
    met.length ? el('ol', { className: 'stamps' }, ...met.map(([code, m]) => el('li', {},
      el('a', { href: dayOf.has(code) ? `#/day/${dayOf.get(code)}` : '#/past', className: 'stamp' },
        el('span', { className: 'stamp-flag', textContent: flagEmoji(code) }),
        el('span', { className: 'stamp-name', textContent: m.name }),
        el('span', { className: 'stamp-date', textContent: dateWords(m.date, { day: 'numeric', month: 'short', year: 'numeric' }) }),
        m.clues ? el('span', { className: 'stamp-clues', textContent: `${m.clues} ${m.clues === 1 ? 'clue' : 'clues'}` }) : null)))) : null,
    el('p', { className: 'note small', textContent: DG ? 'Your passport is kept on this phone only.' : 'Your passport is kept in this browser only.' })));
}

// ---------- past days ----------
async function showPast() {
  const index = (await indexP) ?? [];
  const r = record();
  const today = utcDate(0), hide = r.settings.guessFirst;
  view.replaceChildren(el('div', { className: 'past' },
    el('h1', { textContent: 'Past days' }),
    el('p', { className: 'lede', textContent: 'Every place so far. Ones you haven’t met can still be guessed.' }),
    index.length ? el('ol', { className: 'days' }, ...index.filter((d) => d.date <= today).map((d) => el('li', {},
      el('a', { href: d.date === today ? '#/' : `#/day/${d.date}` },
        // With guessing on, an unmet place keeps its name and flag hidden until it's guessed or opened.
        el('span', { className: 'days-flag', textContent: r.met[d.code] || !hide ? flagEmoji(d.code ?? 'UN') : '🌐' }),
        el('span', { className: 'days-name', textContent: r.met[d.code] || !hide ? d.name : d.date === today ? "Today's place" : 'Not met yet' }),
        el('span', { className: 'days-date', textContent: d.date === today ? 'Today' : dateWords(d.date, { weekday: 'short', month: 'short', day: 'numeric' }) }),
        r.met[d.code] ? el('span', { className: 'days-tick', textContent: '✓', 'aria-label': 'In your passport' }) : null))))
      : el('p', { className: 'note', textContent: 'The list of past days could not be loaded. Check your connection.' })));
}

// ---------- about ----------
function coffeeLine() {
  return el('p', { className: 'coffee-line' }, el('a', { href: '#/about', textContent: '☕ Buy me a cup of coffee' }));
}
const ANDROID = globalThis.Capacitor?.getPlatform?.() === 'android'; // the coffee is sold by Google Play there
function coffeeCard() {
  const r = record();
  const btn = el('button', { type: 'button', className: 'btn primary', textContent: DG.shop.price ? `Buy me a cup of coffee · ${DG.shop.price}` : 'Buy me a cup of coffee' });
  const msg = el('p', { className: 'note', role: 'status', textContent: r.coffees ? `Thank you for ${r.coffees === 1 ? 'the coffee' : `${r.coffees} coffees`}! ☕` : '' });
  btn.addEventListener('click', async () => {
    btn.disabled = true; msg.textContent = `Opening ${ANDROID ? 'Google Play' : 'the App Store'}…`;
    const res = await DG.shop.buy();
    btn.disabled = false;
    if (res.ok) { const x = save((y) => { y.coffees += 1; }); msg.textContent = `Thank you so much! ${x.coffees > 1 ? `That's ${x.coffees} coffees. ` : ''}☕`; }
    else msg.textContent = res.cancelled ? '' : res.pending ? 'Waiting for approval. Thank you!' : `${ANDROID ? 'Google Play' : 'The App Store'} is not answering right now. Please try again later.`;
  });
  return el('section', { className: 'card coffee' },
    el('h2', { textContent: 'Buy me a cup of coffee' }),
    el('p', { textContent: 'The Daily Geographer is free, with no ads and no tracking. If you enjoy it, a coffee helps keep it going.' }),
    btn, msg);
}
function showAbout() {
  const r = record();
  const toggle = (label, checked, onchange) => el('label', { className: 'toggle' }, el('input', { type: 'checkbox', checked, onchange: (e) => onchange(e.target.checked) }), el('span', { textContent: label }));
  view.replaceChildren(el('div', { className: 'about' },
    el('h1', { textContent: 'About' }),
    el('p', { className: 'lede', textContent: 'A new country or territory every day: where it is, what time it is there, its facts, history and news.' }),
    DG?.shop ? coffeeCard() : null,
    DG ? null : el('section', { className: 'card' },
      el('h2', { textContent: 'On iPhone' }),
      el('p', {}, 'The Daily Geographer is also a free iPhone app, with the same daily place, guessing game and passport. ',
        ext(APP_STORE, 'Get it on the App Store'), '.')),
    el('section', { className: 'card' },
      el('h2', { textContent: 'Settings' }),
      toggle('Guess each new place before it opens', r.settings.guessFirst, (v) => save((x) => { x.settings.guessFirst = v; })),
      el('div', { className: 'seg', role: 'group', 'aria-label': 'Temperature' }, el('span', { textContent: 'Temperature' }),
        ...['C', 'F'].map((u) => el('button', { type: 'button', className: unit() === u ? 'on' : '', textContent: `°${u}`, onclick: () => { save((x) => { x.settings.unit = u; }); showAbout(); } })))),
    el('section', { className: 'card' },
      el('h2', { textContent: 'How it works' }),
      el('p', { textContent: 'A new place appears at midnight UTC, from the ISO 3166-1 list plus Kosovo, leaving out places with no permanent population. Every place comes round once before any repeats.' }),
      el('p', {}, 'Facts and flags from ', ext('https://www.wikidata.org', 'Wikidata'), ' (CC0); summaries and history from ', ext('https://en.wikipedia.org', 'Wikipedia'),
        ' (CC BY-SA); headlines via ', ext('https://www.gdeltproject.org', 'GDELT'), ' and Google News, linking to their publishers; weather from ', ext('https://www.met.no/en', 'MET Norway'),
        ' (CC BY 4.0); maps from ', ext('https://www.naturalearthdata.com', 'Natural Earth'), ' (public domain). Greetings were chosen by hand.'),
      el('p', { textContent: DG ? 'No ads, no accounts, no tracking. Your passport and settings stay on this phone.' : 'Your passport and settings stay in this browser.' })),
    el('p', { className: 'note small' }, ext(SITE, 'dailygeographer.com'), ' · ', ext(`${SITE}support.html`, 'Support'), ' · ', ext(`${SITE}privacy.html`, 'Privacy'), DG?.version ? ` · Version ${DG.version}` : '')));
}

// ---------- routing ----------
let indexP = getIndex();
async function route() {
  const h = location.hash.replace(/^#/, '') || '/';
  const tab = h.startsWith('/passport') ? 'passport' : h.startsWith('/past') || h.startsWith('/day/') ? 'past' : h.startsWith('/about') ? 'about' : 'today';
  document.querySelectorAll('.tabs a').forEach((a) => a.classList.toggle('on', a.dataset.tab === tab));
  clearInterval(clockTimer);
  if (tab === 'passport') return showPassport();
  if (tab === 'about') return showAbout();
  if (h.startsWith('/day/')) {
    const date = h.slice(5, 15);
    view.replaceChildren(el('p', { className: 'status', textContent: 'Loading…' }));
    const d = /^\d{4}-\d\d-\d\d$/.test(date) && date <= utcDate(0) ? await getDay(date) : null;
    if (!d) { view.replaceChildren(el('p', { className: 'status', textContent: 'That day could not be loaded.' })); return; }
    document.title = `${d.name} · The Daily Geographer`;
    return showDay(d, date === utcDate(0));
  }
  if (tab === 'past') return showPast();
  view.replaceChildren(el('p', { className: 'status', textContent: 'Loading…' }));
  const d = await getToday();
  if (!d) { view.replaceChildren(el('p', { className: 'status', textContent: "Today's page isn't ready yet, or you're offline. Please check back shortly." })); return; }
  document.title = 'The Daily Geographer';
  document.getElementById('date').textContent = dateWords(d.date);
  return showDay(d, true);
}
addEventListener('hashchange', () => { route(); scrollTo(0, 0); });
route();
app.classList.add('ready');

// A new place at midnight UTC: refresh the list and today's page when the day turns (or the app comes back).
let shownDay = utcDate(0);
const turnover = () => {
  if (utcDate(0) === shownDay) return;
  shownDay = utcDate(0); indexP = getIndex();
  if ((location.hash || '#/') === '#/') route();
};
setInterval(turnover, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) turnover(); });
