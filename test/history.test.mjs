// Unit tests for the pure track logic. Run: npm test (node:test, no dependencies).
import assert from 'node:assert/strict';
import { test } from 'node:test';

// esbuild injects the version at build time; the sources need it defined before import.
globalThis.__CARD_VERSION__ = 'test';
globalThis.__CARD_DEV__ = false;
const { DEFAULT_CONFIG, GAP_SPEED } = await import('../src/constants.js');
const { analyseTrack, buildTrack, findArrivals, liveSpeed, trackPoints } = await import('../src/history.js');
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

/** Point `m` metres east of HOME. */
const east = (m) => HOME.lon + m / (111195 * Math.cos((HOME.lat * Math.PI) / 180));
const SEC = 1e3;
/** Times of the kept points relative to T0, s. */
const keptSeconds = (rows) =>
  buildTrack(rows, [T0, T0 + 60 * MIN], DEFAULT_CONFIG).pts.map((p) => (p.t - T0) / SEC);

test('walking with frequent updates counts as movement', () => {
  // 1.2 m/s, a point every 10 s: 12 m between points, 30 points = 348 m
  const rows = Array.from({ length: 30 }, (_, i) => row(T0 + i * 10 * SEC, north(i * 12), HOME.lon));
  const tr = buildTrack(rows, [T0, T0 + 290 * SEC], DEFAULT_CONFIG); // ends on arrival, no stop
  assert.ok(Math.abs(tr.meters - 348) < 2, `meters ${tr.meters}`);
  assert.deepEqual(tr.moves, [[T0, T0 + 290 * SEC]]);
});

test('spike: a point that jumps away and straight back is dropped', () => {
  const rows = [
    row(T0, north(0), HOME.lon, { gps_accuracy: 8 }),
    row(T0 + 10 * SEC, north(20), HOME.lon, { gps_accuracy: 8 }),
    row(T0 + 16 * SEC, north(30), east(150), { gps_accuracy: 11 }), // 150 m aside, back right after
    row(T0 + 20 * SEC, north(40), HOME.lon, { gps_accuracy: 8 }),
    row(T0 + 30 * SEC, north(60), HOME.lon, { gps_accuracy: 8 }),
  ];
  assert.deepEqual(keptSeconds(rows), [0, 10, 20, 30]);
});

test('spike: two less accurate Wi-Fi points in a row are dropped', () => {
  const rows = [
    row(T0, HOME.lat, HOME.lon, { gps_accuracy: 15 }),
    row(T0 + 20 * SEC, north(100), HOME.lon, { gps_accuracy: 35 }),
    row(T0 + 40 * SEC, north(95), HOME.lon, { gps_accuracy: 30 }),
    row(T0 + 60 * SEC, north(5), HOME.lon, { gps_accuracy: 14 }),
  ];
  assert.deepEqual(keptSeconds(rows), [0, 60]);
});

test('spike: an accurate two-point detour is kept', () => {
  const rows = [
    row(T0, HOME.lat, HOME.lon, { gps_accuracy: 5 }),
    row(T0 + 20 * SEC, north(60), HOME.lon, { gps_accuracy: 5 }),
    row(T0 + 40 * SEC, north(60), east(30), { gps_accuracy: 5 }),
    row(T0 + 60 * SEC, north(2), HOME.lon, { gps_accuracy: 5 }),
  ];
  assert.deepEqual(keptSeconds(rows), [0, 20, 40, 60]);
});

test('spike: a return after more than two minutes is kept', () => {
  const rows = [
    row(T0, HOME.lat, HOME.lon),
    row(T0 + 70 * SEC, north(100), HOME.lon),
    row(T0 + 140 * SEC, north(5), HOME.lon),
  ];
  assert.deepEqual(keptSeconds(rows), [0, 70, 140]);
});

test('spike: a position far off after a silent stop is dropped', () => {
  // phone at home reports every few minutes, then one accurate-looking Wi-Fi position
  // 240 m off and right back home (pattern of 7. 12. 2026)
  const rows = [
    row(T0, HOME.lat, HOME.lon, { gps_accuracy: 25 }),
    row(T0 + 157 * SEC, north(160), east(-180), { gps_accuracy: 13 }),
    row(T0 + 184 * SEC, north(1), HOME.lon, { gps_accuracy: 23 }),
    row(T0 + 300 * SEC, HOME.lat, HOME.lon, { gps_accuracy: 20 }),
  ];
  assert.deepEqual(keptSeconds(rows), [0, 184, 300]);
});

