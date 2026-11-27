// Unit tests for the pure track logic. Run: npm test (node:test, no dependencies).
import assert from 'node:assert/strict';
import { test } from 'node:test';

// esbuild injects the version at build time; the sources need it defined before import.
globalThis.__CARD_VERSION__ = 'test';
const { DEFAULT_CONFIG, GAP_SPEED } = await import('../src/constants.js');
const { buildTrack, findArrivals } = await import('../src/history.js');
const { distance } = await import('../src/utils.js');

const HOME = { lat: 50.0755, lon: 14.4378 };
const T0 = Date.UTC(2026, 0, 1, 8, 0, 0); // ms
const MIN = 60e3;

/** History row in HA's compressed format (lu in seconds). */
const row = (ms, lat, lon, extra = {}) => ({ lu: ms / 1000, a: { latitude: lat, longitude: lon, ...extra } });
/** Point `m` metres north of HOME. */
const north = (m) => HOME.lat + m / 111195;

test('distance: about 1 km per 1/111 degree, never NaN', () => {
  assert.ok(Math.abs(distance(HOME, { lat: north(1000), lon: HOME.lon }) - 1000) < 1);
  assert.ok(Number.isFinite(distance({ lat: 0, lon: 0 }, { lat: 0, lon: 180 })));
});

test('drops inaccurate points and inherits attributes', () => {
  const rows = [
    row(T0, HOME.lat, HOME.lon),
    row(T0 + MIN, north(500), HOME.lon, { gps_accuracy: 500 }), // too inaccurate
    { lu: (T0 + 2 * MIN) / 1000 }, // no attributes → same as previous kept row → duplicate
  ];
  const tr = buildTrack(rows, [T0, T0 + 60 * MIN], DEFAULT_CONFIG);
  assert.equal(tr.pts.length, 1);
});

test('drops GPS jumps faster than ~250 km/h', () => {
  const rows = [
    row(T0, HOME.lat, HOME.lon),
    row(T0 + 10e3, north(5000), HOME.lon), // 5 km in 10 s
    row(T0 + 60e3, north(300), HOME.lon),
  ];
  const tr = buildTrack(rows, [T0, T0 + 60 * MIN], DEFAULT_CONFIG);
  assert.deepEqual(tr.pts.map((p) => p.t), [T0, T0 + 60e3]);
});

test('detects a stop and counts only the drive', () => {
  const rows = [
    row(T0, HOME.lat, HOME.lon),
    row(T0 + 15 * MIN, north(30), HOME.lon), // GPS noise at home
    row(T0 + 30 * MIN, north(50), HOME.lon),
    row(T0 + 35 * MIN, north(3000), HOME.lon),
    row(T0 + 40 * MIN, north(6000), HOME.lon),
  ];
  const tr = buildTrack(rows, [T0, T0 + 40 * MIN], DEFAULT_CONFIG);
  assert.equal(tr.stops.length, 1);
  assert.equal(tr.stops[0].t0, T0);
  assert.ok(Math.abs(tr.meters - 5950) < 5, `meters ${tr.meters}`);
  assert.equal(tr.moves.length, 1);
});

test('silent gap: departure is estimated backwards at GAP_SPEED', () => {
  const rows = [row(T0, HOME.lat, HOME.lon), row(T0 + 60 * MIN, north(4400), HOME.lon)];
  const tr = buildTrack(rows, [T0, T0 + 60 * MIN], DEFAULT_CONFIG);
  const expected = T0 + 60 * MIN - (tr.segs[0].dist / GAP_SPEED) * 1000;
  assert.ok(Math.abs(tr.segs[0].dep - expected) < 1);
});

test('first point before the range is clamped to "from"', () => {
  const tr = buildTrack([row(T0 - 5 * MIN, HOME.lat, HOME.lon)], [T0, T0 + 60 * MIN], DEFAULT_CONFIG);
  assert.equal(tr.pts[0].t, T0);
});

test('findArrivals looks back for the real arrival', async () => {
  const from = T0;
  const tr = buildTrack([row(from, HOME.lat, HOME.lon)], [from, from + 60 * MIN], DEFAULT_CONFIG);
  const arrival = from - 3 * 3600e3;
  const hass = {
    callWS: async () => ({
      'person.a': [row(arrival - 30 * MIN, north(5000), HOME.lon), row(arrival, HOME.lat, HOME.lon)],
    }),
  };
  await findArrivals(hass, [{ id: 'person.a', track: tr }], from, DEFAULT_CONFIG);
  assert.equal(tr.stops[0].arr, arrival);
  assert.equal(tr.stops[0].arrOpen, false);
});

test('findArrivals ignores a failed request', async () => {
  const tr = buildTrack([row(T0, HOME.lat, HOME.lon)], [T0, T0 + 60 * MIN], DEFAULT_CONFIG);
  const hass = { callWS: async () => { throw new Error('offline'); } };
  await findArrivals(hass, [{ id: 'person.a', track: tr }], T0, DEFAULT_CONFIG);
  assert.equal(tr.stops[0].arr, T0);
});
