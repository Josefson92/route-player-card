// Placement of markers and their labels so that they stay readable:
// markers on top of each other are spread around a circle (with a leader line to the
// real position) and labels that would overlap move to another side.

import { CLUSTER_PX, TOOLTIP_OFFSETS } from './constants.js';

const MARKER_HALF = 16;   // half of the marker box, px
const LABEL_HEIGHT = 18;  // px
const CHAR_WIDTH = 6.5;   // rough label width per character, px
const DIRECTIONS = ['bottom', 'top', 'right', 'left'];

/** Groups indices of points closer than CLUSTER_PX (union-find). */
function clusterPoints(points) {
  const parent = points.map((_, i) => i);
  const root = (i) => (parent[i] === i ? i : (parent[i] = root(parent[i])));
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      if (points[i].distanceTo(points[j]) < CLUSTER_PX) parent[root(i)] = root(j);
    }
  }
  const groups = {};
  points.forEach((_, i) => (groups[root(i)] = groups[root(i)] || []).push(i));
  return Object.values(groups);
}

/**
 * Spreads every group of 2+ markers around a circle. Returns display points and, for
 * spread markers, a fixed label direction pointing away from the circle centre.
 */
function spreadClusters(L, points) {
  const display = points.slice();
  const fixedDir = [];
  for (const group of clusterPoints(points)) {
    const n = group.length;
    if (n < 2) continue;
    const centre = group.reduce((acc, i) => acc.add(points[i]), L.point(0, 0)).divideBy(n);
    const radius = Math.max(24, 36 / (2 * Math.sin(Math.PI / n)));
    group.forEach((i, k) => {
      const angle = -Math.PI / 2 + (2 * Math.PI * k) / n;
      const cx = Math.cos(angle), sy = Math.sin(angle);
      display[i] = L.point(centre.x + radius * cx, centre.y + radius * sy);
      fixedDir[i] = Math.abs(cx) > 0.7 ? (cx > 0 ? 'right' : 'left') : (sy > 0 ? 'bottom' : 'top');
    });
  }
  return { display, fixedDir };
}

function labelRect(p, dir, width) {
  const h = LABEL_HEIGHT, m = MARKER_HALF;
  switch (dir) {
    case 'bottom': return [p.x - width / 2, p.y + m, p.x + width / 2, p.y + m + h];
    case 'top': return [p.x - width / 2, p.y - m - h, p.x + width / 2, p.y - m];
    case 'right': return [p.x + m, p.y - h / 2, p.x + m + width, p.y + h / 2];
    default: return [p.x - m - width, p.y - h / 2, p.x - m, p.y + h / 2];
  }
}

const overlaps = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

/**
 * Lays out the given items { e, ll } on the map: `e` is the entity view with `marker`
 * (Leaflet marker with a permanent tooltip), `leader` (polyline), `tag` (label text) and
 * `dir` (current label direction); `ll` is the real position [lat, lon].
 */
export function layoutMarkers(L, map, items) {
  const real = items.map((it) => map.latLngToContainerPoint(it.ll));
  const { display, fixedDir } = spreadClusters(L, real);

  items.forEach((it, i) => {
    const moved = display[i] !== real[i];
    const shown = moved ? map.containerPointToLatLng(display[i]) : it.ll;
    it.e.marker.setLatLng(shown);
    it.e.leader.setLatLngs(moved ? [it.ll, shown] : []);
  });

  // Labels are placed greedily; spread markers (fixed direction) go first.
  const markerBoxes = display.map((p) => [p.x - MARKER_HALF, p.y - MARKER_HALF, p.x + MARKER_HALF, p.y + MARKER_HALF]);
  const placed = [];
  const order = items.map((_, i) => i).sort((a, b) => (fixedDir[b] ? 1 : 0) - (fixedDir[a] ? 1 : 0));
  for (const i of order) {
    const e = items[i].e, p = display[i];
    const width = (e.tag || '').length * CHAR_WIDTH + 14;
    const isFree = (dir) => {
      const r = labelRect(p, dir, width);
      return !markerBoxes.some((b, k) => k !== i && overlaps(r, b)) && !placed.some((b) => overlaps(r, b));
    };
    // Keep the current direction while it is free, so labels do not jump during playback.
    const dir = fixedDir[i] || [e.dir, ...DIRECTIONS].find(isFree) || 'bottom';
    placed.push(labelRect(p, dir, width));
    if (dir !== e.dir) {
      e.dir = dir;
      const tooltip = e.marker.getTooltip();
      tooltip.options.direction = dir;
      tooltip.options.offset = L.point(TOOLTIP_OFFSETS[dir]);
      tooltip.update();
    }
  }
}
