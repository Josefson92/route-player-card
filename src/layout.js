// Placement of markers and their labels so that they stay readable.
//
// Markers always sit at their real position. Markers on top of each other are replaced
// by one group bubble (like the Home Assistant map): the avatars side by side and an
// arrow pointing at the place. Entities travelling together (a phone lagging behind the
// car) stay in one group even when they drift apart a little. A clicked group spreads
// into single markers side by side, each with a short line to its real position.
// Labels of single markers that would overlap another marker or label move to another side.

import { CLUSTER_PX, GROUP, PIN, PIN_BOX_TOP, SPREAD_GAP, SPREAD_RADIUS, TOGETHER, TOOLTIP_OFFSETS } from './constants.js';

const LABEL_GAP = 6;      // Leaflet's tooltip margin on the side of the anchor, px
const LINE_HEIGHT = 13;   // one label line, px
const LABEL_PADDING = 5;  // vertical padding of a label, px
const CHAR_WIDTH = 6.5;   // rough label width per character, px
const DIRECTIONS = ['bottom', 'top', 'right', 'left'];

/** Size of a group bubble for n members, px (its arrow tip is the anchor). */
export function groupSize(n) {
  const width = n * GROUP.avatar + (n - 1) * GROUP.gap + 2 * GROUP.padding;
  const height = GROUP.avatar + 2 * GROUP.padding + GROUP.arrow;
  return [width, height];
}

/**
 * Groups indices of points closer than CLUSTER_PX, or up to TOGETHER.maxPx when
 * `together(i, j)` says they travel together (union-find).
 */
function clusterPoints(points, together) {
  const parent = points.map((_, i) => i);
  const root = (i) => (parent[i] === i ? i : (parent[i] = root(parent[i])));
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      const d = points[i].distanceTo(points[j]);
      if (d < CLUSTER_PX || (d < TOGETHER.maxPx && together(i, j))) parent[root(i)] = root(j);
    }
  }
  const groups = {};
  points.forEach((_, i) => (groups[root(i)] = groups[root(i)] || []).push(i));
  return Object.values(groups);
}

/** Screen box of a single marker at position p (box, arrow and dot). */
function markerBox(p) {
  const half = PIN.box / 2;
  return [p.x - half, p.y - PIN_BOX_TOP, p.x + half, p.y + PIN.dot / 2];
}

/** Screen box of a label in direction dir (see TOOLTIP_OFFSETS). */
function labelRect(p, dir, width, height) {
  const [ox, oy] = TOOLTIP_OFFSETS[dir];
  const x = p.x + ox, y = p.y + oy;
  switch (dir) {
    case 'bottom': return [x - width / 2, y + LABEL_GAP, x + width / 2, y + LABEL_GAP + height];
    case 'top': return [x - width / 2, y - LABEL_GAP - height, x + width / 2, y - LABEL_GAP];
    case 'right': return [x + LABEL_GAP, y - height / 2, x + LABEL_GAP + width, y + height / 2];
    default: return [x - LABEL_GAP - width, y - height / 2, x - LABEL_GAP, y + height / 2];
  }
}

/** Average of the screen points of the given indices. */
const centroid = (L, points, idxs) => idxs.reduce((acc, i) => acc.add(points[i]), L.point(0, 0)).divideBy(idxs.length);

const overlaps = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

/** Whether the segment from point a to point b crosses the box r (Liang–Barsky clipping). */
function crosses(r, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  let t0 = 0, t1 = 1;
  for (const [p, q] of [[-dx, a.x - r[0]], [dx, r[2] - a.x], [-dy, a.y - r[1]], [dy, r[3] - a.y]]) {
    if (p === 0) {
      if (q < 0) return false; // parallel to this edge and outside
    } else {
      const t = q / p;
      if (p < 0) t0 = Math.max(t0, t);
      else t1 = Math.min(t1, t);
      if (t0 > t1) return false;
    }
  }
  return true;
}

/**
 * Spreads the members of a clicked group in a fan above its centre. Members are ordered
 * left to right by their real positions, so the lines to them never cross and come in
 * from below (never behind a marker). Neighbouring dots are PIN.box + SPREAD_GAP apart;
 * the radius grows when the fan would need more than a half circle.
 */
function spreadFan(cluster, centre, pos) {
  const n = cluster.length;
  const chord = PIN.box + SPREAD_GAP;
  const radius = Math.max(SPREAD_RADIUS, chord / (2 * Math.sin(Math.PI / (2 * (n - 1)))));
  const step = 2 * Math.asin(chord / (2 * radius));
  const order = cluster.slice().sort((a, b) => pos[a].x - pos[b].x); // stable: ties keep bubble order
  order.forEach((i, k) => {
    const angle = -Math.PI / 2 + (k - (n - 1) / 2) * step;
    pos[i] = centre.add([radius * Math.cos(angle), radius * Math.sin(angle)]);
  });
}

