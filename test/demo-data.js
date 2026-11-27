// Invented people and routes for the demo page and screenshots.
// Nothing here is real data: the places are random spots in western Prague.

const PLACES = {
  home: [50.0905, 14.3505],   // Petřiny
  work: [50.1035, 14.3920],   // Dejvice
  shop: [50.0960, 14.3700],   // Vokovice
  school: [50.0840, 14.3640], // Břevnov
  park: [50.0830, 14.3320],   // Obora Hvězda
};

const ROUTES = {
  homeToWork: [PLACES.home, [50.0935, 14.3580], [50.0970, 14.3660], [50.1000, 14.3760], [50.1025, 14.3850], PLACES.work],
  workToShop: [PLACES.work, [50.1010, 14.3850], [50.0985, 14.3780], [50.0970, 14.3740], PLACES.shop],
  shopToHome: [PLACES.shop, [50.0935, 14.3600], PLACES.home],
  homeToSchool: [PLACES.home, [50.0880, 14.3550], [50.0860, 14.3600], PLACES.school],
  schoolToPark: [PLACES.school, [50.0830, 14.3540], [50.0835, 14.3420], PLACES.park],
  parkToHome: [PLACES.park, [50.0870, 14.3410], PLACES.home],
};

export const DEMO_ENTITIES = [
  { entity: 'device_tracker.alice_phone', name: 'Alice', color: '#2f7de1' },
  { entity: 'device_tracker.bob_phone', name: 'Bob', color: '#e0457b' },
  { entity: 'device_tracker.family_car', name: 'Car', color: '#f08c00' },
];

// Daily schedule per entity: [start "HH:MM", route, minutes]. Between trips the entity stands.
const SCHEDULE = {
  'device_tracker.alice_phone': [['07:40', 'homeToWork', 22], ['16:30', 'workToShop', 12], ['17:05', 'shopToHome', 8]],
  'device_tracker.bob_phone': [['08:10', 'homeToSchool', 15], ['14:00', 'schoolToPark', 18], ['15:40', 'parkToHome', 12]],
  // The car tracker reports rarely: only at departure and arrival (tests the departure estimate).
  'device_tracker.family_car': [['07:40', 'homeToWork', 22, 'sparse'], ['16:30', 'workToShop', 12, 'sparse'], ['17:05', 'shopToHome', 8, 'sparse']],
};

const lerp = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
const segLen = (a, b) => Math.hypot(a[0] - b[0], (a[1] - b[1]) * Math.cos(a[0] * Math.PI / 180));

/** Points along a polyline, evenly spread in distance, every `stepSec` seconds. */
function alongRoute(route, startMs, minutes, stepSec = 40) {
  const lens = route.slice(1).map((p, i) => segLen(route[i], p));
  const total = lens.reduce((a, b) => a + b, 0);
  const n = Math.max(1, Math.round((minutes * 60) / stepSec));
  const out = [];
  for (let k = 0; k <= n; k++) {
    let d = (total * k) / n, i = 0;
    while (i < lens.length - 1 && d > lens[i]) { d -= lens[i]; i++; }
    out.push({ t: startMs + (minutes * 60e3 * k) / n, ll: lerp(route[i], route[i + 1], Math.min(1, d / lens[i])) });
  }
  return out;
}

/** Deterministic pseudo-random GPS noise (a few metres), so every load looks the same. */
function jitter(ll, seed) {
  const r = (x) => (Math.sin(seed * 12.9898 + x * 78.233) * 43758.5453) % 1;
  return [ll[0] + r(1) * 0.0001, ll[1] + r(2) * 0.00015];
}

/** Full invented history of one entity from 3 days ago until now, as HA-like rows. */
function buildRows(entityId, nowMs) {
  const rows = [];
  const push = (t, ll, acc = 12) => {
    if (t <= nowMs) rows.push({ lu: t / 1000, a: { latitude: ll[0], longitude: ll[1], gps_accuracy: acc } });
  };
  const day0 = new Date(nowMs); day0.setHours(0, 0, 0, 0);
  let pos = PLACES.home;
  let arrivedMs = day0.getTime() - 3 * 86400e3;
  push(arrivedMs, pos);
  for (let d = -2; d <= 0; d++) {
    const base = new Date(day0); base.setDate(base.getDate() + d);
    for (const [hm, routeName, minutes, mode] of SCHEDULE[entityId]) {
      const [h, m] = hm.split(':').map(Number);
      const start = new Date(base); start.setHours(h, m, 0, 0);
      const startMs = start.getTime();
      // GPS noise while standing: a point every 25 minutes (at most 3 h back) before the departure.
      const noiseFrom = Math.max(arrivedMs + 5 * 60e3, startMs - 3 * 3600e3);
      for (let t = noiseFrom; t < startMs - 60e3; t += 25 * 60e3) push(t, jitter(pos, t / 1e6), 20);
      const pts = alongRoute(ROUTES[routeName], startMs, minutes);
      (mode === 'sparse' ? [pts[0], pts[pts.length - 1]] : pts).forEach((p) => push(p.t, p.ll));
      pos = pts[pts.length - 1].ll;
      arrivedMs = pts[pts.length - 1].t;
    }
  }
  return rows.sort((a, b) => a.lu - b.lu);
}

/** Answers history/history_during_period like HA: the state valid at the start gets the start time. */
function historyDuringPeriod(allRows, msg) {
  const start = Date.parse(msg.start_time) / 1000, end = Date.parse(msg.end_time) / 1000;
  const result = {};
  for (const id of msg.entity_ids) {
    const rows = allRows[id] || [];
    const before = rows.filter((r) => r.lu < start).pop();
    const inside = rows.filter((r) => r.lu >= start && r.lu <= end);
    result[id] = before ? [{ ...before, lu: start }, ...inside] : inside;
  }
  return result;
}

/** A minimal fake `hass` object with what the card uses. */
export function createDemoHass({ lang = 'en', dark = false, units } = {}) {
  const now = Date.now();
  const allRows = Object.fromEntries(DEMO_ENTITIES.map((e) => [e.entity, buildRows(e.entity, now)]));
  const states = {};
  DEMO_ENTITIES.forEach((e) => {
    const last = allRows[e.entity][allRows[e.entity].length - 1];
    states[e.entity] = {
      entity_id: e.entity, state: 'not_home',
      attributes: { friendly_name: `${e.name} tracker`, ...last.a, source_type: 'gps' },
    };
  });
  states['zone.home'] = {
    entity_id: 'zone.home', state: '2',
    attributes: { friendly_name: 'Home', latitude: PLACES.home[0], longitude: PLACES.home[1], radius: 100 },
  };
  states['zone.work'] = {
    entity_id: 'zone.work', state: '1',
    attributes: { friendly_name: 'Work', latitude: PLACES.work[0], longitude: PLACES.work[1], radius: 120 },
  };
  return {
    states,
    language: lang,
    locale: { language: lang, time_format: 'language', number_format: 'language' },
    themes: { darkMode: dark },
    config: { latitude: PLACES.home[0], longitude: PLACES.home[1], unit_system: { length: units === 'mi' ? 'mi' : 'km' } },
    callWS: async (msg) => {
      if (msg.type !== 'history/history_during_period') throw new Error(`Unsupported: ${msg.type}`);
      await new Promise((r) => setTimeout(r, 150));
      return historyDuringPeriod(allRows, msg);
    },
  };
}
