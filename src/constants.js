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

/** Markers closer than this are spread around a circle, px. */
export const CLUSTER_PX = 30;
/** Tooltip offsets for each direction, px. */
export const TOOLTIP_OFFSETS = { bottom: [0, 14], top: [0, -14], right: [14, 0], left: [-14, 0] };
