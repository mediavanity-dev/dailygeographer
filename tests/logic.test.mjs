// Unit tests for the page's logic that runs without a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sunTimes, weatherWords, weatherIcon, weatherNow, temp } from '../site/js/sky.js';
import { greeting } from '../greetings.mjs';

globalThis.localStorage = { store: {}, getItem(k) { return this.store[k] ?? null; }, setItem(k, v) { this.store[k] = String(v); }, removeItem(k) { delete this.store[k]; } };
const { clean, meet, record } = await import('../site/js/record.js');
const { suggest } = await import('../site/js/guess.js').catch(() => ({}));

const places = JSON.parse(readFileSync(new URL('../site/places.json', import.meta.url)));
const countries = JSON.parse(readFileSync(new URL('../countries.json', import.meta.url)));

test('sunrise and sunset in Harare on 2 December are about 05:11 and 18:18 local', () => {
  const s = sunTimes(new Date('2026-12-02T12:00:00Z'), -17.83, 31.05);
  const local = (d) => d.toLocaleTimeString('en-GB', { timeZone: 'Africa/Harare', hour: '2-digit', minute: '2-digit' });
  assert.match(local(s.rise), /^05:(0\d|1\d)$/);
  assert.match(local(s.set), /^18:(1\d|2\d)$/);
});

test('polar day and night', () => {
  assert.deepEqual(sunTimes(new Date('2026-12-21T12:00:00Z'), 78.2, 15.6), { polar: 'night' }); // Svalbard
  assert.deepEqual(sunTimes(new Date('2026-06-21T12:00:00Z'), 78.2, 15.6), { polar: 'day' });
});

test('MET Norway symbols read as words', () => {
  assert.equal(weatherWords('lightrainshowersandthunder_day'), 'Light rain showers and thunder');
  assert.equal(weatherWords('partlycloudy_night'), 'Partly cloudy');
  assert.equal(weatherIcon('clearsky_night'), '🌙');
  assert.equal(temp(20, 'F'), '68°F');
  assert.deepEqual(weatherNow({ hours: [['2026-12-02T21', 20, 'fair_night']] }, new Date('2026-12-02T21:40:00Z')), { temp: 20, symbol: 'fair_night' });
  assert.equal(weatherNow({ hours: [['2026-12-02T21', 20, 'fair_night']] }, new Date('2026-12-03T09:00:00Z')), null);
});

test('a malformed record is cleaned, not trusted', () => {
  const r = clean({ met: { ZW: { date: '2026-12-02', name: 'Zimbabwe', clues: 3 }, bad: {}, FR: { date: 'x' } }, settings: { guessFirst: false, unit: 'K' }, coffees: -2 });
  assert.deepEqual(Object.keys(r.met), ['ZW']);
  assert.equal(r.settings.guessFirst, false);
  assert.equal(r.settings.unit, null);
  assert.equal(r.coffees, 0);
});

test('meeting a place keeps the first guess', () => {
  meet({ code: 'ZW', date: '2026-12-02', name: 'Zimbabwe' }, 3);
  meet({ code: 'ZW', date: '2026-12-02', name: 'Zimbabwe' }, 0);
  assert.equal(record().met.ZW.clues, 3);
});

test('guess suggestions match names, aliases and accents', () => {
  assert.equal(suggest(places, 'uk')[0].code, 'GB');
  assert.equal(suggest(places, 'cote')[0].code, 'CI');
  assert.equal(suggest(places, 'aland')[0].code, 'AX');
  assert.equal(suggest(places, 'Zimbabwe')[0].code, 'ZW');
  assert.deepEqual(suggest(places, ''), []);
});

test('every place has a centre for the maps, and greetings cover the non-English places', () => {
  assert.equal(places.length, countries.length);
  assert.ok(places.every((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon)));
  const greeted = countries.filter((c) => greeting(c.code)).length;
  assert.ok(greeted > 190, `${greeted} places have a greeting`);
});
