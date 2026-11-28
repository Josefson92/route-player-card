// Loading location history from Home Assistant and turning it into tracks:
// filtered points, segments between them, stops and movement intervals.
// Everything here is plain data – no Leaflet, no DOM.

import {
  ARRIVAL_LOOKBACK, GAP_MIN_SECONDS, GAP_SPEED, MAX_SPEED, MOVE_MERGE_MS, MOVE_MIN_DIST,
} from './constants.js';
import { distance } from './utils.js';

/**
 * Fetches full history (with attributes) for the given entities.
 * Location changes are attribute-only changes, so significant_changes_only must be false.
 * Returns { [entity_id]: rows }, where a row is { lu, lc?, a? } in HA's compressed format.
 */
export function fetchHistory(hass, startMs, endMs, entityIds) {
  return hass.callWS({
    type: 'history/history_during_period',
    start_time: new Date(startMs).toISOString(),
    end_time: new Date(endMs).toISOString(),
    entity_ids: entityIds,
    minimal_response: false,
    no_attributes: false,
    significant_changes_only: false,
  });
}

/**
 * Rows of one entity from a fetchHistory() result. Only own array values count, so an
 * id like "toString" or "__proto__" cannot pick up an Object.prototype member.
 */
export function historyRows(res, entityId) {
  const rows = res && Object.prototype.hasOwnProperty.call(res, entityId) ? res[entityId] : null;
  return Array.isArray(rows) ? rows : [];
}

/**
 * Converts history rows to points { t, lat, lon }, dropping rows without a location
 * and rows with poor GPS accuracy. Rows without attributes inherit the previous ones.
 * Times earlier than `minT` are clamped to it.
 */
function rowsToPoints(rows, maxAccuracy, minT) {
  const points = [];
  let attrs = {};
  for (const row of rows) {
    attrs = row.a || attrs;
    const { latitude: lat, longitude: lon, gps_accuracy: accuracy } = attrs;
    if (typeof lat !== 'number' || typeof lon !== 'number') continue;
    if (typeof accuracy === 'number' && accuracy > maxAccuracy) continue;
    const point = { t: Math.max((row.lu || row.lc) * 1000, minT), lat, lon };
    if (typeof accuracy === 'number') point.acc = accuracy; // m, drawn around the selected entity
    points.push(point);
  }
  return points;
}

/** Removes duplicates and GPS jumps; keeps times strictly increasing. */
function cleanPoints(points) {
  const out = [];
  for (const p of points) {
    const prev = out[out.length - 1];
    if (prev) {
      if (prev.lat === p.lat && prev.lon === p.lon) continue;
      const dt = (p.t - prev.t) / 1000;
      const d = distance(prev, p);
      if (dt > 0 && d / dt > MAX_SPEED && d > 1000) continue; // GPS jump
      if (p.t <= prev.t) { out[out.length - 1] = p; continue; }
    }
    out.push(p);
  }
  return out;
}

/**
 * Segments between consecutive points. When the tracker was silent for a long time,
 * the entity most likely stood still and then drove: the departure `dep` is estimated
 * backwards from the arrival at GAP_SPEED. Without this the marker would crawl for hours.
 */
function buildSegments(points) {
  const segs = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1];
    const dist = distance(a, b);
    const dt = (b.t - a.t) / 1000;
    const travel = dist / GAP_SPEED;
    const dep = dt > GAP_MIN_SECONDS && dt > travel * 2 ? b.t - travel * 1000 : a.t;
    segs.push({ dist, dep, move: dist > MOVE_MIN_DIST });
  }
  return segs;
}

/**
 * Stops: runs of points within `radius` of the first one lasting at least `minMinutes`.
 * Each point inside a stop gets `stop` = index of that stop.
 * `arr` is the real arrival; for a stop at the very start of the range it is
 * refined later by findArrivals().
 */
function findStops(points, segs, rangeEnd, radius, minMinutes) {
  const stops = [];
  let i = 0;
  while (i < points.length) {
    let j = i;
    while (j + 1 < points.length && distance(points[i], points[j + 1]) < radius) j++;
    const t1 = j + 1 < points.length ? segs[j].dep : rangeEnd;
    if (t1 - points[i].t >= minMinutes * 60e3) {
      let lat = 0, lon = 0;
      for (let k = i; k <= j; k++) {
        lat += points[k].lat; lon += points[k].lon;
        points[k].stop = stops.length;
      }
      const n = j - i + 1;
      stops.push({ t0: points[i].t, t1, arr: points[i].t, lat: lat / n, lon: lon / n });
    }
    i = j + 1;
  }
  return stops;
}

/**
 * Movement intervals [start, end] for the timeline and the travelled distance.
 * GPS noise inside a single stop is not counted.
 */
function findMoves(points, segs) {
  const moves = [];
  let meters = 0;
  segs.forEach((s, k) => {
    const a = points[k], b = points[k + 1];
    if (a.stop !== undefined && a.stop === b.stop) s.move = false;
    if (!s.move) return;
    meters += s.dist;
    const last = moves[moves.length - 1];
    if (last && s.dep - last[1] < MOVE_MERGE_MS) last[1] = b.t;
    else moves.push([s.dep, b.t]);
  });
  return { moves, meters };
}

/**
 * Builds a track from history rows of one entity within range [from, to] (ms).
 * Returns { pts, segs, stops, moves, meters }.
 */
export function buildTrack(rows, [from, to], cfg) {
  const pts = cleanPoints(rowsToPoints(rows, cfg.max_accuracy, from));
  const segs = buildSegments(pts);
  const stops = findStops(pts, segs, to, cfg.stop_radius, cfg.stop_minutes);
  const { moves, meters } = findMoves(pts, segs);
  return { pts, segs, stops, moves, meters };
}

/**
 * HA returns the state valid at the range start with the range start as its time, not
 * with the real arrival time. Whoever was already standing before "from" would show a
 * stop starting at zero. This looks back up to ARRIVAL_LOOKBACK and sets `arr` of the
 * first stop to the real arrival (`arrOpen` = stood there for the whole lookback window).
 *
 * `tracks` is a list of { id, track }; failures are ignored (the stop then starts at "from").
 */
export async function findArrivals(hass, tracks, from, cfg) {
  const open = tracks.filter(({ track }) =>
    track.stops.length && track.stops[0].t0 === from && track.pts[0].t === from);
  if (!open.length) return;
  const lookbackStart = from - ARRIVAL_LOOKBACK * 1000;
  let res;
  try {
    res = await fetchHistory(hass, lookbackStart, from, open.map((o) => o.id));
  } catch (err) {
    return;
  }
  open.forEach(({ id, track }) => {
    const stop = track.stops[0];
    const pts = rowsToPoints(historyRows(res, id), cfg.max_accuracy, lookbackStart);
    if (!pts.length) return;
    let arr = from, reached = true;
    for (let k = pts.length - 1; k >= 0; k--) {
      if (distance(pts[k], stop) >= cfg.stop_radius) { reached = false; break; }
      arr = pts[k].t;
    }
    stop.arr = arr;
    stop.arrOpen = reached && arr === lookbackStart;
  });
}
