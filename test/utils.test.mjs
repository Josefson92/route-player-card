// Unit tests for the date range stepping and the tile referrer policy. Run: npm test.
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { shiftRange, tileReferrerPolicy } = await import('../src/utils.js');

const d = (s) => new Date(s); // local time
const NOW = d('2026-12-03T14:30');
const shift = (from, to, step) => shiftRange(d(from), d(to), step, NOW)?.map((x) => x.toISOString());
const iso = (...xs) => xs.map((s) => d(s).toISOString());

test('today so far steps back to all of yesterday', () => {
  assert.deepEqual(shift('2026-12-03T00:00', '2026-12-03T14:30', -1), iso('2026-12-02T00:00', '2026-12-03T00:00'));
});

test('a whole day steps by one day and forward ends at now', () => {
  assert.deepEqual(shift('2026-12-01T00:00', '2026-12-02T00:00', -1), iso('2026-11-30T00:00', '2026-12-01T00:00'));
  assert.deepEqual(shift('2026-12-02T00:00', '2026-12-03T00:00', 1), iso('2026-12-03T00:00', '2026-12-03T14:30'));
});

test('nothing to step to in the future', () => {
  assert.equal(shift('2026-12-03T00:00', '2026-12-03T14:30', 1), undefined);
});

test('last 24 h and 7 days keep their times and length', () => {
  assert.deepEqual(shift('2026-12-02T14:30', '2026-12-03T14:30', -1), iso('2026-12-01T14:30', '2026-12-02T14:30'));
  assert.deepEqual(shift('2026-11-26T14:30', '2026-12-03T14:30', -1), iso('2026-11-19T14:30', '2026-11-26T14:30'));
});

test('a short range steps by one day', () => {
  assert.deepEqual(shift('2026-12-03T07:00', '2026-12-03T09:00', -1), iso('2026-12-02T07:00', '2026-12-02T09:00'));
});

test('Referer only for the OSM tile servers', () => {
  const origin = 'strict-origin-when-cross-origin';
  assert.equal(tileReferrerPolicy('https://tile.openstreetmap.org/{z}/{x}/{y}.png'), origin);
  assert.equal(tileReferrerPolicy('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'), origin);
  assert.equal(tileReferrerPolicy('https://basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png'), 'no-referrer');
  assert.equal(tileReferrerPolicy('https://tile.openstreetmap.org.evil.example/{z}/{x}/{y}.png'), 'no-referrer');
  assert.equal(tileReferrerPolicy('/local/tiles/{z}/{x}/{y}.png'), 'no-referrer');
  assert.equal(tileReferrerPolicy('not a url'), 'no-referrer');
});

test('tile_referrer sends the origin to any tile server', () => {
  const carto = 'https://basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png';
  assert.equal(tileReferrerPolicy(carto, true), 'strict-origin-when-cross-origin');
  assert.equal(tileReferrerPolicy(carto, 'yes'), 'no-referrer'); // only a real true from YAML
});
