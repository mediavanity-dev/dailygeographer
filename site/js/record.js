// The reader's own record: the passport (places met), the guess in progress, settings and coffees.
// On the website it lives in this browser's storage; in the iPhone app native.js supplies a storage that
// keeps it in a native file (iOS can clear a web view's storage). Nothing here leaves the device.

const KEY = 'dg.record';
let storage = null;

const blank = () => ({ v: 1, met: {}, play: null, settings: { guessFirst: true, unit: null }, coffees: 0 });

function store() {
  if (storage) return storage;
  storage = globalThis.DG?.storage ?? (() => {
    try { localStorage.setItem('dg.test', '1'); localStorage.removeItem('dg.test'); return localStorage; } catch { return null; }
  })() ?? { getItem: () => null, setItem: () => {} };
  return storage;
}

// Anything unreadable or malformed falls back to a blank record rather than breaking the page.
export function clean(raw) {
  const r = blank();
  if (!raw || typeof raw !== 'object') return r;
  if (raw.met && typeof raw.met === 'object') {
    for (const [code, m] of Object.entries(raw.met)) {
      if (!/^[A-Z]{2}$/.test(code) || !m || typeof m !== 'object') continue;
      if (typeof m.date !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(m.date)) continue;
      r.met[code] = { date: m.date, name: String(m.name ?? code).slice(0, 80), clues: Number.isInteger(m.clues) && m.clues >= 0 && m.clues <= 6 ? m.clues : null };
    }
  }
  const p = raw.play;
  if (p && typeof p.date === 'string' && Number.isInteger(p.clue) && Array.isArray(p.wrong)) {
    r.play = { date: p.date, clue: Math.max(1, Math.min(6, p.clue)), wrong: p.wrong.filter((c) => /^[A-Z]{2}$/.test(c)).slice(0, 12) };
  }
  if (raw.settings) {
    r.settings.guessFirst = raw.settings.guessFirst !== false;
    r.settings.unit = raw.settings.unit === 'F' || raw.settings.unit === 'C' ? raw.settings.unit : null;
  }
  r.coffees = Number.isInteger(raw.coffees) && raw.coffees > 0 ? raw.coffees : 0;
  return r;
}

let cache = null;
export function record() {
  if (cache) return cache;
  try { cache = clean(JSON.parse(store().getItem(KEY) ?? 'null')); } catch { cache = blank(); }
  return cache;
}

export function save(change) {
  const r = record();
  change?.(r);
  try { store().setItem(KEY, JSON.stringify(r)); } catch { /* storage full or blocked: the page still works */ }
  return r;
}

// clues: how many clues the guess took (1–6), 0 when the reader chose to see the page instead.
export function meet(day, clues) {
  return save((r) => {
    const had = r.met[day.code];
    if (had && had.clues !== null && had.clues > 0) return; // keep the first guess
    r.met[day.code] = { date: day.date, name: day.name, clues: had?.clues > 0 ? had.clues : clues };
    if (r.play?.date === day.date) r.play = null;
  });
}

export const hasMet = (code) => !!record().met[code];
