// Card styles. Leaflet's stylesheet is bundled as text (see build.mjs) and injected
// into the card's shadow root, so the card needs no extra files or CDN.

import leafletCss from 'leaflet/dist/leaflet.css';

/** Calendar icon (Material Design "calendar") as a CSS mask. */
const CALENDAR_MASK = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M19 19H5V8h14m-3-7v2H8V1H6v2H5c-1.11 0-2 .89-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2h-1V1'/%3E%3C/svg%3E")`;

const cardCss = `
  :host { display: block; }
  .wrap {
    height: 100%; display: flex; flex-direction: column;
    background: var(--ha-card-background, var(--card-background-color, #fff));
    border-radius: var(--ha-card-border-radius, 12px); overflow: hidden;
    color: var(--primary-text-color);
    font-family: var(--ha-font-family-body, var(--paper-font-body1_-_font-family, Roboto, sans-serif));
  }
  :host([panel]) .wrap { border-radius: 0; }

  /* toolbar: entity picker and time range */
  .toolbar {
    container-type: inline-size;
    display: flex; flex-wrap: wrap; gap: 8px 16px; align-items: center;
    padding: 8px 12px; border-bottom: 1px solid var(--divider-color);
  }
  .ents { position: relative; }
  .entbtn { display: flex; align-items: center; gap: 8px; padding: 3px 10px 3px 4px; border-radius: 20px; }
  .entbtn .arr { font-size: 10px; color: var(--secondary-text-color); }
  .stack { display: flex; }
  .stack .av {
    width: 26px; height: 26px; margin-left: -8px; border-radius: 50%; background-color: var(--c); color: #fff;
    display: flex; align-items: center; justify-content: center; font-weight: 600; font-size: 12px;
    overflow: hidden; flex: none; box-sizing: border-box; border: 2px solid var(--card-background-color, #fff);
  }
  .stack .av:first-child { margin-left: 0; }
  .stack .av img { width: 100%; height: 100%; object-fit: cover; }
  .stack .av.off { opacity: .35; }
  .pop {
    position: absolute; top: calc(100% + 6px); left: 0; z-index: 1100; display: none; flex-direction: column; gap: 6px;
    min-width: 260px; max-width: calc(100vw - 32px); max-height: 60vh; overflow: auto; padding: 8px; border-radius: 12px;
    background: var(--card-background-color, #fff); border: 1px solid var(--divider-color);
    box-shadow: 0 4px 18px rgba(0, 0, 0, .28);
  }
  .pop.open { display: flex; }
  .pop .acts { display: flex; gap: 6px; }
  .pop .acts .b { flex: 1; }
  .chips { display: flex; flex-direction: column; gap: 6px; }
  .chip {
    display: flex; align-items: center; gap: 8px; padding: 4px 10px 4px 4px; border-radius: 20px; cursor: pointer;
    width: 100%; border: 2px solid var(--c); background: transparent; color: inherit; font: inherit; text-align: left;
  }
  .chip.off { opacity: .4; border-style: dashed; }
  .chip .av {
    width: 28px; height: 28px; border-radius: 50%; background-color: var(--c); color: #fff; display: flex;
    align-items: center; justify-content: center; font-weight: 600; font-size: 13px; overflow: hidden; flex: none;
  }
  .chip .av img { width: 100%; height: 100%; object-fit: cover; }
  .chip .av:hover { filter: brightness(1.15); }
  .chip.sel .av { outline: 2px solid var(--c); outline-offset: 2px; }
  .chip .t1 { font-size: 13px; font-weight: 500; white-space: nowrap; }
  .chip .t1 .live { font-weight: 400; color: var(--secondary-text-color); margin-left: 6px; }
  .chip .t2 { font-size: 11px; color: var(--secondary-text-color); white-space: nowrap; }
  /* Dates and quick buttons are two blocks: on a narrow screen the buttons get a row of their own. */
  .range, .dates, .quick { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .range { gap: 6px 12px; }
  button.b.step { padding: 3px 9px; font-size: 18px; line-height: 1; }
  /* Narrow card: the two dates stacked and equally wide, the arrows beside them. */
  @container (max-width: 520px) {
    .dates { display: grid; grid-template-columns: auto 1fr auto; gap: 6px; width: 100%; }
    .dates .step { grid-row: 1 / 3; align-self: stretch; }
    .dates .dash { display: none; }
    .dates input { grid-column: 2; min-width: 0; box-sizing: border-box; width: 100%; }
    .dates #from { grid-row: 1; }
    .dates #to { grid-row: 2; }
    .dates .step[data-step="1"] { grid-column: 3; grid-row: 1 / 3; }
    .range { order: 1; width: 100%; } /* the Live button stays on the first row, next to the entity picker */
    /* The buttons stretch to fill their row; Load stays on it when it fits, otherwise it
       takes the whole row below instead of dangling at its start. */
    .quick { width: 100%; }
    .quick .b { flex: 1 1 auto; white-space: nowrap; }
  }
  /* Live button: names the mode it switches to. In live mode a red badge shows the current
     mode, and only the map, the markers and the options stay. */
  .livebtn { margin-left: auto; font-weight: 500; padding: 5px 14px; border-radius: 16px; border-width: 2px; }
  .livebtn > span { display: flex; align-items: center; gap: 7px; }
  .livebtn svg { width: 18px; height: 18px; margin: -2px 0; fill: currentColor; }
  :host(:not([rp-live])) .livebtn { border-color: #e53935; }
  :host(:not([rp-live])) .livebtn:hover { background: rgba(229, 57, 53, .12); }
  :host([rp-live]) .livebtn { background: var(--primary-color); color: var(--text-primary-color, #fff); border-color: var(--primary-color); }
  :host([rp-live]) .livebtn:hover { filter: brightness(1.1); }
  :host([rp-live]) .livebtn .tolive, :host(:not([rp-live])) .livebtn .tohist, :host(:not([rp-live])) .livebadge { display: none; }
  .livebtn .dot { width: 10px; height: 10px; border-radius: 50%; background-color: #e53935; flex: none; }
  .livebadge {
    margin-left: auto; display: flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 6px;
    background: #e53935; color: #fff; font-size: 12px; font-weight: 700; letter-spacing: .06em;
  }
  .livebadge .dot { width: 8px; height: 8px; border-radius: 50%; background-color: #fff; }
  :host([rp-live]) .livebtn { margin-left: 0; }
  @media (prefers-reduced-motion: no-preference) {
    .livebadge .dot { animation: rp-pulse 2s ease-in-out infinite; }
  }
  @keyframes rp-pulse { 50% { opacity: .3; } }
  :host([rp-live]) .range, :host([rp-live]) #play, :host([rp-live]) .timeline, :host([rp-live]) #speed,
  :host([rp-live]) .histonly { display: none; }
  :host([rp-live]) .opts { margin-left: auto; }
  input[type=datetime-local], select {
    font: inherit; font-size: 13px; padding: 4px 6px; border-radius: 6px; border: 1px solid var(--divider-color);
    background: var(--card-background-color); color: inherit; color-scheme: light dark;
  }
  /* Chrome draws the calendar icon black or white by the OS theme, not the HA theme:
     redraw it in the text colour (inline SVG mask, nothing is downloaded). */
  input[type=datetime-local]::-webkit-calendar-picker-indicator {
    background: none; background-color: currentColor; cursor: pointer; width: 16px; height: 16px; padding: 0;
    -webkit-mask: ${CALENDAR_MASK} center / contain no-repeat; mask: ${CALENDAR_MASK} center / contain no-repeat;
  }
  button.b {
    font: inherit; font-size: 13px; padding: 5px 10px; border-radius: 6px; border: 1px solid var(--divider-color);
    background: transparent; color: inherit; cursor: pointer;
  }
  button.b:hover { background: var(--secondary-background-color); }
  button.primary { background: var(--primary-color); color: var(--text-primary-color, #fff); border-color: var(--primary-color); }

  /* map */
  .mapbox { flex: 1; position: relative; min-height: 200px; }
  :host(:not([rp-fill])) .mapbox { flex: none; height: var(--rp-map-height); }
  #map { position: absolute !important; inset: 0; } /* Leaflet would set relative */
  .msg {
    position: absolute; top: 12px; left: 50%; transform: translateX(-50%); z-index: 1000; padding: 6px 14px;
    border-radius: 16px; background: rgba(0, 0, 0, .72); color: #fff; font-size: 13px; pointer-events: none; display: none;
  }
  /* Single marker as on the HA map; sizes must match PIN in constants.js
     (box 36, arrow 6, dot 8: the dot centre at 46 px is the exact position). */
  .rp-pin { position: relative; width: 36px; height: 50px; }
  .rp-pin .head { position: absolute; left: 0; top: 0; width: 36px; height: 42px; transform-origin: 50% 100%; transition: transform .15s; }
  .rp-pin .box {
    width: 36px; height: 36px; box-sizing: border-box; border: 3px solid var(--c); border-radius: 10px;
    background-color: var(--c); overflow: hidden; box-shadow: 0 1px 5px rgba(0, 0, 0, .45);
    display: flex; align-items: center; justify-content: center; color: #fff; font: 600 13px sans-serif;
  }
  .rp-pin .box img { width: 100%; height: 100%; object-fit: cover; border-radius: 7px; }
  .rp-pin .arrow {
    position: absolute; left: 50%; top: 36px; transform: translateX(-50%);
    border: 6px solid transparent; border-bottom: 0; border-top-color: var(--c);
  }
  .rp-pin .dot {
    position: absolute; left: 14px; top: 42px; width: 8px; height: 8px; border-radius: 50%;
    background-color: var(--c); box-shadow: 0 0 0 2px #fff, 0 1px 3px rgba(0, 0, 0, .5);
  }
  .rp-sel .rp-pin .head { transform: scale(1.3); }
  .leaflet-tooltip.rp-tag { padding: 1px 6px; font-size: 11px; font-weight: 600; border-radius: 8px; }
  .leaflet-tooltip.rp-tag small { display: block; font-size: 10px; font-weight: 400; opacity: .8; text-align: center; }
  /* Group bubble as on the HA map; sizes must match GROUP in constants.js. */
  .rp-group {
    position: relative; display: flex; gap: 6px; padding: 6px; border-radius: 14px;
    background: rgba(28, 28, 28, .92); box-shadow: 0 2px 8px rgba(0, 0, 0, .4); width: max-content;
  }
  .rp-group::after {
    content: ''; position: absolute; left: 50%; bottom: -7px; transform: translateX(-50%);
    border: 7px solid transparent; border-bottom: 0; border-top-color: rgba(28, 28, 28, .92);
  }
  .rp-group .av {
    width: 32px; height: 32px; border-radius: 50%; background-color: var(--c); overflow: hidden; flex: none;
    display: flex; align-items: center; justify-content: center; color: #fff; font: 600 13px sans-serif;
    box-sizing: border-box; border: 2px solid var(--c);
  }
  .rp-group .av img { width: 100%; height: 100%; object-fit: cover; }
  .rp-group .av.sel { outline: 2px solid #fff; outline-offset: 1px; }
  .leaflet-container { font: inherit; }
  /* Leaflet focuses the map from script on click, which Chrome treats as :focus-visible,
     so the outline (white lines above and below a full-screen map) would show on every click. */
  .leaflet-container:focus { outline: none; }
  .rp-dark { filter: invert(1) hue-rotate(180deg) brightness(.95) contrast(.9); }

  /* player: play button, timeline, speed and options */
  .player {
    container-type: inline-size;
    display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px;
    padding: 8px 12px; border-top: 1px solid var(--divider-color);
  }
  #play {
    width: 40px; height: 40px; border-radius: 50%; border: none; background: var(--primary-color);
    color: var(--text-primary-color, #fff); font-size: 16px; cursor: pointer; flex: none;
  }
  .timeline { flex: 1 1 300px; min-width: 200px; display: flex; flex-direction: column; gap: 2px; }
  /* Narrow card: the play button stays beside the timeline (the timeline takes the rest of
     that row), time, speed and options go to the row below. */
  @container (max-width: 520px) {
    .timeline { flex: 1 1 calc(100% - 52px); min-width: 0; }
  }
  .activity { position: relative; cursor: pointer; max-height: 64px; overflow-y: auto; overflow-x: hidden; }
  .activity .row {
    position: relative; height: var(--rh, 5px); margin: 1px 0;
    background: var(--secondary-background-color, #eee); border-radius: 2px;
  }
  .activity .bar { position: absolute; top: 0; bottom: 0; border-radius: 2px; min-width: 2px; }
  .activity .cursor {
    position: absolute; top: -2px; bottom: -2px; width: 2px; background: var(--primary-text-color); pointer-events: none;
  }
  #slider { width: 100%; margin: 0; accent-color: var(--primary-color); }
  .now { font-variant-numeric: tabular-nums; font-weight: 500; min-width: 120px; }
  .opts { position: relative; }
  .pop.up { top: auto; bottom: calc(100% + 6px); left: auto; right: 0; min-width: 0; padding: 10px 12px; gap: 10px; }
  label { font-size: 13px; display: flex; align-items: center; gap: 4px; cursor: pointer; white-space: nowrap; }
  label[hidden] { display: none; }
  label:has(input:disabled) { opacity: .5; cursor: default; }
`;

export const styles = leafletCss + cardCss;