test('spike: after a silent stop a return later than two minutes is kept', () => {
  const rows = [
    row(T0, HOME.lat, HOME.lon),
    row(T0 + 157 * SEC, north(160), east(-180)),
    row(T0 + 300 * SEC, north(1), HOME.lon),
  ];
  assert.deepEqual(keptSeconds(rows), [0, 157, 300]);
});

test('spike: a phone flipping between home and a Wi-Fi position 200 m off stays home', () => {
  // indoors, every 10–20 s; the far points are as accurate as the home ones
  // (pattern of 1. 12. 2026; i adds a metre of jitter, so no two points are identical)
  const seq = 'HHFHFHFFHHFHH';
  const rows = [...seq].map((place, i) => row(T0 + i * 12 * SEC,
    place === 'H' ? north(i) : north(200 + i), place === 'H' ? HOME.lon : east(-60),
    { gps_accuracy: 18 }));
  const kept = buildTrack(rows, [T0, T0 + 60 * MIN], DEFAULT_CONFIG).pts;
  assert.ok(kept.every((p) => p.lon === HOME.lon), `kept ${kept.map((p) => (p.t - T0) / SEC)}`);
});

test('spike: an accurate-looking Wi-Fi position 100 m aside is dropped even next to noisy points', () => {
  // Walk home on 3 Dec 2026: GPS every ~10 s mixed with Wi-Fi points; one of them claims
  // ±7 m but lies 100 m aside. The noisy point before it must not be dropped first, or the
  // jump is no longer recognised.
  const rows = [
    row(T0, north(-7), east(-46), { gps_accuracy: 7 }),
    row(T0 + 40 * SEC, north(0), east(0), { gps_accuracy: 6 }),
    row(T0 + 50 * SEC, north(10), east(4), { gps_accuracy: 23 }),
    row(T0 + 60 * SEC, north(39), east(-93), { gps_accuracy: 7 }), // Wi-Fi, 100 m aside
    row(T0 + 72 * SEC, north(36), east(18), { gps_accuracy: 29 }),
    row(T0 + 84 * SEC, north(29), east(26), { gps_accuracy: 14 }),
    row(T0 + 95 * SEC, north(27), east(33), { gps_accuracy: 23 }),
    row(T0 + 108 * SEC, north(-1), east(26), { gps_accuracy: 6 }),
  ];
  const kept = keptSeconds(rows);
  assert.ok(!kept.includes(60), `kept ${kept}`);
  assert.ok(kept.includes(40) && kept.includes(108), `kept ${kept}`);
});

test('spike: walking keeps accurate points and drops a less accurate one off to the side', () => {
  const rows = [
    row(T0, north(0), HOME.lon, { gps_accuracy: 6 }),
    row(T0 + 10 * SEC, north(13), HOME.lon, { gps_accuracy: 6 }),
    row(T0 + 20 * SEC, north(20), east(20), { gps_accuracy: 30 }), // Wi-Fi, 20 m aside
    row(T0 + 30 * SEC, north(39), HOME.lon, { gps_accuracy: 6 }),
    row(T0 + 40 * SEC, north(52), east(4), { gps_accuracy: 6 }), // a real small swerve
    row(T0 + 50 * SEC, north(65), HOME.lon, { gps_accuracy: 6 }),
  ];
  assert.deepEqual(keptSeconds(rows), [0, 10, 30, 40, 50]);
});

test('spike: of two points seconds apart but far apart the less accurate one goes, even with sparse points', () => {
  // Walk to school on 2 Dec 2026 without GPS: points every ~3 min, a Wi-Fi position 190 m
  // ahead and 2 s later a GPS fix back where the walk really was.
  const rows = [
    row(T0, north(0), HOME.lon, { gps_accuracy: 7 }),
    row(T0 + 187 * SEC, north(20), east(-190), { gps_accuracy: 29 }),
    row(T0 + 386 * SEC, north(90), east(-320), { gps_accuracy: 63 }), // Wi-Fi, 190 m off
    row(T0 + 388 * SEC, north(50), east(-130), { gps_accuracy: 19 }),
    row(T0 + 514 * SEC, north(60), east(-200), { gps_accuracy: 10 }),
  ];
  assert.deepEqual(keptSeconds(rows), [0, 187, 388, 514]);
});

