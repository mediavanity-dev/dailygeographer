// Guess the place before the page opens. Six clues, from broad to telling; each wrong guess (or "Another clue")
// shows the next one. The reader can stop and see the page at any time.
import { el } from './dom.js';
import { flagEmoji, places, shape } from './map.js';
import { record, save } from './record.js';

export const CLUES = 6;

// Other names people type.
const ALIASES = {
  US: ['USA', 'America', 'United States of America'], GB: ['UK', 'Britain', 'Great Britain', 'England', 'Scotland', 'Wales'],
  CI: ["Côte d'Ivoire", "Cote d'Ivoire"], CZ: ['Czechia'], MM: ['Burma'], CV: ['Cabo Verde'], SZ: ['Swaziland'],
  TL: ['East Timor'], CD: ['DRC', 'DR Congo', 'Congo-Kinshasa', 'Zaire'], CG: ['Congo', 'Congo-Brazzaville'], KR: ['Korea'],
  MK: ['Macedonia'], VA: ['Holy See', 'Vatican'], TR: ['Türkiye', 'Turkiye'], NL: ['Holland'], BS: ['Bahamas'], GM: ['Gambia'],
  FM: ['Micronesia'], PS: ['Palestinian territories'], AE: ['UAE', 'Emirates'], KP: ['DPRK'], VN: ['Viet Nam'],
  SH: ['Saint Helena', 'St Helena', 'Ascension', 'Tristan da Cunha'], KN: ['St Kitts'], LC: ['St Lucia'], VC: ['St Vincent'],
  BL: ['St Barts', 'St Barthelemy'], MF: ['St Martin'], PM: ['St Pierre'], FO: ['Faroes'], FK: ['Falklands', 'Malvinas'],
};
const fold = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

export function suggest(list, text, limit = 6) {
  const q = fold(text);
  if (!q) return [];
  const score = (p) => {
    const names = [p.name, ...(ALIASES[p.code] ?? [])].map(fold);
    if (names.some((n) => n === q)) return 0;
    if (names.some((n) => n.startsWith(q))) return 1;
    if (names.some((n) => n.includes(q))) return 2;
    return 9;
  };
  return list.map((p) => [score(p), p]).filter(([s]) => s < 9).sort((a, b) => a[0] - b[0] || a[1].name.localeCompare(b[1].name))
    .slice(0, limit).map(([, p]) => p);
}

const about = (n) => {
  if (!n) return null;
  const d = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1), r = Math.round(n / d) * d;
  return r >= 1e9 ? `${+(r / 1e9).toFixed(1)} billion` : r >= 1e6 ? `${+(r / 1e6).toFixed(1)} million` : r.toLocaleString('en-US');
};
const num = (s) => (s ? Number(String(s).replace(/[^\d.]/g, '')) : null);

// The six clues for a day, as [title, text, extra node or null].
export async function clues(day) {
  const f = day.facts ?? {};
  const langs = (f.Languages ?? '').split(', ').filter(Boolean);
  const nb = day.neighbours;
  const capital = day.capital?.name ?? f.Capital;
  return [
    ['Where and how many', [f.Continent ? `In ${f.Continent}.` : null, num(f.Population) ? `About ${about(num(f.Population))} people live here.` : null].filter(Boolean).join(' ') || 'No clue here today; try another.'],
    ['Size and neighbours', [num(f.Area) ? `It covers about ${about(num(f.Area))} km².` : null,
      nb ? (nb.length ? `It shares land borders with ${nb.length} place${nb.length === 1 ? '' : 's'}.` : 'It has no land borders with another place on the list.') : null].filter(Boolean).join(' ') || 'No clue here today; try another.'],
    ['Languages', langs.length ? `Official ${langs.length === 1 ? 'language' : 'languages'}: ${langs.slice(0, 6).join(', ')}${langs.length > 6 ? ` and ${langs.length - 6} more` : ''}.` : 'No official language is listed.'],
    ['Money and standing', [f.Currency ? `Currency: ${f.Currency}.` : null, day.status ? `${day.status}.` : null].filter(Boolean).join(' ')],
    ['Shape', capital ? `The capital starts with “${capital[0]}”.` : 'Its outline:', await shape(day.code, day.center)],
    ['Flag', '', day.flag?.svg ? el('img', { src: day.flag.svg, alt: 'The flag', className: 'clue-flag' }) : el('div', { className: 'clue-emoji', textContent: flagEmoji(day.code) })],
  ];
}

