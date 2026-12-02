// Makes site/world.json (one SVG path per place, for the locator map, the guessing game and the passport) and
// site/places.json (every place in the rotation with its centre, for the guessing game and the passport).
// Run by hand when countries.json changes:
//   node scripts/make-world.mjs <countries-50m.json from the world-atlas package (Natural Earth, public domain)>
// Paths are equirectangular: x = longitude, y = -latitude, in degrees with one decimal.
import { readFileSync, writeFileSync } from 'node:fs';

const topo = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const places = JSON.parse(readFileSync(new URL('../countries.json', import.meta.url), 'utf8'));
const UA = { 'User-Agent': 'dailygeographer.com build (https://dailygeographer.com)' };

// ISO numeric codes and centres from Wikidata.
const q = `SELECT ?c ?num (SAMPLE(?co) AS ?coord) WHERE { VALUES ?c { ${places.map((p) => `wd:${p.qid}`).join(' ')} }
  OPTIONAL { ?c wdt:P299 ?num } OPTIONAL { ?c wdt:P625 ?co } } GROUP BY ?c ?num`;
const rows = (await (await fetch(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(q)}`, { headers: UA })).json()).results.bindings;
const byQid = new Map(places.map((p) => [p.qid, p]));
const byNum = new Map();
for (const r of rows) {
  const p = byQid.get(r.c.value.split('/').pop());
  if (r.num) byNum.set(String(+r.num.value), p.code);
  const m = r.coord?.value.match(/-?[\d.]+/g);
  if (m) [p.lon, p.lat] = m.map(Number);
}
// Natural Earth features without a numeric code, or drawn apart from the place they belong to.
const BY_NAME = { Kosovo: 'XK', Somaliland: 'SO', 'N. Cyprus': 'CY' };

// Decode TopoJSON arcs.
const { scale: [sx, sy], translate: [tx, ty] } = topo.transform;
const arcs = topo.arcs.map((arc) => { let x = 0, y = 0; return arc.map(([dx, dy]) => [(x += dx) * sx + tx, (y += dy) * sy + ty]); });
const ring = (ids) => ids.flatMap((i, k) => { const a = i < 0 ? [...arcs[~i]].reverse() : arcs[i]; return k ? a.slice(1) : a; });
const polygons = (g) => (g.type === 'Polygon' ? [g.arcs] : g.type === 'MultiPolygon' ? g.arcs : []).map((p) => p.map(ring));

// Douglas–Peucker on one ring, in degrees.
function simplify(pts, tol) {
  if (pts.length < 5) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop(); let best = 0, at = -1;
    const [ax, ay] = pts[a], [bx, by] = pts[b], dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
    // A closed ring starts and ends on the same point: measure from that point instead of a line.
    for (let i = a + 1; i < b; i++) {
      const d = len < 1e-9 ? Math.hypot(pts[i][0] - ax, pts[i][1] - ay) : Math.abs(dy * (pts[i][0] - ax) - dx * (pts[i][1] - ay)) / len;
      if (d > best) { best = d; at = i; }
    }
    if (best > tol) { keep[at] = 1; stack.push([a, at], [at, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
const f1 = (n) => (Math.round(n * 10) / 10).toString();
function pathOf(polys) {
  let d = '';
  for (const poly of polys) for (const r of poly) {
    // world-atlas rings are not cut at the date line: keep each ring's longitudes continuous instead of jumping
    // from 180 to -180 (Russia and Fiji then reach a little past 180, which the maps draw).
    const cont = []; let shift = 0;
    for (const [x, y] of r) { const prev = cont[cont.length - 1]; if (prev) { const dx = x + shift - prev[0]; if (dx > 180) shift -= 360; else if (dx < -180) shift += 360; } cont.push([x + shift, y]); }
    const pts = simplify(cont, 0.06).map(([x, y]) => [f1(x), f1(-y)]).filter((p, i, a) => !i || p[0] !== a[i - 1][0] || p[1] !== a[i - 1][1]);
    if (pts.length < 3) continue;
    d += 'M' + pts.map(([x, y]) => `${x} ${y}`).join(' ') + 'z';
  }
  return d.replace(/ -/g, '-');
}
const centre = (poly) => { const r = poly[0]; return [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length]; };

// Places with their own feature, then overseas parts drawn inside a parent (France's overseas departments,
// Svalbard inside Norway, the Caribbean Netherlands): a parent's polygon goes to a place whose centre is near it.
const own = new Map(); // code -> polygons
const land = [];
for (const g of topo.objects.countries.geometries) {
  const code = byNum.get(String(+g.id)) ?? BY_NAME[g.properties.name];
  const polys = polygons(g);
  if (code) own.set(code, [...(own.get(code) ?? []), ...polys]); else land.push(...polys);
}
const missing = places.filter((p) => !own.has(p.code) && p.lat !== undefined);
for (const [parent, polys] of own) {
  if (!['FR', 'NO', 'NL', 'US', 'GB', 'DK', 'AU', 'NZ', 'CN', 'FI'].includes(parent)) continue;
  const stay = [];
  for (const poly of polys) {
    const [cx, cy] = centre(poly);
    const near = missing.filter((p) => Math.abs(p.lon - cx) < 4 && Math.abs(p.lat - cy) < 4)
      .sort((a, b) => Math.hypot(a.lon - cx, a.lat - cy) - Math.hypot(b.lon - cx, b.lat - cy))[0];
    if (near) (own.get(near.code) ?? own.set(near.code, []).get(near.code)).push(poly); else stay.push(poly);
  }
  own.set(parent, stay);
}

const world = { _: pathOf(land) };
for (const p of places) { const polys = own.get(p.code); if (polys?.length) world[p.code] = pathOf(polys); }
writeFileSync(new URL('../site/world.json', import.meta.url), JSON.stringify(world));
writeFileSync(new URL('../site/places.json', import.meta.url), JSON.stringify(places.map((p) => ({ code: p.code, name: p.name, lat: p.lat, lon: p.lon }))));
const shown = places.filter((p) => world[p.code]);
console.log(`world.json: ${shown.length} of ${places.length} places drawn, ${(JSON.stringify(world).length / 1024).toFixed(0)} KB`);
console.log('Shown as a dot only:', places.filter((p) => !world[p.code]).map((p) => p.code).join(' '));
console.log('No centre:', places.filter((p) => p.lat === undefined).map((p) => p.code).join(' ') || 'none');
