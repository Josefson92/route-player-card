// Small helpers without any dependency on the card or Leaflet.

/** Great-circle distance between two {lat, lon} points, m. */
export function distance(a, b) {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
  const x = Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(x))); // rounding can push x above 1
}

/**
 * Copy of `cfg` with each option from `limits` ({name: [min, max]}) clamped to its range;
 * values that are not finite numbers are replaced by the one from `defaults`.
 */
export function clampNumbers(cfg, limits, defaults) {
  const out = { ...cfg };
  for (const [name, [min, max]] of Object.entries(limits)) {
    const raw = out[name];
    const value = raw === null || raw === '' || typeof raw === 'boolean' ? NaN : Number(raw);
    out[name] = Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : defaults[name];
  }
  return out;
}

const pad = (n) => String(n).padStart(2, '0');

/** Local time as a value for <input type="datetime-local">. */
export function toInputValue(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Escapes text for use inside HTML. */
export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => HTML_ESCAPES[c]);
}

const TEXT_NODE = 3, ELEMENT_NODE = 1;
/** Elements whose text is code or hidden content, not something to show as attribution. */
const DROPPED_ELEMENTS = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT', 'IFRAME', 'OBJECT', 'SVG', 'MATH', 'TITLE']);

/** The href if it is an absolute http(s) URL, otherwise null. */
function safeHref(value) {
  try {
    const url = new URL(String(value ?? '').trim());
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

/**
 * Rebuilds parsed DOM nodes as HTML that contains only text and <a href="http(s)://…">
 * links. Other elements keep just their text (links inside them included).
 */
export function attributionFromNodes(nodes) {
  let html = '';
  for (const node of nodes) {
    if (node.nodeType === TEXT_NODE) {
      html += escapeHtml(node.textContent);
    } else if (node.nodeType === ELEMENT_NODE) {
      const name = String(node.nodeName).toUpperCase();
      if (DROPPED_ELEMENTS.has(name)) continue;
      const href = name === 'A' ? safeHref(node.getAttribute('href')) : null;
      // A link's content becomes plain text, so no markup can hide inside it.
      if (href) html += `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(node.textContent)}</a>`;
      else if (name === 'A') html += escapeHtml(node.textContent);
      else html += attributionFromNodes(node.childNodes);
    }
  }
  return html;
}

/**
 * Tile attribution from the config, made safe for Leaflet, which writes it with innerHTML.
 * A pasted dashboard config could otherwise run script (e.g. <img onerror=…>).
 * DOMParser builds an inert document: nothing in it loads or runs.
 */
export function sanitizeAttribution(value) {
  if (!value) return '';
  const doc = new DOMParser().parseFromString(String(value), 'text/html');
  return attributionFromNodes(doc.body.childNodes);
}

const DAY_MS = 86400e3;

/**
 * Range moved one step back (step -1) or forward (+1) by its own length in whole days
 * (at least one), keeping the wall-clock times across DST changes. A range starting at
 * midnight is treated as whole days, so "today so far" steps back to all of yesterday.
 * The end never goes past `now`; returns null when the whole range would be in the future.
 */
export function shiftRange(from, to, step, now) {
  const midnight = from.getHours() === 0 && from.getMinutes() === 0;
  const length = (to - from) / DAY_MS;
  // 1/24 day of tolerance: a day with a DST change has 23 or 25 hours.
  const days = Math.max(1, midnight ? Math.ceil(length - 1 / 24) : Math.round(length));
  const start = new Date(from);
  start.setDate(start.getDate() + step * days);
  if (start >= now) return null;
  let end = new Date(midnight ? start : to);
  end.setDate(end.getDate() + (midnight ? days : step * days));
  if (end > now) end = new Date(now);
  return [start, end];
}

/**
 * Range [from, to] for a shortcut: 'today' (midnight up to now), 'yesterday' (whole day)
 * or a number of hours back from now.
 */
export function quickRange(q, now) {
  if (q === 'today') {
    const from = new Date(now);
    from.setHours(0, 0, 0, 0);
    return [from, new Date(now)];
  }
  if (q === 'yesterday') {
    const to = new Date(now);
    to.setHours(0, 0, 0, 0);
    const from = new Date(to);
    from.setDate(from.getDate() - 1); // correct across DST changes
    return [from, to];
  }
  return [new Date(now - Number(q) * 3600e3), new Date(now)];
}

const OSM_TILE_HOST = 'tile.openstreetmap.org';

/**
 * Referrer policy for tile requests. HA pages use no-referrer, but the OSM tile servers
 * block requests without a Referer (403), so only they get the origin of the HA page;
 * any other tile server gets nothing, unless `always` (option tile_referrer: providers
 * with an API key restricted to a domain check the Referer too).
 */
export function tileReferrerPolicy(tileUrl, always = false) {
  if (always === true) return 'strict-origin-when-cross-origin';
  let host;
  try {
    // Placeholders like {s} or {z} are not valid in a URL; any letter stands in for them.
    host = new URL(String(tileUrl).replace(/\{[^}]*\}/g, 'a')).hostname;
  } catch {
    return 'no-referrer';
  }
  return host === OSM_TILE_HOST || host.endsWith(`.${OSM_TILE_HOST}`) ? 'strict-origin-when-cross-origin' : 'no-referrer';
}
