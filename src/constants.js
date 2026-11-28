// Shared constants. Tuning values that users may want to change are card options
// (see DEFAULT_CONFIG); the rest are internal heuristics.

// Injected by build.mjs from package.json.
export const CARD_VERSION = __CARD_VERSION__;
export const CARD_TYPE = 'route-player-card';
export const EDITOR_TYPE = 'route-player-card-editor';
export const REPO_URL = 'https://github.com/Josefson92/route-player-card';

/** Colors assigned to entities that have no `color` set. */
export const DEFAULT_COLORS = ['#2f7de1', '#e0457b', '#f08c00', '#12a594', '#8e5cd9', '#6b8e23'];

/** Playback speeds in simulated seconds per real second. */
export const SPEEDS = [1, 5, 10, 20, 30, 60, 120, 300, 900, 1800, 3600, 7200];
export const DEFAULT_SPEED = 300;
export const SPEED_STORAGE_KEY = 'route-player-card-speed';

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
  hours: 24,            // default time range when the card opens
  start_at_end: false,  // after loading, put the playhead at the end (latest positions)
  max_accuracy: 150,    // m – points with worse gps_accuracy are dropped
  stop_minutes: 10,     // a stop lasts at least this long …
  stop_radius: 120,     // … within this radius, m
  tile_url: DEFAULT_TILE_URL,
  tile_attribution: DEFAULT_TILE_ATTRIBUTION,
  tile_max_zoom: 19,
  dark_tiles: true,     // invert map tiles when HA uses a dark theme
};

/**
 * Allowed range of the numeric options, [min, max]. Values from YAML outside it are
 * clamped and non-numbers fall back to the default (e.g. stop_minutes: 0 would turn
 * every GPS point into a stop and freeze the browser).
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
/** Shorter moves are GPS noise, m. */
export const MOVE_MIN_DIST = 50;
/** Faster jumps are GPS errors, m/s (~250 km/h). */
export const MAX_SPEED = 70;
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
/** Zoom the map goes to when an entity is selected (unless already closer). */
export const SELECT_ZOOM = 16;
