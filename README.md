# Route Player Card

[![HACS Default](https://img.shields.io/badge/HACS-Default-41BDF5.svg)](https://hacs.xyz)
[![Release](https://img.shields.io/github/v/release/Josefson92/route-player-card)](https://github.com/Josefson92/route-player-card/releases)

[![Support me on Ko-fi](https://img.shields.io/badge/Support%20me%20on%20Ko--fi-FF5E5B?style=for-the-badge&logo=ko-fi&logoColor=white)](https://ko-fi.com/josefson92)

A Home Assistant Lovelace card that replays the location history of people and devices
on an OpenStreetMap map. Pick a time range, see on a timeline who was moving when, and play
the trips back at the speed you like – several people at once.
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
- **Several entities at once** – `device_tracker` or `person`, each in its own color with its
  picture or initial; show or hide them from a drop-down.
- **Timeline** showing when each entity was moving; click it to jump.
- **Stops and distance** detected automatically, GPS noise at home is not counted.
- **Live labels** on the markers: current speed while moving, how long it has been standing otherwise,
  and the name of the zone the entity is in.
- **Smart departure estimate** – when a tracker stays silent during a trip (common for cars),
  the marker waits and then drives at a realistic speed instead of crawling for hours.
- **Readable when crowded** – markers at the same place merge into one bubble with all
  their avatars (like the Home Assistant map), and labels move out of each other's way.
  Click the bubble to spread it into a fan of single markers, click the map to collapse it.
- **Follow mode** keeps all markers in view while playing.
- **Free map** – OpenStreetMap by default, any other tile server configurable, no API key.
- **Single file**, no CDN – Leaflet is bundled.
- **English and Czech**, follows the Home Assistant language, time format and unit system (km / mi).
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
| `hours` | `24` | Time range shown when the card opens, hours back from now |
| `start_at_end` | `false` | After loading, put the playhead at the end of the range, so the map shows the current positions; Play then starts from the beginning |
| `stop_minutes` | `10` | Minimum duration of a stop, minutes |
| `stop_radius` | `120` | Radius of a stop, metres |
| `max_accuracy` | `150` | Points with worse `gps_accuracy` (metres) are ignored |
| `height` | `360px` | Map height, any CSS height, e.g. `500px` or `60vh`. Ignored in a panel view, where the card fills the screen |
| `tile_url` | OpenStreetMap | Tile URL template with `{z}`, `{x}`, `{y}` (and optionally `{s}`) |
| `tile_attribution` | © OpenStreetMap contributors | Attribution shown on the map: text and `http(s)` links (`<a href>`), other HTML is removed; **required by most tile providers** |
| `tile_max_zoom` | `19` | Maximum zoom of the tile server |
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
- **▶** plays, the **speed** is remembered in the browser; *skip stops* jumps over the time when
  nobody moves; *follow* keeps the markers in the middle of the map; *routes* (on by default)
  hides the route lines and stops when turned off, so only the markers move.
- Click a **stop** (white circle) on the map to jump to it; hover it for its time and duration.

## How it works

- History is read with the `history/history_during_period` WebSocket command including
  attributes, because location updates are attribute-only changes. Only what the
  [recorder](https://www.home-assistant.io/integrations/recorder/) keeps can be shown
  (10 days by default, `purge_keep_days`).
- Points with poor accuracy and jumps faster than ~250 km/h are dropped as GPS errors.
- A **stop** is a group of points within `stop_radius` lasting at least `stop_minutes`.
  If an entity already stood still at the start of the range, the card looks up to 3 days back
  to find when it really arrived.
- When a tracker was silent for more than 10 minutes during a trip, the card assumes the entity
  stood still and left just in time to arrive at ~40 km/h.
- Speed is computed from distance and time between points (many trackers have no `speed` attribute).

## Map tiles

The default tiles come from the OpenStreetMap Foundation servers, which are free for light use
under their [Tile Usage Policy](https://operations.osmfoundation.org/policies/tiles/). The card
sends only the origin of your Home Assistant as the `Referer`, as the policy requires, and does
not prefetch or cache tiles itself. For heavy use, or if you prefer another style, set `tile_url`
and `tile_attribution` of another provider.

## Development

```sh
npm install
npm run build   # → dist/route-player-card.js (single file, Leaflet bundled)
npm run watch   # rebuild on every change
npm run demo    # → http://localhost:8765/test/demo.html with invented data, no Home Assistant needed
```

Demo options: `?lang=cs`, `?dark=1`, `?panel=1`, `?units=mi`.

| File | Purpose |
|---|---|
| `src/route-player-card.js` | Entry point, registers the card and the editor |
| `src/card.js` | The card: UI, map layers, playback |
| `src/history.js` | Loading history and computing points, stops, trips and distance |
| `src/layout.js` | Grouping markers at the same place and placing their labels |
| `src/localize.js` | Translations and locale-aware formatting – add a language here |
| `src/editor.js` | Visual editor |
| `src/styles.js`, `src/constants.js` | Styles, defaults and tuning values |

## Support

If the card is useful to you and you'd like to say thanks, you can buy me a coffee.
It's entirely optional – the card is and will stay free.

[![Support me on Ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/josefson92)

## License

MIT – see [LICENSE](LICENSE). The bundled [Leaflet](https://leafletjs.com) is BSD-2-Clause, see
[THIRD_PARTY_LICENSES](THIRD_PARTY_LICENSES). Map data © OpenStreetMap contributors.