// The game itself. done(cluesUsed, resultNode) is called with 1–6 when found, 0 when the clues run out, and
// (0, null) when the reader chooses to see the page instead.
export async function game(day, done) {
  const all = await places();
  const list = await clues(day);
  const r = record();
  let state = r.play?.date === day.date ? r.play : { date: day.date, clue: 1, wrong: [] };
  const keep = () => save((x) => { x.play = state; });

  const root = el('section', { className: 'guess' });
  const head = el('div', { className: 'guess-head' },
    el('h2', { textContent: 'Guess the place' }),
    el('p', { className: 'note', textContent: 'Clues come one at a time. A wrong guess shows the next clue.' }));
  const cards = el('ol', { className: 'clues' });
  const wrong = el('p', { className: 'wrong' });
  const input = el('input', { type: 'text', placeholder: 'Type a country or territory', autocomplete: 'off', autocapitalize: 'words', spellcheck: false, enterKeyHint: 'go', 'aria-label': 'Your guess' });
  const sugg = el('ul', { className: 'suggest', role: 'listbox' });
  const more = el('button', { type: 'button', className: 'btn quiet', textContent: 'Another clue' });
  const stop = el('button', { type: 'button', className: 'btn quiet', textContent: 'Just show me' });
  root.append(head, cards, wrong, el('div', { className: 'guess-input' }, input, sugg), el('div', { className: 'row' }, more, stop));

  function paint() {
    cards.replaceChildren(...list.slice(0, state.clue).map(([title, text, extra], i) => el('li', { className: i === state.clue - 1 ? 'clue new' : 'clue' },
      el('span', { className: 'clue-n', textContent: `${i + 1}` }),
      el('div', {}, el('h3', { textContent: title }), text ? el('p', { textContent: text }) : null, extra ?? null))));
    wrong.textContent = state.wrong.length ? `Not ${state.wrong.map((c) => all.find((p) => p.code === c)?.name ?? c).join(', not ')}.` : '';
    more.hidden = state.clue >= CLUES;
  }
  function pick(p) {
    input.value = ''; sugg.replaceChildren();
    // Older day files have no code; their name matches the list's.
    if (day.code ? p.code === day.code : p.name === day.name) { finish(state.clue); return; }
    if (!state.wrong.includes(p.code)) state.wrong.push(p.code);
    if (state.clue >= CLUES) { finish(0, true); return; }
    state.clue++; keep(); paint();
    cards.lastElementChild?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  function finish(n, ranOut = false) {
    save((x) => { x.play = null; });
    root.replaceChildren(el('div', { className: 'result' },
      el('div', { className: 'result-flag', textContent: flagEmoji(day.code) }),
      el('h2', { textContent: n ? `Found it with ${n} ${n === 1 ? 'clue' : 'clues'}` : ranOut ? `It was ${day.name}` : day.name }),
      n ? el('p', { textContent: `It's ${day.name}.` }) : null));
    done(n, root);
  }
  input.addEventListener('input', () => {
    sugg.replaceChildren(...suggest(all.filter((p) => !state.wrong.includes(p.code)), input.value).map((p) =>
      el('li', {}, el('button', { type: 'button', role: 'option', onclick: () => pick(p) }, el('span', { textContent: flagEmoji(p.code) }), ` ${p.name}`))));
  });
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const [first] = suggest(all.filter((p) => !state.wrong.includes(p.code)), input.value, 1);
    if (first) pick(first);
  });
  more.addEventListener('click', () => { state.clue = Math.min(CLUES, state.clue + 1); keep(); paint(); });
  // Stopping goes straight to the page (done is called with no result screen).
  stop.addEventListener('click', () => { save((x) => { x.play = null; }); done(0, null); });
  paint();
  return root;
}