/** Line from the real position to the spread marker (from = null removes it). */
function setLeader(L, e, from, to) {
  if (!from) {
    if (e.leader) e.layer.removeLayer(e.leader);
    return;
  }
  if (!e.leader) e.leader = L.polyline([], { color: e.color, weight: 2, opacity: 0.9, interactive: false });
  e.leader.setLatLngs([from, to]);
  if (!e.layer.hasLayer(e.leader)) e.layer.addLayer(e.leader);
}

/** Shows or hides the single marker of an entity (hidden while it is part of a group). */
function setGrouped(e, grouped) {
  if (e.grouped === grouped) return;
  e.grouped = grouped;
  if (grouped) e.layer.removeLayer(e.marker);
  else e.layer.addLayer(e.marker);
}

/**
 * Lays out the given items { e, idx, ll } on the map: `e` is the entity view with
 * `layer`, `marker` (Leaflet marker with a permanent tooltip), `tag`, `zone` and `dir`
 * (current label direction); `idx` is its index in the card; `ll` its real position.
 *
 * `groups` keeps the group bubbles between frames: `markers` (Map key → marker),
 * `create(ents)` builds a new bubble, `update(marker, ents)` refreshes its label,
 * `together(a, b)` tells whether two items travel together, `spread(key, idxs)` whether
 * the group should be shown spread out. Keys are the entity indices joined by commas.
 * Returns the keys of all groups on the map now, bubbled or spread.
 */
export function layoutMarkers(L, map, items, groups) {
  const real = items.map((it) => map.latLngToContainerPoint(it.ll));
  const pos = real.slice(); // where each single marker is drawn (moved when spread)
  const obstacles = [];   // group bubbles, which labels must not cover
  const singles = [];
  const used = new Set();      // keys of the bubbles drawn now
  const groupKeys = new Set(); // keys of all groups, bubbled or spread
  const clusters = clusterPoints(real, (i, j) => groups.together(items[i], items[j]));

  for (const cluster of clusters) {
    // Fixed order by entity index, so the avatars never swap places.
    cluster.sort((a, b) => items[a].idx - items[b].idx);
    const idxs = cluster.map((i) => items[i].idx);
    const key = idxs.join(',');
    if (cluster.length > 1) groupKeys.add(key);
    const spread = cluster.length > 1 && groups.spread(key, idxs);
    const centre = centroid(L, real, cluster);
    if (spread) spreadFan(cluster, centre, pos);
    if (cluster.length === 1 || spread) {
      singles.push(...cluster);
      continue;
    }
    const ents = cluster.map((i) => items[i].e);
    used.add(key);
    let marker = groups.markers.get(key);
    if (!marker) {
      marker = groups.create(ents);
      groups.markers.set(key, marker);
    }
    const tip = centre; // the arrow points at the middle of the members
    marker.setLatLng(map.containerPointToLatLng(tip));
    groups.update(marker, ents);
    ents.forEach((e) => setGrouped(e, true));
    const [w, h] = groupSize(cluster.length);
    obstacles.push([tip.x - w / 2, tip.y - h, tip.x + w / 2, tip.y]);
  }
  for (const [key, marker] of groups.markers) {
    if (!used.has(key)) {
      marker.remove();
      groups.markers.delete(key);
    }
  }

  items.forEach((it, i) => {
    const moved = !pos[i].equals(real[i]);
    if (moved) it.e.marker.setLatLng(map.containerPointToLatLng(pos[i]));
    setLeader(L, it.e, moved && it.ll, moved && it.e.marker.getLatLng());
  });
  singles.forEach((i) => setGrouped(items[i].e, false));

  // Labels of single markers are placed greedily; they must not hide the lines of a
  // spread group, or it would not be clear where a marker really is.
  const leaders = singles.filter((i) => !pos[i].equals(real[i])).map((i) => [pos[i], real[i]]);
  const placed = [];
  for (const i of singles) {
    const e = items[i].e, p = pos[i];
    const lines = [e.tag || '', e.zone || ''].filter(Boolean);
    const width = Math.max(0, ...lines.map((s) => s.length)) * CHAR_WIDTH + 14;
    const height = Math.max(1, lines.length) * LINE_HEIGHT + LABEL_PADDING;
    const isFree = (dir) => {
      const r = labelRect(p, dir, width, height);
      return !obstacles.some((b) => overlaps(r, b))
        && !singles.some((k) => k !== i && overlaps(r, markerBox(pos[k])))
        && !placed.some((b) => overlaps(r, b))
        && !leaders.some(([a, b]) => crosses(r, a, b));
    };
    // Keep the current direction while it is free, so labels do not jump during playback.
    // With no free side, at least keep the marker's own line visible.
    const clearOfOwnLine = (d) => pos[i].equals(real[i]) || !crosses(labelRect(p, d, width, height), p, real[i]);
    const dir = [e.dir, ...DIRECTIONS].find(isFree) || DIRECTIONS.find(clearOfOwnLine) || 'bottom';
    placed.push(labelRect(p, dir, width, height));
    if (dir !== e.dir) {
      e.dir = dir;
      const tooltip = e.marker.getTooltip();
      tooltip.options.direction = dir;
      tooltip.options.offset = L.point(TOOLTIP_OFFSETS[dir]);
      tooltip.update();
    }
  }
  return groupKeys;
}
