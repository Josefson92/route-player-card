# Route Player Card

[![HACS Default](https://img.shields.io/badge/HACS-Default-41BDF5.svg)](https://hacs.xyz)
[![Release](https://img.shields.io/github/v/release/Josefson92/route-player-card)](https://github.com/Josefson92/route-player-card/releases)

[![Support me on Ko-fi](https://img.shields.io/badge/Support%20me%20on%20Ko--fi-FF5E5B?style=for-the-badge&logo=ko-fi&logoColor=white)](https://ko-fi.com/josefson92)

A Home Assistant Lovelace card that replays the location history of people and devices
on an OpenStreetMap map. Pick a time range, see on a timeline who was moving when, and play
the trips back at the speed you like – several people at once. A live mode shows where
everybody is right now.
Think of it as a GPS track player or a Google-Timeline-like playback for your phones,
vehicles and other trackers, built on the history Home Assistant already records.

![Route Player Card – playing back a day of trips](https://raw.githubusercontent.com/Josefson92/route-player-card/main/images/demo.gif)

![Route Player Card – light theme](https://raw.githubusercontent.com/Josefson92/route-player-card/main/images/light.png)

<details>
<summary>Dark theme</summary>

![Route Player Card – dark theme](https://raw.githubusercontent.com/Josefson92/route-player-card/main/images/dark.png)

</details>

*Screenshots use invented people and routes from the bundled demo page.*

## Features

- **Playback** of any time range kept by the recorder, from real time up to 2 hours per second,
  with optional skipping of the time when nobody moves.
- **Live mode** – only the map with the current positions, updated as Home Assistant receives them.
- **Several entities at once** – `device_tracker` or `person`, each in its own color with its
  picture or initial; show or hide them from a drop-down.
- **Timeline** showing when each entity was moving; click it to jump.
- **Stops and distance** detected automatically, GPS noise at home is not counted.
- **Cleaner tracks** – GPS spikes and the zigzags of phones mixing GPS and Wi-Fi positions are
  filtered out (see [How it works](#how-it-works)).
- **Live labels** on the markers: current speed while moving, how long it has been standing otherwise,
  and the name of the zone the entity is in.
- **Smart departure estimate** – when a tracker stays silent during a trip (common for cars),
  the marker waits and then drives at a realistic speed instead of crawling for hours.
- **Readable when crowded** – markers at the same place merge into one bubble with all
  their avatars (like the Home Assistant map), and labels move out of each other's way.
  Click the bubble to spread it into a fan of single markers, click the map to collapse it.
- **Zones** from Home Assistant drawn on the map, passive zones can be hidden.
- **Follow mode** keeps all markers in view while playing.
- **Free map** – OpenStreetMap by default, any other tile server configurable, no API key.
- **Single file**, no CDN – Leaflet is bundled.
- **English, Czech and Dutch**, follows the Home Assistant language, time format and unit system (km / mi).
- Visual editor for the common options.

## Installation

### Marketplace or HACS (recommended)

1. Open **Settings → Marketplace** (or **HACS**) and search for **Route Player Card**.
2. Install it and reload the browser.

The resource is registered automatically.

### Manual

1. Download `route-player-card.js` from the [latest release](https://github.com/Josefson92/route-player-card/releases).
2. Copy it to `/config/www/route-player-card/`.
3. **Settings → Dashboards → ⋮ → Resources → Add resource**:
   URL `/local/route-player-card/route-player-card.js`, type **JavaScript module**.
   After an update change the URL to `…/route-player-card.js?v=<version>`, otherwise browsers
   and the companion app keep the old version in cache.

## Usage

The card works best in a **panel** view, where it fills the whole screen:

```yaml
views:
  - title: Routes
    path: routes
    type: panel
    cards:
      - type: custom:route-player-card
        entities:
          - person.alice
          - entity: device_tracker.family_car
            name: Car
            color: '#f08c00'
```

In other views the map is 360 px high by default (see `height`) and the card grows
with its toolbars, so the map keeps its size even in a narrow column.

### Options

| Option | Default | Description |
|---|---|---|
| `entities` | *required* | List of `device_tracker` / `person` entities, or objects (see below) |
| `range` | `hours` | Time range shown when the card opens: `today` (since midnight), `yesterday` or `hours` (the last `hours`) |
| `hours` | `24` | Hours back from now for `range: hours` |
| `start_at_end` | `false` | After loading, put the playhead at the end of the range, so the map shows the current positions; Play then starts from the beginning |
| `live` | `false` | Open the card in live mode (current positions in real time); the **History** button switches to playback |
| `stop_minutes` | `10` | Minimum duration of a stop, minutes |
| `stop_radius` | `120` | Radius of a stop, metres |
| `max_accuracy` | `150` | Points with worse `gps_accuracy` (metres) are ignored |
| `height` | `360px` | Map height, any CSS height, e.g. `500px` or `60vh`. Ignored in a panel view, where the card fills the screen |
| `tile_url` | OpenStreetMap | Tile URL template with `{z}`, `{x}`, `{y}` (and optionally `{s}`) |
| `tile_attribution` | © OpenStreetMap contributors | Attribution shown on the map: text and `http(s)` links (`<a href>`), other HTML is removed; **required by most tile providers** |
| `tile_max_zoom` | `19` | Maximum zoom of the tile server |
| `tile_referrer` | `false` | Send the origin of your Home Assistant as the `Referer` to any tile server, not only to OpenStreetMap. Turn on only for a provider whose API key is restricted to your domain |
| `dark_tiles` | `true` | Invert the map colors when Home Assistant uses a dark theme |

Entity objects:

| Key | Description |
|---|---|
| `entity` | Entity ID (required) |
| `name` | Name shown in the card (default: friendly name) |
| `color` | Route and marker color (default: from a built-in palette) |
| `picture` | Image URL for the marker (default: `entity_picture` of the entity) |

### Controls

- **Avatar button** (top left) – list of entities with live status, distance and stops;
  click a row to show or hide it.
- **From – to** with shortcuts *Today*, *Yesterday*, *24 h*, *7 days*; **Load** fetches the history.
  The **‹ ›** arrows move the range one day back or forward (a longer range by its own length
  in whole days) and load it.
- **Switch to live** shows the current positions, **History** returns to the playback.
- **▶** plays, the **speed** is remembered in the browser.
- **Options ▾** next to the speed:
  - *skip stops* jumps over the time when nobody moves;
  - *follow* keeps the markers in the middle of the map (off by default);
  - *routes* (on by default) hides the route lines and stops when turned off, so only the markers move;
  - *zones* and *passive zones* show or hide the zone circles; the passive switch appears only
    when you have passive zones. Both are remembered in the browser.
- Click a **stop** (white circle) on the map to jump to it; hover it for its time and duration.

### Live mode

Live mode hides the date range, the timeline and the player and keeps the map, the markers
and the avatar list. Markers move whenever Home Assistant receives a new position. Labels show
the zone name, the speed of the last movement, or how long the entity has been standing.
To know since when, the card loads the last 3 hours of history from Home Assistant when live mode
starts (and again every few hours); everything else comes from the entity updates the dashboard
already receives. *Follow* and the zone switches are in the **Options ▾** menu.

## How it works

- History is read with the `history/history_during_period` WebSocket command including
  attributes, because location updates are attribute-only changes. Only what the
  [recorder](https://www.home-assistant.io/integrations/recorder/) keeps can be shown
  (10 days by default, `purge_keep_days`).
- Before drawing, the track is cleaned of points that are most likely GPS or Wi-Fi errors:
  - points with `gps_accuracy` worse than `max_accuracy`;
  - jumps of more than 1 km faster than ~250 km/h, and of two closer points that would need such
    a speed, the clearly less accurate one;
  - **spikes**, where the track jumps at least 40 m away and returns within 2 minutes: up to
    two points, or up to six when both jumps are faster than ~30 km/h (indoors a phone may flip
    between its real place and a Wi-Fi position every few seconds);
  - a single less accurate point that makes the path much longer, or zigzags off a straight walk;
  - a point that has a twice more accurate point within 90 seconds before and after it (typically
    Wi-Fi positions between GPS fixes), also while driving;
  - while standing or walking slowly, points closer to the previous one than twice their accuracy,
    keeping at least one point per minute.

  These rules can occasionally drop a real point; the route then goes straight between its neighbours.
  Points that were never recorded cannot be filled in.
- Everything outside a stop counts as movement, so a walk with frequent updates shows up as
  one trip on the timeline and in the distance.
- A **stop** is a group of points within `stop_radius` lasting at least `stop_minutes`.
  If an entity already stood still at the start of the range, the card looks up to 3 days back
  to find when it really arrived.
- When a tracker was silent for more than 10 minutes during a trip, the card assumes the entity
  stood still and left just in time to arrive at ~40 km/h.
- Speed is computed from distance and time between points (many trackers have no `speed` attribute).

## Privacy and map tiles

- The card runs only in your browser and talks only to your Home Assistant, over the connection
  the dashboard already uses. Locations, history and your access token are not sent anywhere else.
  There is no analytics and no update check.
- **Map tiles** are the only requests to an outside server. As with any online map, including
  the built-in Home Assistant map (CARTO tiles), the tile server sees the public IP address of your
  browser and which map tiles it downloads, so roughly which area you look at. The map opens around
  the home location of Home Assistant and then shows the loaded routes. On its own the card zooms
  in no closer than level 16; closer tiles are loaded only when you zoom in yourself. *Follow* is
  off by default.
- The default tiles come from the OpenStreetMap Foundation servers, which are free for light use
  under their [Tile Usage Policy](https://operations.osmfoundation.org/policies/tiles/). The policy
  requires a `Referer`, so these servers get the origin of your Home Assistant, e.g.
  `https://my-home.example.com` (no path). Other tile servers get no `Referer`, unless you set
  `tile_referrer: true`. The card does not prefetch or cache tiles itself.
- Marker pictures are loaded from wherever `entity_picture` (or `picture`) points, usually your
  Home Assistant, without a `Referer`.
- Playback speed and the zone switches are remembered in the browser's local storage.
- To keep even the map area to yourself, run your own raster tile server (for example
  [TileServer GL](https://github.com/maptiler/tileserver-gl)) and set `tile_url` and
  `tile_attribution` to it. For heavy use, or if you prefer another style, any other tile
  provider works the same way.

## Development

```sh
npm install
npm run build   # → dist/route-player-card.js (single file, Leaflet bundled)
npm run build:dev  # → dist-dev/, registered as custom:route-player-card-dev to test next to the installed card
npm run watch   # rebuild on every change
npm run demo    # → http://localhost:8765/test/demo.html with invented data, no Home Assistant needed
```

Demo options: `?lang=cs`, `?dark=1`, `?panel=1`, `?units=mi`, `?live`.

| File | Purpose |
|---|---|
| `src/route-player-card.js` | Entry point, registers the card and the editor |
| `src/card.js` | The card: UI, map layers, playback, live mode |
| `src/history.js` | Loading history, filtering points, computing stops, trips and distance |
| `src/layout.js` | Grouping markers at the same place and placing their labels |
| `src/localize.js` | Translations and locale-aware formatting – add a language here |
| `src/editor.js` | Visual editor |
| `src/utils.js` | Small helpers: distances, date ranges, escaping, tile settings |
| `src/styles.js`, `src/constants.js` | Styles, defaults and tuning values |

## Support

If the card is useful to you and you'd like to say thanks, you can buy me a coffee.
It's entirely optional – the card is and will stay free.

[![Support me on Ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/josefson92)

## License

MIT – see [LICENSE](LICENSE). The bundled [Leaflet](https://leafletjs.com) is BSD-2-Clause, see
[THIRD_PARTY_LICENSES](THIRD_PARTY_LICENSES). Map data © OpenStreetMap contributors.
