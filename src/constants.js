// Shared constants. Tuning values that users may want to change are card options
// (see DEFAULT_CONFIG); the rest are internal heuristics.

// Injected by build.mjs from package.json.
export const CARD_VERSION = __CARD_VERSION__;
// `npm run build:dev` registers the card under a different name, so a test build can run
// next to the version installed from HACS.
const DEV_SUFFIX = __CARD_DEV__ ? '-dev' : '';
export const CARD_TYPE = `route-player-card${DEV_SUFFIX}`;
export const EDITOR_TYPE = `route-player-card-editor${DEV_SUFFIX}`;
export const REPO_URL = 'https://github.com/Josefson92/route-player-card';

/** Colors assigned to entities that have no `color` set. */
export const DEFAULT_COLORS = ['#2f7de1', '#e0457b', '#f08c00', '#12a594', '#8e5cd9', '#6b8e23'];

/** Playback speeds in simulated seconds per real second. */
export const SPEEDS = [1, 5, 10, 20, 30, 60, 120, 300, 900, 1800, 3600, 7200];
export const DEFAULT_SPEED = 300;
export const SPEED_STORAGE_KEY = 'route-player-card-speed';
/** Zone switches remembered per browser: { zones: bool, passive: bool }. */
export const ZONES_STORAGE_KEY = 'route-player-card-zones';

/**
 * Map height outside a panel view. The card itself grows with its toolbars,
 * so the map keeps this height even when the toolbars wrap in a narrow column.
 */
export const DEFAULT_MAP_HEIGHT = '360px';
/** Card height in a panel view: the whole viewport below the HA header. */
export const PANEL_HEIGHT = 'calc(100vh - var(--header-height, 56px))';
/** Space left for the dashboard edit toolbar (the Edit button) in a panel view, px. */
export const EDIT_MODE_SPACE = 90;

export const DEFAULT_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const DEFAULT_TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

export const DEFAULT_CONFIG = {
  range: 'hours',       // range when the card opens: 'hours' (the last `hours`), 'today' or 'yesterday'
  hours: 24,            // hours back from now for range: hours
  start_at_end: false,  // after loading, put the playhead at the end (latest positions)
  live: false,          // open in live mode (current positions in real time)
  max_accuracy: 150,    // m – points with worse gps_accuracy are dropped
  stop_minutes: 10,     // a stop lasts at least this long …
  stop_radius: 120,     // … within this radius, m
  tile_url: DEFAULT_TILE_URL,
  tile_attribution: DEFAULT_TILE_ATTRIBUTION,
  tile_max_zoom: 19,
  tile_referrer: false, // send the HA origin as Referer to any tile server, not only OSM
  dark_tiles: true,     // invert map tiles when HA uses a dark theme
};

/** Allowed values of the `range` option. */
export const RANGES = ['hours', 'today', 'yesterday'];

/**
 * Allowed range of the numeric options, [min, max]. Values from YAML outside it are
 * clamped and non-numbers fall back to the default (e.g. stop_minutes: 0 would turn
 * every GPS point into a stop and freeze the browser).
 * The visual editor offers narrower, everyday ranges (see editor.js); YAML may go up to these.
 */
export const NUMBER_LIMITS = {
  hours: [1, 8760],
  max_accuracy: [10, 100000],
  stop_minutes: [1, 1440],
  stop_radius: [10, 10000],
  tile_max_zoom: [1, 25],
};

/** Assumed speed when a tracker stayed silent during a trip, m/s (~40 km/h). */
export const GAP_SPEED = 11;
/**
 * GPS spikes, typically a phone mixing GPS and Wi-Fi positions (see spikeLength):
 * - return: up to `maxReturn` points jump at least `minDist` m away and within `maxMs`
 *   the track returns closer than `returnRatio` × that jump to where it was;
 *   after more than `maxMs` of silence (a phone standing still reports rarely) the time
 *   counts from the first spike point (one Wi-Fi position far off, then straight back);
 * - teleport: like return, but up to `maxPoints` points, when both the jump away and
 *   the jump back are faster than `jumpSpeed` m/s (indoors a phone may flip between
 *   its real place and a Wi-Fi position ~200 m off every few seconds);
 * - detour: a single point with worse accuracy than both neighbours that makes the path
 *   `detour` × longer;
 * - noise: a single point `noiseRatio` × less accurate than both neighbours that lies
 *   within its own accuracy of the line between them (zigzags when walking);
 * - impossible jump: of two consecutive points more than `minDist` m apart that would
 *   need more than MAX_SPEED, the one `noiseRatio` × less accurate (removeImpossibleJumps);
 * - inaccurate between: a point with a `denseRatio` × more accurate point within
 *   `denseMs` before and after it (Wi-Fi positions between GPS fixes, removeInaccurateBetween);
 * - fast detour: a single point reached at least `paceRatio` × faster than the movement
 *   just before and after it (and at least `paceMinSpeed` m/s) that makes the path `detour` ×
 *   longer, e.g. a phone repeating a position from a minute ago (removeFastDetours).
 * Points of fast travel are hundreds of metres apart and never return like that.
 */
