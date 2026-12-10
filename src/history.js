// Loading location history from Home Assistant and turning it into tracks:
// filtered points, segments between them, stops and movement intervals.
// Everything here is plain data – no Leaflet, no DOM.

import {
  ARRIVAL_LOOKBACK, GAP_MIN_SECONDS, GAP_SPEED, MAX_SPEED, MAX_SPEED_MIN_JUMP, MOVE_MERGE_MS, SPIKE,
  STOP_CENTRE, THIN,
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
      if (dt > 0 && d / dt > MAX_SPEED && d > MAX_SPEED_MIN_JUMP) continue; // GPS jump
      if (p.t <= prev.t) { out[out.length - 1] = p; continue; }
    }
    out.push(p);
  }
  return out;
}

/** GPS accuracy of a point, m; 0 when the tracker does not report it. */
const accuracyOf = (p) => p.acc ?? 0;

/** Speed needed to get from a to b, m/s (at least 1 s apart, points may share a second). */
const speedBetween = (a, b) => distance(a, b) / Math.max(1, (b.t - a.t) / 1000);

/** Distance of p from the segment a–c, m (flat approximation, fine for a few hundred m). */
function offLine(a, p, c) {
  const k = Math.cos((a.lat * Math.PI) / 180);
  const cx = (c.lon - a.lon) * k, cy = c.lat - a.lat;
  const px = (p.lon - a.lon) * k, py = p.lat - a.lat;
  const len2 = cx * cx + cy * cy;
  const u = len2 ? Math.max(0, Math.min(1, (px * cx + py * cy) / len2)) : 0;
  return distance(p, { lat: a.lat + u * cy, lon: a.lon + (u * cx) / k });
}

/**
 * Of two consecutive points further than SPIKE.minDist apart that would need more than
 * MAX_SPEED to connect, drops the one at least SPIKE.noiseRatio × less accurate. Catches a
 * Wi-Fi position seconds before or after a GPS fix even when the points around are too
 * sparse for spikeLength(). Points of similar accuracy stay: a phone may deliver a batch
 * of good fixes that HA stamps with nearly the same time. The first point may be clamped
 * to the range start, so its time says nothing about speed and it is never compared.
 */
function removeImpossibleJumps(points) {
  const muchWorse = (p, than) => accuracyOf(p) > 0 && accuracyOf(p) >= SPIKE.noiseRatio * accuracyOf(than);
  const out = [];
  for (const p of points) {
    const prev = out[out.length - 1];
    if (out.length > 1 && distance(prev, p) > SPIKE.minDist && speedBetween(prev, p) > MAX_SPEED) {
      if (muchWorse(p, prev)) continue;
      if (muchWorse(prev, p)) { out[out.length - 1] = p; continue; }
    }
    out.push(p);
  }
  return out;
}

/**
 * Drops points that sit between much more accurate ones close in time: while the phone
 * sends GPS fixes every few seconds, Wi-Fi and cell positions slipped in between add
 * nothing but zigzag. A point goes when within SPIKE.denseMs before and after it there is
 * a point at least SPIKE.denseRatio × more accurate. With sparse points (no GPS mode)
 * nothing changes; points without a reported accuracy are never judged.
 */
function removeInaccurateBetween(points) {
  const better = (q, p) => accuracyOf(q) > 0 && accuracyOf(q) * SPIKE.denseRatio <= accuracyOf(p);
  const hasBetter = (p, i, step) => {
    for (let j = i + step; j >= 0 && j < points.length; j += step) {
      const q = points[j];
      if (Math.abs(q.t - p.t) > SPIKE.denseMs) return false;
      if (better(q, p)) return true;
    }
    return false;
  };
  return points.filter((p, i) => !(accuracyOf(p) > 0 && hasBetter(p, i, -1) && hasBetter(p, i, 1)));
}

/**
 * Length of a GPS spike starting at points[i] right after the good point `a`
 * (0 = no spike). See SPIKE for the rules.
 */
