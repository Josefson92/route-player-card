// Card styles. Leaflet's stylesheet is bundled as text (see build.mjs) and injected
// into the card's shadow root, so the card needs no extra files or CDN.

import leafletCss from 'leaflet/dist/leaflet.css';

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
    display: flex; flex-wrap: wrap; gap: 8px 16px; align-items: center;
    padding: 8px 12px; border-bottom: 1px solid var(--divider-color);
  }
  .ents { position: relative; }
  .entbtn { display: flex; align-items: center; gap: 8px; padding: 3px 10px 3px 4px; border-radius: 20px; }
  .entbtn .arr { font-size: 10px; color: var(--secondary-text-color); }
  .stack { display: flex; }
  .stack .av {
    width: 26px; height: 26px; margin-left: -8px; border-radius: 50%; background: var(--c); color: #fff;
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
    width: 28px; height: 28px; border-radius: 50%; background: var(--c); color: #fff; display: flex;
    align-items: center; justify-content: center; font-weight: 600; font-size: 13px; overflow: hidden; flex: none;
  }
  .chip .av img { width: 100%; height: 100%; object-fit: cover; }
  .chip .av:hover { filter: brightness(1.15); }
  .chip.sel .av { outline: 2px solid var(--c); outline-offset: 2px; }
  .chip .t1 { font-size: 13px; font-weight: 500; white-space: nowrap; }
  .chip .t1 .live { font-weight: 400; color: var(--secondary-text-color); margin-left: 6px; }
  .chip .t2 { font-size: 11px; color: var(--secondary-text-color); white-space: nowrap; }
  .range { display: flex; flex-wrap: wrap; gap: 6px 12px; align-items: center; }
  .dates, .quick { display: flex; gap: 6px; align-items: center; }
  .quick { flex-wrap: wrap; }
  /* Narrow card (phone, small column): the dates share one row each and the presets fill
     the row below, instead of wrapping one by one and leaving the dash or a preset dangling. */
  .wrap { container-type: inline-size; }
  @container (max-width: 560px) {
    .toolbar { flex-direction: column; align-items: stretch; }
    .ents { align-self: flex-start; }
    .range, .dates, .quick { width: 100%; }
    .dates { flex-direction: column; align-items: stretch; }
    .dates input { width: 100%; box-sizing: border-box; }
    .dates .sep { display: none; }
    .quick { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); }
    .quick .b { padding-inline: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .quick #load { grid-column: 1 / -1; }
    /* Play button and timeline share the first player row. */
    .player .timeline { flex: 1 1 0; min-width: 0; }
  }
  input[type=datetime-local], select {
    font: inherit; font-size: 13px; padding: 4px 6px; border-radius: 6px; border: 1px solid var(--divider-color);
    background: var(--card-background-color); color: inherit; color-scheme: light dark;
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
    background: var(--c); overflow: hidden; box-shadow: 0 1px 5px rgba(0, 0, 0, .45);
    display: flex; align-items: center; justify-content: center; color: #fff; font: 600 13px sans-serif;
  }
  .rp-pin .box img { width: 100%; height: 100%; object-fit: cover; border-radius: 7px; }
  .rp-pin .arrow {
    position: absolute; left: 50%; top: 36px; transform: translateX(-50%);
    border: 6px solid transparent; border-bottom: 0; border-top-color: var(--c);
  }
  .rp-pin .dot {
    position: absolute; left: 14px; top: 42px; width: 8px; height: 8px; border-radius: 50%;
    background: var(--c); box-shadow: 0 0 0 2px #fff, 0 1px 3px rgba(0, 0, 0, .5);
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
    width: 32px; height: 32px; border-radius: 50%; background: var(--c); overflow: hidden; flex: none;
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
    display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px;
    padding: 8px 12px; border-top: 1px solid var(--divider-color);
  }
  #play {
    width: 40px; height: 40px; border-radius: 50%; border: none; background: var(--primary-color);
    color: var(--text-primary-color, #fff); font-size: 16px; cursor: pointer; flex: none;
  }
  .timeline { flex: 1 1 300px; min-width: 200px; display: flex; flex-direction: column; gap: 2px; }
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
  label { font-size: 13px; display: flex; align-items: center; gap: 4px; cursor: pointer; white-space: nowrap; }
`;

export const styles = leafletCss + cardCss;