test('dense GPS: Wi-Fi positions between much more accurate fixes are dropped', () => {
  // Walk home from school on 2 Dec 2026: GPS fixes every 20 s at 5–8 m, Wi-Fi positions
  // at 20–40 m slipped in between, some of them for over a minute while GPS was weak.
  const rows = [
    row(T0, north(0), HOME.lon, { gps_accuracy: 6 }),
    row(T0 + 11 * SEC, north(10), east(15), { gps_accuracy: 23 }),
    row(T0 + 20 * SEC, north(28), HOME.lon, { gps_accuracy: 7 }),
    row(T0 + 42 * SEC, north(45), east(-20), { gps_accuracy: 22 }),
    row(T0 + 64 * SEC, north(70), east(10), { gps_accuracy: 19 }),
    row(T0 + 86 * SEC, north(85), east(-15), { gps_accuracy: 24 }),
    row(T0 + 106 * SEC, north(110), HOME.lon, { gps_accuracy: 6 }),
  ];
  assert.deepEqual(keptSeconds(rows), [0, 20, 106]);
});

test('dense GPS: sparse points of similar accuracy are not judged', () => {
  const rows = [
    row(T0, north(0), HOME.lon, { gps_accuracy: 8 }),
    row(T0 + 60 * SEC, north(80), east(15), { gps_accuracy: 12 }), // not 2× worse
    row(T0 + 150 * SEC, north(200), HOME.lon, { gps_accuracy: 30 }),
    row(T0 + 300 * SEC, north(400), HOME.lon, { gps_accuracy: 6 }), // better, but 150 s away
  ];
  assert.deepEqual(keptSeconds(rows), [0, 60, 150, 300]);
});

test('thinning: dawdling within GPS jitter keeps one point a minute and the last one', () => {
  // 2 Dec 2026 at school: fixes every 20 s at 8 m, moving only 5 m at a time.
  const rows = Array.from({ length: 10 }, (_, i) =>
    row(T0 + i * 20 * SEC, north(i * 5), east(i % 2 ? 6 : -6), { gps_accuracy: 8 }));
  assert.deepEqual(keptSeconds(rows), [0, 60, 120, 180]);
});

test('thinning: of two fixes within jitter the more accurate one stays', () => {
  // 3 Dec 2026 at school: a Wi-Fi fix (41 m) and a GPS fix (9 m) delivered 6 ms apart.
  const rows = [
    row(T0, north(0), HOME.lon, { gps_accuracy: 20 }),
    row(T0 + 30 * SEC, north(100), HOME.lon, { gps_accuracy: 41 }),
    row(T0 + 30 * SEC + 6, north(110), HOME.lon, { gps_accuracy: 9 }),
    row(T0 + 50 * SEC, north(300), HOME.lon, { gps_accuracy: 9 }),
  ];
  assert.deepEqual(keptSeconds(rows), [0, 30.006, 50]);
});

test('thinning: walking further than the jitter keeps every point', () => {
  const rows = Array.from({ length: 6 }, (_, i) => row(T0 + i * 20 * SEC, north(i * 25), HOME.lon, { gps_accuracy: 8 }));
  assert.deepEqual(keptSeconds(rows), [0, 20, 40, 60, 80, 100]);
});

test('spike: a fast but possible move between two points seconds apart is kept', () => {
  const rows = [
    row(T0, north(0), HOME.lon, { gps_accuracy: 5 }),
    row(T0 + 10 * SEC, north(300), HOME.lon, { gps_accuracy: 5 }), // 30 m/s, a car
    row(T0 + 12 * SEC, north(360), HOME.lon, { gps_accuracy: 5 }),
    row(T0 + 22 * SEC, north(660), HOME.lon, { gps_accuracy: 5 }),
  ];
  assert.deepEqual(keptSeconds(rows), [0, 10, 12, 22]);
});

test('fast detour: an accurate repeat of an old position while walking is dropped', () => {
  // 1.2 m/s, a point every 20 s; at 70 s the phone repeats the fix from 20 s (48 m back in 10 s)
  const rows = [0, 20, 40, 60, 80, 100, 120].map((s) => row(T0 + s * SEC, north(s * 1.2), HOME.lon, { gps_accuracy: 8 }));
  rows.splice(4, 0, row(T0 + 70 * SEC, north(24), HOME.lon, { gps_accuracy: 8 }));
  assert.deepEqual(keptSeconds(rows), [0, 20, 40, 60, 80, 100, 120]);
});