export const SPIKE = {
  maxReturn: 2, maxPoints: 6, maxMs: 120e3, minDist: 40, returnRatio: 0.25,
  jumpSpeed: 8, detour: 1.6, noiseRatio: 1.5, denseMs: 90e3, denseRatio: 2,
  paceRatio: 3, paceMinSpeed: 3,
  passes: 5, // removeSpikes() repeats while it finds any; each pass resolves more of a flipping phone
};
/**
 * Thinning of slow movement: a point closer to the last kept one than `factor` × the worse
 * of their accuracies cannot be told from GPS jitter and is skipped (standing or dawdling
 * draws a tangle otherwise). At least one point per `maxMs` stays, so stops and times hold.
 * Of two such points delivered within `batchMs`, the more accurate one stays.
 * Points without a reported accuracy (many GPS trackers) count as `unknownAcc` m.
 */
export const THIN = { factor: 2, maxMs: 60e3, batchMs: 2e3, unknownAcc: 10 };
/**
 * Position of a stop: weighted median of its points (findStops). A point weighs
 * 1/accuracy² × the time it stands for (until the next point), clamped to
 * [minMs, maxMs] – walking points 20 s apart do not outweigh minutes spent in one place,
 * and one point before a silent night does not outweigh the rest.
 * Accuracy better than `minAcc` m counts as `minAcc`: a precise outdoor fix on the way in
 * (often the last one before the phone goes quiet indoors) must not outweigh the
 * minutes of indoor positions at ±10–20 m that mark where the stop really is.
 */
export const STOP_CENTRE = { minMs: 1e3, maxMs: 300e3, minAcc: 15 };
/** Faster jumps are GPS errors, m/s (~250 km/h). */
export const MAX_SPEED = 70;
/** Such a jump is dropped right away (cleanPoints) only when it is longer than this, m. */
export const MAX_SPEED_MIN_JUMP = 1000;
/** A silent gap longer than this is treated as "stood still, then drove", s. */
export const GAP_MIN_SECONDS = 600;
/** Movement intervals closer than this are merged on the timeline, ms. */
export const MOVE_MERGE_MS = 120e3;
/** How far before the range start to look for the arrival at the first stop, s. */
export const ARRIVAL_LOOKBACK = 3 * 86400;

/** Markers closer than this are merged into one group bubble, px. */
export const CLUSTER_PX = 36;
/**
 * Entities travelling together (a phone lagging behind the car) stay in one group up to
 * maxPx apart: each must be within `meters` of where the other was or will be within
 * ±lagS seconds (checked every stepS seconds).
 */
export const TOGETHER = { lagS: 120, stepS: 5, meters: 100, maxPx: 200 };
/** Gap between the markers of a spread group, px. */
export const SPREAD_GAP = 24;
/** Smallest distance of a spread marker's dot from the group centre, px. */
export const SPREAD_RADIUS = 60;
/** Group bubble geometry, px (must match .rp-group in styles.js). */
export const GROUP = { avatar: 32, gap: 6, padding: 6, arrow: 7 };
/**
 * Single marker geometry as on the HA map, px (must match .rp-pin in styles.js):
 * a rounded box with the avatar, an arrow below it and a dot at the exact position.
 */
export const PIN = { box: 36, arrow: 6, dot: 8 };
/** Distance from the position (dot centre) to the bottom and top edge of the box, px. */
export const PIN_BOX_BOTTOM = PIN.dot / 2 + PIN.arrow;
export const PIN_BOX_TOP = PIN_BOX_BOTTOM + PIN.box;
/** Tooltip offsets for each direction relative to the dot, px: below the dot, above or beside the box. */
export const TOOLTIP_OFFSETS = {
  bottom: [0, PIN.dot / 2],
  top: [0, -PIN_BOX_TOP],
  right: [PIN.box / 2, -(PIN_BOX_BOTTOM + PIN.box / 2)],
  left: [-PIN.box / 2, -(PIN_BOX_BOTTOM + PIN.box / 2)],
};
/**
 * Live mode: history of the last `historyH` hours is loaded once (for "stopped X"), then
 * new positions come from the entity states HA pushes to the card. The window is loaded
 * again once it is older than `maxWindowH` (keeps the tracks rebuilt on every update short).
 * A failed load is retried after `retryMs`. Labels refresh every `tickMs`. While the last
 * segment was movement (longer than GPS jitter) and is younger than `movingMs`, the label
 * shows its speed.
 */
export const LIVE = { historyH: 3, maxWindowH: 6, tickMs: 60e3, movingMs: 180e3, retryMs: 30e3 };
/** Zoom the map goes to when an entity is selected (unless already closer). */
export const SELECT_ZOOM = 16;