function spikeLength(a, points, i) {
  const first = points[i];
  // After a silent stop the spike is timed from its own first point: a phone standing
  // still reports every few minutes, and that silence says nothing about the spike.
  const since = first.t - a.t > SPIKE.maxMs ? first.t : a.t;
  for (let k = 1; k <= SPIKE.maxPoints; k++) {
    const c = points[i + k];
    if (!c || c.t - since > SPIKE.maxMs) return 0;
    const spike = points.slice(i, i + k);
    const last = spike[k - 1];
    const worse = spike.every((b) => accuracyOf(b) > Math.max(accuracyOf(a), accuracyOf(c)));
    // Noise; unless `c` is reached only by a jump: then `c` may be a teleport, and judging it
    // needs `first` as its neighbour.
    if (k === 1 && worse
      && accuracyOf(first) >= SPIKE.noiseRatio * Math.max(accuracyOf(a), accuracyOf(c))
      && offLine(a, first, c) <= accuracyOf(first) && speedBetween(first, c) <= SPIKE.jumpSpeed) return 1;
    const away = Math.min(...spike.map((b) => Math.min(distance(a, b), distance(b, c))));
    if (away < SPIKE.minDist) continue;
    const back = distance(a, c);
    const returns = back < away * SPIKE.returnRatio;
    // `c` itself may be the bad point (e.g. lagging behind a car): then the next point
    // continues from the spike, not from `c`. Without a next point decide by accuracy.
    const d = points[i + k + 1];
    const confirmed = d ? distance(c, d) < distance(last, d) : worse;
    const cLagging = !confirmed && accuracyOf(c) > Math.max(...spike.map(accuracyOf));
    const teleport = speedBetween(a, first) > SPIKE.jumpSpeed && speedBetween(last, c) > SPIKE.jumpSpeed
      && spike.every((b) => distance(b, first) < away / 2); // spike points stay together
    // A teleport is judged against noisy neighbours too (a Wi-Fi point beside a GPS one):
    // the return only has to land within their reported accuracy.
    const backWithin = Math.max(0, back - Math.max(accuracyOf(a), accuracyOf(c)));
    if ((returns || backWithin < away * SPIKE.returnRatio) && teleport && !cLagging) return k;
    if (k > SPIKE.maxReturn) continue;
    // Two points in a row could be a real detour; drop them only when they are less accurate.
    if (returns && confirmed && (k === 1 || worse)) return k;
    if (k === 1 && worse && distance(a, first) + distance(first, c) > back * SPIKE.detour) return 1;
  }
  return 0;
}

/** One left-to-right pass of removeSpikes(). */
function removeSpikesOnce(points) {
  const out = [];
  for (let i = 0; i < points.length; i++) {
    const cut = out.length ? spikeLength(out[out.length - 1], points, i) : 0;
    if (cut) i += cut - 1;
    else out.push(points[i]);
  }
  return out;
}

/**
 * Removes GPS spikes (points that jump away and immediately back). Repeats a few passes:
 * when a phone flips between two places, each pass leaves fewer flips to resolve.
 */
function removeSpikes(points) {
  let out = points;
  for (let pass = 0; pass < SPIKE.passes; pass++) {
    const next = removeSpikesOnce(out);
    if (next.length === out.length) break;
    out = next;
  }
  return out;
}

/**
 * Drops a single point the track reaches much faster than it moves just before and after it
 * (fast detour, see SPIKE). A phone may repeat a position from a minute ago between good
 * fixes: at walking pace that draws a sharp tooth, yet the point is accurate and too slow
 * for the other rules. The pace needs both neighbouring segments, each within SPIKE.maxMs;
 * a vehicle never detours like that at several times its own speed. Points stamped within
 * THIN.batchMs are not judged: a phone may deliver a batch of fixes and their speed says nothing.
 */
function removeFastDetours(points) {
  const quick = (p, q) => q.t - p.t <= SPIKE.maxMs;
  const out = [];
  points.forEach((b, i) => {
    const z = out[out.length - 2], a = out[out.length - 1], c = points[i + 1], d = points[i + 2];
    if (z && d && quick(z, a) && quick(a, c) && quick(c, d) && b.t - a.t >= THIN.batchMs) {
      const away = distance(a, b);
      const speed = speedBetween(a, b);
      const pace = Math.max(speedBetween(z, a), speedBetween(c, d));
      if (away >= SPIKE.minDist && away + distance(b, c) > distance(a, c) * SPIKE.detour
        && speed >= SPIKE.paceMinSpeed && speed >= SPIKE.paceRatio * pace) return;
    }
    out.push(b);
  });
  return out;
}

/** Points closer than this cannot be told from GPS jitter, m (see THIN). */
function jitterBetween(a, b) {
  return THIN.factor * Math.max(accuracyOf(a) || THIN.unknownAcc, accuracyOf(b) || THIN.unknownAcc);
}

/**
 * Skips points that moved less than GPS jitter since the last kept point (see THIN).
 * Of two such points delivered within THIN.batchMs the more accurate one stays (a phone may
 * send a Wi-Fi and a GPS fix milliseconds apart); later points never replace a kept one, so
 * the times of stops hold. The first point is never replaced (its time may be clamped to
 * the range start) and the last point always stays, so the track ends where the entity is.
 */
function thinSlow(points) {
  const out = [];
  points.forEach((p, i) => {
    const prev = out[out.length - 1];
    const skip = prev && i < points.length - 1
      && p.t - prev.t < THIN.maxMs && distance(prev, p) < jitterBetween(prev, p);
    if (!skip) out.push(p);
    else if (out.length > 1 && p.t - prev.t < THIN.batchMs
      && accuracyOf(prev) > 0 && accuracyOf(p) < accuracyOf(prev)) out[out.length - 1] = p;
  });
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
    segs.push({ dist, dep, move: true });
  }
  return segs;
}