test('fast detour: turning back at walking pace is kept', () => {
  const rows = [0, 20, 40, 60, 80, 100].map((s, i) =>
    row(T0 + s * SEC, north(i <= 3 ? i * 24 : (6 - i) * 24), HOME.lon, { gps_accuracy: 8 }));
  assert.deepEqual(keptSeconds(rows), [0, 20, 40, 60, 80, 100]);
});

test('stop: its points are drawn at its position, weighted by accuracy and time', () => {
  const rows = [
    row(T0, HOME.lat, HOME.lon, { gps_accuracy: 5 }),
    row(T0 + 5 * MIN, north(100), HOME.lon, { gps_accuracy: 40 }), // Wi-Fi position 100 m off
    row(T0 + 10 * MIN, north(4), HOME.lon, { gps_accuracy: 5 }),
    row(T0 + 15 * MIN, north(3000), HOME.lon, { gps_accuracy: 5 }),
  ];
  const tr = buildTrack(rows, [T0, T0 + 15 * MIN], DEFAULT_CONFIG);
  assert.equal(tr.stops.length, 1);
  const stop = tr.stops[0];
  assert.ok(distance(stop, HOME) < 5, `stop ${distance(stop, HOME)} m from home`);
  assert.equal(tr.path.length, tr.pts.length);
  tr.path.slice(0, 3).forEach((p, i) => {
    assert.deepEqual([p.t, p.lat, p.lon], [tr.pts[i].t, stop.lat, stop.lon]);
  });
  assert.equal(tr.pts[1].lat, north(100)); // the points themselves are untouched
  assert.equal(tr.path[3], tr.pts[3]);
});

test('stop: a walk around the block before staying home does not move it', () => {
  // 4 Dec: arrival with a stroll 50–90 m from home (points every 20 s, ±9 m), then an hour
  // at home (points every 3 min, ±11 m). The mean put the stop across the street.
  const walk = [90, 80, 70, 60, 50, 60, 70, 80, 90, 80, 70, 60, 50, 40, 30, 20].map((m, i) =>
    row(T0 + i * 20 * SEC, north(-m), HOME.lon, { gps_accuracy: 9 }));
  const home = Array.from({ length: 20 }, (_, i) =>
    row(T0 + 6 * MIN + i * 3 * MIN, north(i % 2 ? 2 : -2), HOME.lon, { gps_accuracy: 11 }));
  const tr = buildTrack([...walk, ...home], [T0, T0 + 70 * MIN], DEFAULT_CONFIG);
  assert.equal(tr.stops.length, 1);
  assert.ok(distance(tr.stops[0], HOME) < 5, `stop ${distance(tr.stops[0], HOME)} m from home`);
});

test('stop: a precise fix on the way in, then a silent phone, does not move it', () => {
  // 8 Dec: arrival with GPS ±4–6 m, the last fix 50 m off (at the neighbours') followed by
  // 3 min of silence, then indoor positions at home (±10–36 m). Weighting by 1/accuracy²
  // put the end of the route at the neighbours'.
  const rows = [
    row(T0, north(-92), HOME.lon, { gps_accuracy: 4 }),
    row(T0 + 40 * SEC, north(-79), HOME.lon, { gps_accuracy: 5 }),
    row(T0 + 66 * SEC, north(-50), HOME.lon, { gps_accuracy: 6 }),
    row(T0 + 250 * SEC, north(1), HOME.lon, { gps_accuracy: 36 }),
    row(T0 + 10 * MIN, HOME.lat, HOME.lon, { gps_accuracy: 10 }),
    row(T0 + 75 * MIN, north(-1), HOME.lon, { gps_accuracy: 14 }),
  ];
  const tr = buildTrack(rows, [T0, T0 + 160 * MIN], DEFAULT_CONFIG);
  assert.equal(tr.stops.length, 1);
  assert.ok(distance(tr.stops[0], HOME) < 5, `stop ${distance(tr.stops[0], HOME)} m from home`);
});

