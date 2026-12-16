import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, esc, pastPlaces, slug } from '../scripts/build-site.mjs';
import { countPlaces } from '../scripts/how-many-countries.mjs';

test('addresses are plain', () => {
  assert.equal(slug("Côte d'Ivoire"), 'cote-divoire');
  assert.equal(slug('Åland'), 'aland');
  assert.equal(esc('<b>"&'), '&lt;b&gt;&quot;&amp;');
});

test('every place on the list has its own address', () => {
  const all = JSON.parse(readFileSync(new URL('../site/places.json', import.meta.url), 'utf8')).map((p) => slug(p.name));
  assert.equal(new Set(all).size, all.length);
  assert.ok(all.every(Boolean));
});

test('the counts on the how-many-countries page add up', () => {
  const all = JSON.parse(readFileSync(new URL('../countries.json', import.meta.url), 'utf8')), c = countPlaces(all);
  assert.deepEqual([c.un.length, c.observers.length, c.partial.length, c.territories.length], [193, 2, 2, 46]);
  assert.equal(249 - 7 + 1, all.length);
});

test('today and tomorrow are left out, and a repeat keeps its newest day', () => {
  const d = (date, qid) => ({ date, qid });
  assert.deepEqual(pastPlaces([d('2026-01-01', 'a'), d('2026-01-03', 'a'), d('2026-01-04', 'b'), d('2026-01-05', 'c')], '2026-01-04').map((x) => x.date), ['2026-01-03']);
});

test('the built site never shows today outside the closed answer', () => {
  const out = join(mkdtempSync(join(tmpdir(), 'dg-')), '_site');
  const index = JSON.parse(readFileSync(new URL('../site/data/index.json', import.meta.url), 'utf8'));
  const today = index[0]; // newest day stands in for today
  const n = build(out, today.date);
  assert.ok(!existsSync(join(out, 'places', slug(today.name))));
  assert.equal(readdirSync(join(out, 'places')).length, n + 1);
  const home = readFileSync(join(out, 'index.html'), 'utf8');
  assert.ok(!home.replace(/<details>[\s\S]*?<\/details>/g, '').includes(esc(today.name)));
  assert.ok(home.includes(esc(today.name)));
  assert.ok(!readFileSync(join(out, 'sitemap.xml'), 'utf8').includes(`/${slug(today.name)}/`));
  for (const s of readdirSync(join(out, 'places'))) {
    if (s.endsWith('.html')) continue;
    const page = readFileSync(join(out, 'places', s, 'index.html'), 'utf8');
    assert.ok(!/undefined|NaN|\[object/.test(page), s);
    for (const [, l] of page.matchAll(/href="\/places\/([^"/]+)\/"/g)) assert.ok(existsSync(join(out, 'places', l)), `${s} links to ${l}`);
  }
});