/**
 * Weighted median of the points of a stop, latitude and longitude separately (see
 * STOP_CENTRE). Unlike a mean, it is not pulled aside by a walk around the block or by
 * Wi-Fi positions: checked against known places on a week of two phones, the median
 * error dropped from 20 m (mean weighted by accuracy) to 2 m. `end` (ms) closes the
 * last point's time.
 */
function stopCentre(points, end) {
  const items = points.map((p, k) => {
    const until = k + 1 < points.length ? points[k + 1].t : end;
    const ms = Math.min(Math.max(until - p.t, STOP_CENTRE.minMs), STOP_CENTRE.maxMs);
    const acc = Math.max(accuracyOf(p) || THIN.unknownAcc, STOP_CENTRE.minAcc);
    return { p, w: ms / acc ** 2 };
  });
  const half = items.reduce((sum, it) => sum + it.w, 0) / 2;
  const median = (key) => {
    let sum = 0;
    const sorted = items.slice().sort((a, b) => a.p[key] - b.p[key]);
    for (const it of sorted) {
      sum += it.w;
      if (sum >= half) return it.p[key];
    }
    return sorted[sorted.length - 1].p[key]; // only if rounding leaves sum < half
  };
  return { lat: median('lat'), lon: median('lon') };
}

/**
 * Stops: runs of points within `radius` of the first one lasting at least `minMinutes`.
 * Each point inside a stop gets `stop` = index of that stop. The stop's position is
 * stopCentre() of its points.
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
      for (let k = i; k <= j; k++) points[k].stop = stops.length;
      stops.push({ t0: points[i].t, t1, arr: points[i].t, ...stopCentre(points.slice(i, j + 1), t1) });
    }
    i = j + 1;
  }
  return stops;
}

/**
 * Movement intervals [start, end] for the timeline and the travelled distance.
 * Every segment outside a stop is movement, even a short one (walking with frequent
 * updates moves only a few metres between points); GPS noise inside a stop is not counted.
 * Sets `move` = false on the segments inside a stop (in place, like findStops() sets `stop`).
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
 * Filtered points of one entity from history rows, times clamped to `from` (ms).
 * This is the costly part of buildTrack(); live mode keeps the result while no rows come.
 */
export function trackPoints(rows, from, cfg) {
  const raw = cleanPoints(rowsToPoints(rows, cfg.max_accuracy, from));
  return thinSlow(removeFastDetours(removeInaccurateBetween(removeSpikes(removeImpossibleJumps(raw)))));
}

/**
 * Segments, stops and movement of points from trackPoints() in a range ending at `to` (ms).
 * May run again on the same points with a later `to` (a stop at the end grows with time).
 * Returns { pts, path, segs, stops, moves, meters }. `path` is what gets drawn: `pts` with
 * every point inside a stop moved to the stop's position (index for index), because what
 * a phone reports while standing in a building is noise, often a zigzag of Wi-Fi positions.
 */
export function analyseTrack(pts, to, cfg) {
  pts.forEach((p) => { p.stop = undefined; }); // stop indices of a previous run
  const segs = buildSegments(pts);
  const stops = findStops(pts, segs, to, cfg.stop_radius, cfg.stop_minutes);
  const { moves, meters } = findMoves(pts, segs);
  const path = pts.map((p) => (p.stop === undefined ? p
    : { t: p.t, lat: stops[p.stop].lat, lon: stops[p.stop].lon, acc: p.acc }));
  return { pts, path, segs, stops, moves, meters };
}

/** Builds a track from history rows of one entity within range [from, to] (ms). */
export function buildTrack(rows, [from, to], cfg) {
  return analyseTrack(trackPoints(rows, from, cfg), to, cfg);
}

/**
 * Speed on segment `seg` that ends at point `b`, m/s; 0 inside a stop. After a long silence
 * the departure is estimated (see buildSegments), so is this speed.
 */
export function segmentSpeed(seg, b) {
  const dt = (b.t - seg.dep) / 1000;
  return seg.move && dt > 0 ? seg.dist / dt : 0;
}

/**
 * Current speed at the end of a track in live mode, m/s; 0 when standing or when the newest
 * point is older than `maxAgeMs` at time `t`. Only measured movement counts: a segment longer
 * than GPS jitter, not one after a long silence. The newest point is never thinned, so a short
 * last segment is covered by the one before it when that ended less than THIN.maxMs earlier
 * (walking); otherwise it is jitter of a standing entity.
 */
export function liveSpeed({ pts, segs }, t, maxAgeMs) {
  const n = pts.length;
  if (n < 2 || t - pts[n - 1].t > maxAgeMs) return 0;
  const measured = (k) => segs[k].move && segs[k].dep === pts[k].t
    && segs[k].dist >= jitterBetween(pts[k], pts[k + 1]);
  let k = n - 2;
  if (!measured(k)) {
    k = n - 3;
    if (k < 0 || pts[n - 1].t - pts[n - 2].t >= THIN.maxMs || !measured(k)) return 0;
  }
  return segmentSpeed(segs[k], pts[k + 1]);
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
  } catch {
    return; // the arrival stays at the start of the range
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