test('car: a straight drive and a right-angle turn are kept', () => {
  // 15 m/s (54 km/h), a point every 20 s = 300 m apart
  const rows = [
    row(T0, HOME.lat, HOME.lon, { gps_accuracy: 5 }),
    row(T0 + 20 * SEC, north(300), HOME.lon, { gps_accuracy: 5 }),
    row(T0 + 40 * SEC, north(600), HOME.lon, { gps_accuracy: 5 }),
    row(T0 + 60 * SEC, north(600), east(300), { gps_accuracy: 5 }),
    row(T0 + 80 * SEC, north(600), east(600), { gps_accuracy: 5 }),
  ];
  assert.deepEqual(keptSeconds(rows), [0, 20, 40, 60, 80]);
});

test('car: a lagging less accurate point behind the car is dropped', () => {
  const rows = [
    row(T0, HOME.lat, HOME.lon, { gps_accuracy: 5 }),
    row(T0 + 20 * SEC, north(300), HOME.lon, { gps_accuracy: 5 }),
    row(T0 + 40 * SEC, north(50), HOME.lon, { gps_accuracy: 40 }), // stale network position
    row(T0 + 60 * SEC, north(900), HOME.lon, { gps_accuracy: 5 }),
  ];
  assert.deepEqual(keptSeconds(rows), [0, 20, 60]);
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

test('spike: a batch of equally accurate fixes stamped within one second is kept', () => {
  const rows = [
    row(T0, north(0), HOME.lon, { gps_accuracy: 3 }),
    row(T0 + 24 * SEC, north(350), HOME.lon, { gps_accuracy: 3 }),
    row(T0 + 24.4 * SEC, north(505), HOME.lon, { gps_accuracy: 3 }), // same batch, 155 m on
    row(T0 + 33 * SEC, north(675), HOME.lon, { gps_accuracy: 3 }),
  ];
  assert.equal(keptSeconds(rows).length, 4);
});

test('jitter of a tracker without accuracy is not counted as movement', () => {
  // Stands 5 min (shorter than stop_minutes) and the position hops ±8 m every 10 s.
  const rows = Array.from({ length: 30 }, (_, i) => row(T0 + i * 10 * SEC, north(i % 2 ? 8 : -8), HOME.lon));
  const tr = buildTrack(rows, [T0, T0 + 290 * SEC], DEFAULT_CONFIG);
  assert.ok(tr.meters < 100, `meters ${tr.meters}`); // 470 m when every hop counted
});

test('analyseTrack can run again with a later end: a stop at the end appears', () => {
  const rows = [row(T0, north(-3000), HOME.lon), row(T0 + 5 * MIN, HOME.lat, HOME.lon)];
  const pts = trackPoints(rows, T0, DEFAULT_CONFIG);
  assert.equal(analyseTrack(pts, T0 + 8 * MIN, DEFAULT_CONFIG).stops.length, 0);
  const later = analyseTrack(pts, T0 + 20 * MIN, DEFAULT_CONFIG);
  assert.equal(later.stops.length, 1);
  assert.equal(later.meters, analyseTrack(pts, T0 + 8 * MIN, DEFAULT_CONFIG).meters);
});

test('live speed: walking shows a speed, jitter after arrival does not', () => {
  const at = (rows, t) => liveSpeed(buildTrack(rows, [T0, t], DEFAULT_CONFIG), t, 180 * SEC);
  const acc = { gps_accuracy: 5 };
  // Walking 1.2 m/s, a fix every 5 s: the newest point is only 6 m from the last kept one.
  const walk = Array.from({ length: 21 }, (_, i) => row(T0 + i * 5 * SEC, north(i * 6), HOME.lon, acc));
  const v = at(walk, T0 + 100 * SEC);
  assert.ok(Math.abs(v - 1.2) < 0.3, `walking ${v}`);
  // Arrived by car, then a minute and a half of 15 m jitter every 5 s.
  const car = [row(T0, north(-3000), HOME.lon, acc), row(T0 + 3 * MIN, HOME.lat, HOME.lon, acc)];
  const jitter = Array.from({ length: 18 }, (_, i) =>
    row(T0 + 3 * MIN + (i + 1) * 5 * SEC, north(i % 2 ? 0 : 15), HOME.lon, { gps_accuracy: 15 }));
  assert.equal(at([...car, ...jitter], T0 + 4.5 * MIN), 0);
  // The newest position is too old.
  assert.equal(at(walk, T0 + 100 * SEC + 181 * SEC), 0);
});
