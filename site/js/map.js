// Maps drawn from world.json (Natural Earth outlines, one path per place; "_" is land with no place of its own).
// Coordinates are degrees: x = longitude, y = -latitude.

let worldP, placesP;
export const world = () => (worldP ??= fetch(new URL('../world.json', import.meta.url)).then((r) => r.json()));
export const places = () => (placesP ??= fetch(new URL('../places.json', import.meta.url)).then((r) => r.json()));

const NS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs = {}) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, v);
  return n;
};

// Each ring's bounding box, so a view can frame the main landmass rather than far-flung islands.
function rings(d) {
  return d.split('M').filter(Boolean).map((r) => {
    const n = r.match(/-?\d+(?:\.\d+)?/g).map(Number);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < n.length; i += 2) { x0 = Math.min(x0, n[i]); x1 = Math.max(x1, n[i]); y0 = Math.min(y0, n[i + 1]); y1 = Math.max(y1, n[i + 1]); }
    return { x0, y0, x1, y1, area: (x1 - x0) * (y1 - y0) };
  });
}

// The frame around a place: its largest ring, widened to show the region around it.
export function frame(d, center, { pad = 2.6, minW = 22, aspect = 1.6 } = {}) {
  let cx, cy, w, h;
  const main = d ? rings(d).sort((a, b) => b.area - a.area)[0] : null;
  if (main && main.x1 - main.x0 < 180) {
    cx = (main.x0 + main.x1) / 2; cy = (main.y0 + main.y1) / 2;
    w = Math.max((main.x1 - main.x0) * pad, minW); h = Math.max((main.y1 - main.y0) * pad, w / aspect);
    w = Math.max(w, h * aspect);
  } else {
    [cy, cx] = [-center[0], center[1]]; w = minW; h = w / aspect;
  }
  // Keep the frame between the poles.
  h = Math.min(h, 170); cy = Math.max(-85 + h / 2, Math.min(85 - h / 2, cy));
  return { x: cx - w / 2, y: cy - h / 2, w, h, small: !main || (main.x1 - main.x0) < w / 25 };
}

// The world drawn three times side by side, so a frame near the date line still shows land on both sides.
function worldLayer(w, style) {
  const g = svgEl('g');
  for (const dx of [-360, 0, 360]) {
    const t = svgEl('g', { transform: dx ? `translate(${dx} 0)` : null });
    for (const [code, d] of Object.entries(w)) t.append(svgEl('path', { d, class: style(code) }));
    g.append(t);
  }
  return g;
}

// The locator: today's place in its region, with its neighbours shaded and named.
export async function locator(day) {
  const [w, ps] = await Promise.all([world(), places()]);
  const f = frame(w[day.code], day.center ?? [0, 0]);
  const near = new Set((day.neighbours ?? []).map((n) => n.code));
  const svg = svgEl('svg', { viewBox: `${f.x} ${f.y} ${f.w} ${f.h}`, class: 'map locator', role: 'img', 'aria-label': `Map showing where ${day.name} is` });
  svg.append(worldLayer(w, (c) => (c === day.code ? 'here' : near.has(c) ? 'near' : 'land')));
  const label = (p, cls) => {
    for (const dx of [-360, 0, 360]) {
      const x = p.lon + dx, y = -p.lat;
      if (x < f.x || x > f.x + f.w || y < f.y || y > f.y + f.h) continue;
      const t = svgEl('text', { x, y, class: cls, 'font-size': (f.w / 34).toFixed(2), 'text-anchor': 'middle' });
      t.textContent = p.name;
      svg.append(t);
    }
  };
  for (const p of ps) if (near.has(p.code)) label(p, 'near-label');
  if (f.small || !w[day.code]) {
    const [lat, lon] = day.center ?? [];
    if (lat !== undefined) svg.append(svgEl('circle', { cx: lon, cy: -lat, r: (f.w / 28).toFixed(2), class: 'ring' }));
  }
  return svg;
}

// Just the outline, with nothing around it: a clue in the guessing game.
export async function shape(code, center) {
  const w = await world();
  const d = w[code];
  if (!d) return null;
  const f = frame(d, center ?? [0, 0], { pad: 1.15, minW: 0.5, aspect: 1.4 });
  const svg = svgEl('svg', { viewBox: `${f.x} ${f.y} ${f.w} ${f.h}`, class: 'map shape', role: 'img', 'aria-label': 'Outline of the place' });
  for (const dx of [-360, 0, 360]) svg.append(svgEl('path', { d, class: 'here', transform: dx ? `translate(${dx} 0)` : null }));
  return svg;
}

// The passport's world: every place met is filled in; tiny places get a dot.
export async function passportMap(met) {
  const [w, ps] = await Promise.all([world(), places()]);
  const svg = svgEl('svg', { viewBox: '-170 -84 360 144', class: 'map world', role: 'img', 'aria-label': `World map with ${Object.keys(met).length} places filled in` });
  const g = svgEl('g');
  for (const [code, d] of Object.entries(w)) g.append(svgEl('path', { d, class: met[code] ? 'here' : 'land' }));
  svg.append(g);
  for (const p of ps) {
    if (!met[p.code] || p.lat === undefined) continue;
    const r = rings(w[p.code] ?? 'M0 0z')[0];
    if (!w[p.code] || r.x1 - r.x0 < 2.5) svg.append(svgEl('circle', { cx: p.lon, cy: -p.lat, r: 1.6, class: 'dot' }));
  }
  return svg;
}

// 🇿🇼 from "ZW".
export const flagEmoji = (code) => (/^[A-Za-z]{2}$/.test(code ?? '') ? String.fromCodePoint(...[...code.toUpperCase()].map((c) => 0x1f1a5 + c.charCodeAt(0))) : '🌐');
