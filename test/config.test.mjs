// Unit tests for config and history input hardening. Run: npm test.
import assert from 'node:assert/strict';
import { test } from 'node:test';

globalThis.__CARD_VERSION__ = 'test';
globalThis.__CARD_DEV__ = false;
const { DEFAULT_CONFIG, NUMBER_LIMITS } = await import('../src/constants.js');
const { historyRows } = await import('../src/history.js');
const { clampNumbers } = await import('../src/utils.js');

const clamp = (cfg) => clampNumbers({ ...DEFAULT_CONFIG, ...cfg }, NUMBER_LIMITS, DEFAULT_CONFIG);

test('clampNumbers: out-of-range values are clamped', () => {
  const cfg = clamp({ stop_minutes: 0, stop_radius: -5, hours: 999999, tile_max_zoom: 99 });
  assert.equal(cfg.stop_minutes, 1);
  assert.equal(cfg.stop_radius, 10);
  assert.equal(cfg.hours, 8760);
  assert.equal(cfg.tile_max_zoom, 25);
});

test('clampNumbers: non-numbers fall back to defaults, numeric strings are accepted', () => {
  const cfg = clamp({ hours: 'abc', max_accuracy: Infinity, stop_minutes: '15' });
  assert.equal(cfg.hours, DEFAULT_CONFIG.hours);
  assert.equal(cfg.max_accuracy, DEFAULT_CONFIG.max_accuracy);
  assert.equal(cfg.stop_minutes, 15);
  const empty = clamp({ stop_minutes: null, stop_radius: '', hours: true });
  assert.equal(empty.stop_minutes, DEFAULT_CONFIG.stop_minutes);
  assert.equal(empty.stop_radius, DEFAULT_CONFIG.stop_radius);
  assert.equal(empty.hours, DEFAULT_CONFIG.hours);
});

test('clampNumbers: valid values and other options are kept', () => {
  const cfg = clamp({ hours: 48, tile_url: 'x' });
  assert.equal(cfg.hours, 48);
  assert.equal(cfg.tile_url, 'x');
});

test('historyRows: only own array values', () => {
  const rows = [{ lu: 1 }];
  assert.deepEqual(historyRows({ 'person.a': rows }, 'person.a'), rows);
  assert.deepEqual(historyRows({}, 'toString'), []);
  assert.deepEqual(historyRows({}, '__proto__'), []);
  assert.deepEqual(historyRows({ 'person.a': 'x' }, 'person.a'), []);
  assert.deepEqual(historyRows(undefined, 'person.a'), []);
});
