// The card itself: UI, map layers and playback.
//
// Data flow: _load() fetches history → buildTrack() per entity → _drawLayers() creates
// Leaflet layers → _render() moves markers to the time `_t` (on slider input, timeline
// click or every animation frame while playing) → layoutMarkers() groups markers at the
// same place and keeps labels readable.

import * as L from 'leaflet/dist/leaflet-src.esm.js';
import {
  DEFAULT_COLORS, DEFAULT_CONFIG, DEFAULT_MAP_HEIGHT, DEFAULT_SPEED, DEFAULT_TILE_ATTRIBUTION, DEFAULT_TILE_URL,
  EDITOR_TYPE, EDIT_MODE_SPACE, PANEL_HEIGHT, PIN, PIN_BOX_TOP, SELECT_ZOOM, SPEEDS, SPEED_STORAGE_KEY,
  NUMBER_LIMITS, TOGETHER, TOOLTIP_OFFSETS,
} from './constants.js';
import { buildTrack, fetchHistory, findArrivals, historyRows } from './history.js';
import { groupSize, layoutMarkers } from './layout.js';
import { createLocalizer, formatDuration } from './localize.js';
import { styles } from './styles.js';
import { clampNumbers, distance, escapeHtml, sanitizeAttribution, toInputValue } from './utils.js';

/**
 * Card options with defaults applied and numbers kept in a sane range;
 * empty tile options fall back to OpenStreetMap.
 */
function normalizeConfig(config) {
  const cfg = clampNumbers({ ...DEFAULT_CONFIG, ...config }, NUMBER_LIMITS, DEFAULT_CONFIG);
  if (!cfg.tile_url) cfg.tile_url = DEFAULT_TILE_URL;
  if (!cfg.tile_attribution) cfg.tile_attribution = cfg.tile_url === DEFAULT_TILE_URL ? DEFAULT_TILE_ATTRIBUTION : '';
  return cfg;
}

/**
 * Entity colour from the config, used in HTML attributes and Leaflet styles.
 * Anything that is not a valid CSS colour falls back to the default, so a pasted
 * config cannot break out of the style attribute.
 */
function safeColor(value, fallback) {
  return typeof value === 'string' && window.CSS && CSS.supports('color', value) ? value : fallback;
}

const EMPTY_TRACK = { pts: [], segs: [], stops: [], moves: [], meters: 0 };

/** Settings that affect texts and formatting; the localizer is rebuilt only when they change. */
function localeKey(hass) {
  const loc = hass.locale || {};
  const units = hass.config && hass.config.unit_system ? hass.config.unit_system.length : '';
  return `${loc.language || hass.language}|${loc.time_format}|${units}`;
}

export class RoutePlayerCard extends HTMLElement {
  /* ---------- Lovelace card API ---------- */

  setConfig(config) {
    if (!config || !Array.isArray(config.entities) || !config.entities.length) {
      throw new Error(createLocalizer(this._hass || undefined).t('error_entities'));
    }
    // Skip empty items (e.g. a half-written YAML list entry).
    const items = config.entities
      .map((item) => (typeof item === 'string' ? { entity: item } : item))
      .filter((c) => c && typeof c.entity === 'string' && c.entity);
    if (!items.length) throw new Error(createLocalizer(this._hass || undefined).t('error_entities'));
    this._config = normalizeConfig(config);
    this._ents = items.map((c, i) => {
      const fallback = DEFAULT_COLORS[i % DEFAULT_COLORS.length];
      return {
        id: c.entity,
        name: c.name,
        color: safeColor(c.color, fallback),
        picture: c.picture,
        visible: true,
        ...EMPTY_TRACK,
      };
    });
    // Config changed while running (dashboard editor) → build the card again.
    if (this._built) this._rebuild();
  }

  static getConfigElement() {
    return document.createElement(EDITOR_TYPE);
  }

  static getStubConfig(hass) {
    const ids = Object.keys(hass.states).filter((id) =>
      /^(device_tracker|person)\./.test(id) && hass.states[id].attributes.latitude != null);
    return { entities: ids.slice(0, 2).map((entity, i) => ({ entity, color: DEFAULT_COLORS[i] })), hours: 24 };
  }

  getCardSize() {
    return 12;
  }

  // Sections view: take the whole section width, keep the card's own height
  // (`height` option) and don't let it be squeezed below half a section.
  getGridOptions() {
    return { columns: 'full', rows: 'auto', min_columns: 6 };
  }

  set hass(hass) {
    this._hass = hass;
    const key = localeKey(hass);
    if (key !== this._localeKey) {
      this._localeKey = key;
      this._i18n = createLocalizer(hass);
      if (this._built) this._rebuild(); // language or units changed
    }
    this._applyHeight();
    this._applyDarkTiles();
    if (!this._built && this._config) {
      this._built = true;
      this._build();
    }
  }

  // Set by HA: editMode while editing the dashboard, preview in the card editor,
  // isPanel when the card fills a panel view.
  set editMode(v) { this._editMode = !!v; this._applyHeight(); }
  set preview(v) { this._preview = !!v; this._applyHeight(); }
  set isPanel(v) {
    this._isPanel = !!v;
    this._applyHeight();
  }

  connectedCallback() {
    this._inPanelView = insidePanelView(this);
    if (this._map) setTimeout(() => this._map && this._map.invalidateSize(), 50);
    if (this._onOutsideClick) document.addEventListener('click', this._onOutsideClick);
    this._applyHeight();
  }

  disconnectedCallback() {
    this._pause();
    if (this._onOutsideClick) document.removeEventListener('click', this._onOutsideClick);
  }

  /* ---------- size and theme ---------- */

  /**
   * Panel view: the card fills the screen and the map takes what the toolbars leave.
   * Elsewhere (and in the editor preview): the map has a fixed height (`height` option)
   * and the card grows with its toolbars, so wrapping never shrinks the map.
   */
  _applyHeight() {
    if (!this._config) return;
    // Must be a real boolean: toggleAttribute(name, undefined) flips the attribute.
    // isPanel alone is not enough: when the card's script loads late (first load after
    // an update), HA may swap in the card without setting it, so check the view too.
    const panel = !!(this._isPanel || this._inPanelView);
    const fill = panel && !this._preview;
    this.toggleAttribute('panel', panel);
    let cardHeight = '';
    if (fill) {
      // The edit toolbar would push the Edit button below the screen.
      const editing = this._editMode || /[?&]edit=1/.test(location.search);
      cardHeight = editing ? `calc(${PANEL_HEIGHT} - ${EDIT_MODE_SPACE}px)` : PANEL_HEIGHT;
    }
    // Own prefixed name: HA's frontend sets a plain `fill` attribute on cards itself.
    this.toggleAttribute('rp-fill', fill);
    if (this.style.height !== cardHeight) this.style.height = cardHeight;
    this.style.setProperty('--rp-map-height', this._config.height || DEFAULT_MAP_HEIGHT);
  }

  _applyDarkTiles() {
    if (!this._tiles) return;
    const dark = this._config.dark_tiles !== false && !!(this._hass.themes && this._hass.themes.darkMode);
    // The tile container is created only once the map has a view, so set the option too.
    this._tiles.options.className = dark ? 'rp-dark' : '';
    const el = this._tiles.getContainer();
    if (el) el.classList.toggle('rp-dark', dark);
  }

  /* ---------- building the UI ---------- */

  _rebuild() {
    this._pause();
    if (this._sizeRo) this._sizeRo.disconnect();
    if (this._ro) this._ro.disconnect();
    if (this._map) this._map.remove();
    if (this._onOutsideClick) document.removeEventListener('click', this._onOutsideClick);
    this._map = null;
    this._tiles = null;
    this._range = null;
    this._followZoom = null;
    this._loaded = false;
    this._build();
  }

  _build() {
    const { t } = this._i18n;
    this._selected = null;  // index of the selected entity
    this._accuracy = null;  // GPS accuracy circle of the selected entity (on the map built below)
    let saved = NaN;
    try { saved = Number(localStorage.getItem(SPEED_STORAGE_KEY)); } catch (err) { /* storage unavailable */ }
    const speed0 = SPEEDS.includes(saved) ? saved : DEFAULT_SPEED;

    const root = this.shadowRoot || this.attachShadow({ mode: 'open' });
    root.innerHTML = `
      <style>${styles}</style>
      <div class="wrap">
        <div class="toolbar">
          <div class="ents" id="ents">
            <button class="b entbtn" id="entbtn" title="${t('entities_title')}"></button>
            <div class="pop" id="pop">
              <div class="chips" id="chips"></div>
              <div class="acts">
                <button class="b" data-all="1">${t('show_all')}</button>
                <button class="b" data-all="0">${t('hide_all')}</button>
              </div>
            </div>
          </div>
          <div class="range">
            <div class="dates">
              <input type="datetime-local" id="from"><span class="sep">–</span><input type="datetime-local" id="to">
            </div>
            <div class="quick">
              <button class="b" data-q="today">${t('today')}</button>
              <button class="b" data-q="yesterday">${t('yesterday')}</button>
              <button class="b" data-q="24">${t('last_24h')}</button>
              <button class="b" data-q="168">${t('last_7d')}</button>
              <button class="b primary" id="load">${t('load')}</button>
            </div>
          </div>
        </div>
        <div class="mapbox"><div id="map"></div><div class="msg" id="msg"></div></div>
        <div class="player">
          <button id="play" title="${t('play_pause')}">▶</button>
          <div class="timeline">
            <div class="activity" id="activity" title="${t('timeline_title')}"></div>
            <input type="range" id="slider" min="0" max="1" step="1" value="0">
          </div>
          <div class="now" id="now">–</div>
          <select id="speed" title="${t('speed_title')}">${SPEEDS.map((v) =>
            `<option value="${v}"${v === speed0 ? ' selected' : ''}>${this._i18n.playbackSpeed(v)}</option>`).join('')}</select>
          <label title="${t('skip_stops_title')}"><input type="checkbox" id="skip" checked>${t('skip_stops')}</label>
          <label title="${t('follow_title')}"><input type="checkbox" id="follow">${t('follow')}</label>
          <label title="${t('routes_title')}"><input type="checkbox" id="routes" checked>${t('routes')}</label>
        </div>
      </div>`;
    this._$ = (id) => root.getElementById(id);

    const now = new Date();
    this._$('to').value = toInputValue(now);
    this._$('from').value = toInputValue(new Date(now - this._config.hours * 3600e3));

    this._bindEvents(root);
    this._renderChips();
    this._initWhenSized();
  }

  /**
   * Leaflet measures its container when created. HA may build the card before it is
   * attached to the page (size 0), so the map is created once the container has a size.
   */
  _initWhenSized() {
    const el = this._$('map');
    this._sizeRo = new ResizeObserver(() => {
      if (!el.offsetWidth || !el.offsetHeight) return;
      this._sizeRo.disconnect();
      this._sizeRo = null;
      this._initMap();
      this._load();
    });
    this._sizeRo.observe(el);
  }

  _bindEvents(root) {
    root.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => this._quickRange(b.dataset.q)));
    this._$('load').addEventListener('click', () => this._load());
    this._$('play').addEventListener('click', () => (this._playing ? this._pause() : this._play()));
    this._$('speed').addEventListener('change', (ev) => {
      try { localStorage.setItem(SPEED_STORAGE_KEY, ev.target.value); } catch (err) { /* storage unavailable */ }
    });
    this._$('follow').addEventListener('change', (ev) => {
      if (ev.target.checked && this._map) { this._followZoom = this._map.getZoom(); this._render(); }
    });
    this._$('routes').addEventListener('change', () => this._applyRoutes());
    this._$('slider').addEventListener('input', (ev) => { this._t = Number(ev.target.value) * 1000; this._render(); });
    this._$('activity').addEventListener('click', (ev) => {
      if (!this._range) return;
      const r = ev.currentTarget.getBoundingClientRect();
      const f = Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width));
      this._t = this._range[0] + f * (this._range[1] - this._range[0]);
      this._render();
    });
    this._$('entbtn').addEventListener('click', () => this._$('pop').classList.toggle('open'));
    root.querySelectorAll('[data-all]').forEach((b) => b.addEventListener('click', () => {
      this._ents.forEach((e) => { e.visible = b.dataset.all === '1'; });
      this._visibilityChanged();
    }));
    // A click outside the entity picker closes it.
    this._onOutsideClick = (ev) => {
      if (!ev.composedPath().includes(this._$('ents'))) this._$('pop').classList.remove('open');
    };
    document.addEventListener('click', this._onOutsideClick);
  }

  _initMap() {
    const cfg = this._config;
    // trackResize off: the ResizeObserver below covers it, and Leaflet's window listener
    // would keep a removed card in memory.
    const map = L.map(this._$('map'), { preferCanvas: true, zoomControl: true, trackResize: false });
    // HA serves pages with Referrer-Policy: no-referrer, but the OSM tile servers block
    // requests without a Referer (403 "Access blocked"), so send at least the origin.
    this._tiles = L.tileLayer(cfg.tile_url, {
      maxZoom: cfg.tile_max_zoom,
      attribution: sanitizeAttribution(cfg.tile_attribution),
      referrerPolicy: 'strict-origin-when-cross-origin',
    }).addTo(map);
    this._applyDarkTiles();
    const home = this._hass.config;
    map.setView([home.latitude, home.longitude], 13);
    this._drawZones(map);
    this._groups = {
      layer: L.layerGroup().addTo(map),
      markers: new Map(),
      create: (ents) => this._groupMarker(ents),
      update: (marker, ents) => this._updateGroupLabel(marker, ents),
      together: (a, b) => this._together(a.e, b.e),
      // Spread when clicked or when it holds the selected entity.
      spread: (key, idxs) => {
        this._seenGroups.add(key);
        return this._spread.has(key) || idxs.includes(this._selected);
      },
    };
    this._spread = new Set();  // keys of groups spread by a click
    this._seenGroups = new Set();

    // Zoom chosen by the user; following keeps it and zooms out only when needed.
    map.on('zoomend', () => { if (!this._programmaticMove) this._followZoom = map.getZoom(); });
    // A click on the empty map (or a zone) clears the selection; markers do not pass clicks on.
    // It also collapses spread groups.
    map.on('click', () => {
      this._spread.clear();
      if (this._selected != null) this._select(null);
      else this._render();
    });
    // Panning or zooming changes pixel distances → lay the markers out again.
    map.on('moveend', () => { if (!this._inRender && !this._playing) this._render(); });

    this._ro = new ResizeObserver(() => map.invalidateSize());
    this._ro.observe(this._$('map'));
    this._map = map;
  }

  _drawZones(map) {
    this._zones = Object.values(this._hass.states)
      .filter((s) => s.entity_id.startsWith('zone.') && s.attributes.latitude != null)
      .map((z) => ({
        name: z.attributes.friendly_name || z.entity_id,
        lat: z.attributes.latitude,
        lon: z.attributes.longitude,
        radius: z.attributes.radius || 100,
        passive: !!z.attributes.passive,
      }));
    this._zones.forEach((z) => {
      const circle = L.circle([z.lat, z.lon], { radius: z.radius, color: '#888', weight: 1, opacity: 0.5, fillOpacity: 0.06 })
        .bindTooltip(escapeHtml(z.name)).addTo(map);
      // Someone visible is in the zone → its name is already in their label, skip the duplicate.
      circle.on('tooltipopen', () => {
        if ((this._ents || []).some((e) => e.visible && e.marker && e.zone === z.name)) circle.closeTooltip();
      });
    });
  }

  /** Name of the zone the position is in (the smallest one, as HA does), or null. */
  _zoneAt(pos) {
    let best = null;
    for (const z of this._zones) {
      if (z.passive || distance(pos, z) > z.radius) continue;
      if (!best || z.radius < best.radius) best = z;
    }
    return best ? best.name : null;
  }

  _quickRange(q) {
    const now = new Date();
    let from, to = now;
    if (q === 'today') {
      from = new Date(now); from.setHours(0, 0, 0, 0);
    } else if (q === 'yesterday') {
      to = new Date(now); to.setHours(0, 0, 0, 0);
      from = new Date(to); from.setDate(from.getDate() - 1); // correct across DST changes
    } else {
      from = new Date(now - Number(q) * 3600e3);
    }
    this._$('from').value = toInputValue(from);
    this._$('to').value = toInputValue(to);
    this._load();
  }

  _msg(text) {
    const m = this._$('msg');
    m.textContent = text || '';
    m.style.display = text ? 'block' : 'none';
  }

  /* ---------- entity picker ---------- */

  _entName(e) {
    if (e.name) return e.name;
    const s = this._hass.states[e.id];
    return (s && s.attributes.friendly_name) || e.id;
  }

  _entPicture(e) {
    if (e.picture) return e.picture;
    const s = this._hass.states[e.id];
    return s && s.attributes.entity_picture;
  }

  /** Avatar contents: the picture, or the first letter of the name. */
  _avatar(e) {
    const pic = this._entPicture(e);
    return pic ? `<img src="${escapeHtml(pic)}" alt="">` : escapeHtml(this._entName(e).slice(0, 1).toUpperCase());
  }

  _renderChips() {
    const { t } = this._i18n;
    const box = this._$('chips');
    box.innerHTML = this._ents.map((e, i) => {
      const stats = e.pts.length
        ? t('stats', { distance: this._i18n.distance(e.meters), stops: t('stops', { n: e.stops.length }) })
        : (this._loaded ? t('no_data') : '');
      const sel = i === this._selected ? ' sel' : '';
      return `<button class="chip${e.visible ? '' : ' off'}${sel}" data-i="${i}" style="--c:${escapeHtml(e.color)}" title="${t('toggle')}">
        <span class="av" title="${t('select')}">${this._avatar(e)}</span>
        <span>
          <div class="t1">${escapeHtml(this._entName(e))}<span class="live" id="live${i}"></span></div>
          <div class="t2">${stats}</div>
        </span>
      </button>`;
    }).join('');
    box.querySelectorAll('.chip').forEach((chip) => chip.addEventListener('click', (ev) => {
      const i = Number(chip.dataset.i), e = this._ents[i];
      if (ev.target.closest('.av')) {
        // The avatar selects the entity (showing it if hidden); the rest of the row toggles it.
        this._$('pop').classList.remove('open');
        if (i !== this._selected && !e.visible) { e.visible = true; this._visibilityChanged(); }
        this._toggleSelect(i);
        return;
      }
      e.visible = !e.visible;
      this._visibilityChanged();
    }));
    // innerHTML wiped the live labels → restore the last known ones.
    this._ents.forEach((e, i) => { const l = this._$('live' + i); if (l && e.tag) l.textContent = e.tag; });

    const shown = this._ents.filter((e) => e.visible).length;
    const total = this._ents.length;
    this._$('entbtn').innerHTML = `
      <span class="stack">${this._ents.slice(0, 5).map((e) =>
        `<span class="av${e.visible ? '' : ' off'}" style="--c:${escapeHtml(e.color)}">${this._avatar(e)}</span>`).join('')}</span>
      <span>${shown === total ? t('entities_all') : t('entities_some', { shown, total })}</span>
      <span class="arr">▼</span>`;
  }

  _visibilityChanged() {
    this._applyVisibility();
    this._renderChips();
    this._renderTimeline();
    this._render();
  }

  /* ---------- data ---------- */

  async _load() {
    if (!this._map) return;
    const { t } = this._i18n;
    const from = new Date(this._$('from').value).getTime();
    const to = new Date(this._$('to').value).getTime();
    if (isNaN(from) || isNaN(to)) { this._msg(t('msg_fill_range')); return; }
    if (from >= to) { this._msg(t('msg_bad_range')); return; }
    this._pause();
    this._msg(t('msg_loading'));
    // A newer load (another range, or the card rebuilt meanwhile) wins over a slower older one.
    const loadId = this._loadId = (this._loadId || 0) + 1;
    const map = this._map;
    const stale = () => loadId !== this._loadId || this._map !== map;
    let res;
    try {
      res = await fetchHistory(this._hass, from, to, this._ents.map((e) => e.id));
    } catch (err) {
      if (!stale()) this._msg(t('msg_load_error', { error: err.message || err.code || err }));
      return;
    }
    if (stale()) return;
    const range = [from, to];
    const tracks = this._ents.map((e) => buildTrack(historyRows(res, e.id), range, this._config));
    await findArrivals(this._hass, this._ents.map((e, i) => ({ id: e.id, track: tracks[i] })), from, this._config);
    if (stale()) return;
    this._range = range;
    this._ents.forEach((e, i) => Object.assign(e, tracks[i]));
    this._loaded = true;
    this._drawLayers();
    this._renderChips();
    this._renderTimeline();

    const slider = this._$('slider');
    slider.min = Math.floor(from / 1000);
    slider.max = Math.ceil(to / 1000);
    if (this._config.start_at_end === true) {
      // Show where everyone is now; Play then starts again from the beginning.
      this._t = to;
    } else {
      const first = Math.min(...this._ents.filter((e) => e.pts.length).map((e) => e.pts[0].t));
      this._t = isFinite(first) ? Math.max(first, from) : from;
    }
    this._fitBounds();
    this._render();
    this._msg(this._ents.some((e) => e.pts.length) ? '' : t('msg_no_positions'));
  }

  /* ---------- map layers ---------- */

  _drawLayers() {
    this._select(null); // the markers are rebuilt
    this._ents.forEach((e, i) => {
      if (e.layer) e.layer.remove();
      e.layer = L.layerGroup();
      e.marker = null;
      e.track = null;
      e.leader = null;
      if (!e.pts.length) return;
      const latLngs = e.pts.map((p) => [p.lat, p.lon]);
      // Route lines and stops live in their own group, so the routes switch can hide them.
      e.track = L.layerGroup();
      L.polyline(latLngs, { color: e.color, weight: 3, opacity: 0.25 }).addTo(e.track); // whole route
      e.done = L.polyline([], { color: e.color, weight: 4, opacity: 0.9 }).addTo(e.track); // travelled part
      e.doneIdx = -1;
      e.stops.forEach((s) => {
        // bubblingMouseEvents off: a click on a stop must not reach the map and clear the selection.
        L.circleMarker([s.lat, s.lon], {
          radius: 6, color: e.color, weight: 3, fillColor: '#fff', fillOpacity: 1, bubblingMouseEvents: false,
        })
          .bindTooltip(this._stopTooltip(e, s))
          .on('click', () => { this._t = s.t0; this._render(); })
          .addTo(e.track);
      });
      // Anchored at the centre of the dot, which marks the exact position.
      const icon = L.divIcon({
        className: 'rp-icon', iconSize: [PIN.box, PIN_BOX_TOP + PIN.dot / 2], iconAnchor: [PIN.box / 2, PIN_BOX_TOP],
        html: `<div class="rp-pin" style="--c:${escapeHtml(e.color)}">` +
          `<div class="head"><div class="box">${this._avatar(e)}</div><div class="arrow"></div></div>` +
          '<div class="dot"></div></div>',
      });
      e.marker = L.marker(latLngs[0], { icon, zIndexOffset: 1000 })
        .bindTooltip('', { permanent: true, direction: 'bottom', offset: TOOLTIP_OFFSETS.bottom, className: 'rp-tag' })
        .on('click', () => this._toggleSelect(i))
        .addTo(e.layer);
      e.tag = null;
      e.zone = null;
      e.dir = 'bottom';
      e.grouped = false;
    });
    this._groups.markers.forEach((m) => m.remove());
    this._groups.markers.clear();
    this._applyRoutes();
    this._applyVisibility();
  }

  /** Group bubble for entities at the same place: avatars side by side, arrow at the place. */
  _groupMarker(ents) {
    const [width, height] = groupSize(ents.length);
    const avatars = ents.map((e) => `<span class="av" data-i="${this._ents.indexOf(e)}" style="--c:${escapeHtml(e.color)}" ` +
      `title="${escapeHtml(this._entName(e))}">${this._avatar(e)}</span>`).join('');
    const icon = L.divIcon({
      className: 'rp-icon', iconSize: [width, height], iconAnchor: [width / 2, height],
      html: `<div class="rp-group">${avatars}</div>`,
    });
    const marker = L.marker([0, 0], { icon, zIndexOffset: 1100 })
      .bindTooltip('', { permanent: true, direction: 'bottom', offset: [0, 4], className: 'rp-tag' })
      .on('click', (ev) => {
        // A click spreads the group into single markers; a click on an avatar also selects it.
        this._spread.add(ents.map((e) => this._ents.indexOf(e)).join(','));
        const av = ev.originalEvent.target.closest('.av');
        if (av) this._select(Number(av.dataset.i));
        else this._render();
      });
    marker.zone = undefined; // differs from any zone or null, so the first update sets the label
    return marker.addTo(this._groups.layer);
  }

  /** Below the group: the zone name when all members are in the same zone. */
  _updateGroupLabel(marker, ents) {
    const zone = ents.every((e) => e.zone === ents[0].zone) ? ents[0].zone : null;
    if (zone === marker.zone) return;
    marker.zone = zone;
    if (zone) {
      marker.setTooltipContent(`<small>${escapeHtml(zone)}</small>`);
      marker.openTooltip();
    } else {
      marker.closeTooltip();
    }
  }

  /* ---------- selection ---------- */

  /**
   * Whether two entities travel together (e.g. a phone lagging behind the car): each one is
   * near where the other was or will be within ±TOGETHER.lagS. Checking both ways leaves out
   * someone just passing a parked one.
   */
  _together(a, b) {
    const t = this._t, { lagS, stepS, meters } = TOGETHER;
    const follows = (x, y) => {
      const p = this._positionAt(x, t);
      for (let dt = -lagS; dt <= lagS; dt += stepS) {
        if (distance(p, this._positionAt(y, t + dt * 1000)) < meters) return true;
      }
      return false;
    };
    return follows(a, b) && follows(b, a);
  }

  _toggleSelect(idx) {
    this._select(idx === this._selected ? null : idx);
  }

  /** Selects an entity (null = none): the map moves to it, its marker grows and its GPS accuracy is shown. */
  _select(idx) {
    idx = idx ?? null;
    if (idx === this._selected) return;
    const prev = this._ents[this._selected];
    if (prev && prev.marker) prev.marker.setZIndexOffset(1000);
    this._selected = idx;
    if (this._accuracy) { this._accuracy.remove(); this._accuracy = null; }
    const e = this._ents[idx];
    if (e && e.marker) {
      e.marker.setZIndexOffset(2000);
      this._accuracy = L.circle([0, 0], {
        radius: 0, color: e.color, weight: 2, opacity: 0.9, fillOpacity: 0.2, interactive: false,
      }).addTo(this._map);
      const pos = this._positionAt(e, this._t);
      if (pos) this._map.setView([pos.lat, pos.lon], Math.max(this._map.getZoom(), SELECT_ZOOM));
    }
    this._renderChips();
    this._render();
  }

  _stopTooltip(e, s) {
    const { t, dateTime } = this._i18n;
    const sameDay = new Date(s.t0).toDateString() === new Date(s.t1).toDateString();
    const duration = formatDuration((s.t1 - s.arr) / 1000);
    let text = `<b>${escapeHtml(this._entName(e))}</b><br>${dateTime(s.t0)} – ${dateTime(s.t1, !sameDay)}<br>`;
    text += t(s.arrOpen ? 'stop_duration_over' : 'stop_duration', { duration });
    if (s.arr < s.t0) text += ' ' + t('stop_arrival', { time: dateTime(s.arr) });
    return text;
  }

  _applyVisibility() {
    const selected = this._ents[this._selected];
    if (selected && !selected.visible) this._select(null);
    this._ents.forEach((e) => {
      if (!e.layer) return;
      if (e.visible && !this._map.hasLayer(e.layer)) e.layer.addTo(this._map);
      if (!e.visible && this._map.hasLayer(e.layer)) e.layer.remove();
    });
    // Merged movement intervals of visible entities (used to skip stops during playback).
    const all = this._ents.filter((e) => e.visible).flatMap((e) => e.moves).sort((a, b) => a[0] - b[0]);
    const merged = [];
    all.forEach(([start, end]) => {
      const last = merged[merged.length - 1];
      if (last && start <= last[1]) last[1] = Math.max(last[1], end);
      else merged.push([start, end]);
    });
    this._moves = merged;
  }

  /** Shows or hides the route lines and stops; the markers stay. */
  _applyRoutes() {
    const show = this._$('routes').checked;
    this._ents.forEach((e) => {
      if (!e.track) return;
      if (show) e.layer.addLayer(e.track);
      else e.layer.removeLayer(e.track);
    });
  }

  _fitBounds() {
    const pts = this._ents.filter((e) => e.visible).flatMap((e) => e.pts.map((p) => [p.lat, p.lon]));
    if (pts.length) this._map.fitBounds(L.latLngBounds(pts).pad(0.1), { maxZoom: 16 });
  }

  /** One row per visible entity with bars where it was moving. */
  _renderTimeline() {
    const box = this._$('activity');
    if (!this._range) { box.innerHTML = ''; return; }
    const [a, b] = this._range, span = b - a;
    const pct = (ms) => ((ms / span) * 100).toFixed(3);
    const rows = this._ents.filter((e) => e.visible && e.pts.length);
    // More entities → thinner rows (5 px down to 2 px); above ~20 rows the timeline scrolls.
    const rowHeight = Math.max(2, Math.min(5, Math.floor(42 / Math.max(1, rows.length)) - 1));
    box.style.setProperty('--rh', `${rowHeight}px`);
    box.innerHTML = rows.map((e) => `<div class="row">${e.moves.map(([start, end]) =>
      `<div class="bar" style="left:${pct(start - a)}%;width:${pct(Math.max(0, end - start))}%;background:${escapeHtml(e.color)}"></div>`,
    ).join('')}</div>`).join('') + '<div class="cursor" id="cursor"></div>';
  }

  /* ---------- playback ---------- */

  _play() {
    if (!this._range) return;
    if (this._t >= this._range[1]) this._t = this._range[0];
    this._playing = true;
    this._$('play').textContent = '❚❚';
    let last = performance.now();
    const step = (now) => {
      if (!this._playing) return;
      const speed = Number(this._$('speed').value);
      this._t += (now - last) * speed;
      last = now;
      if (this._$('skip').checked && this._moves.length) this._skipStops(speed);
      if (this._t >= this._range[1]) {
        this._t = this._range[1];
        this._render();
        this._pause();
        return;
      }
      this._render();
      this._raf = requestAnimationFrame(step);
    };
    this._raf = requestAnimationFrame(step);
  }

  /** When nobody is moving, jump to 1.5 s (real time) before the next trip. */
  _skipStops(speed) {
    const moving = this._moves.some(([start, end]) => this._t >= start && this._t <= end);
    if (moving) return;
    const next = this._moves.find(([start]) => start > this._t);
    this._t = next ? Math.max(this._t, next[0] - 1500 * speed) : this._range[1];
  }

  _pause() {
    this._playing = false;
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = null;
    if (this._$) this._$('play').textContent = '▶';
  }

  /** Interpolated position of an entity at time t: { lat, lon, i (segment index), speed m/s, acc m }. */
  _positionAt(e, t) {
    const p = e.pts, n = p.length;
    if (!n) return null;
    if (t <= p[0].t) return { lat: p[0].lat, lon: p[0].lon, i: 0, speed: 0, acc: p[0].acc };
    if (t >= p[n - 1].t) return { lat: p[n - 1].lat, lon: p[n - 1].lon, i: n - 1, speed: 0, acc: p[n - 1].acc };
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (p[m].t <= t) lo = m; else hi = m; }
    const a = p[lo], b = p[lo + 1], seg = e.segs[lo];
    if (t < seg.dep) return { lat: a.lat, lon: a.lon, i: lo, speed: 0, acc: a.acc }; // still waiting to depart
    const f = (t - seg.dep) / (b.t - seg.dep);
    const dt = (b.t - seg.dep) / 1000;
    return {
      lat: a.lat + (b.lat - a.lat) * f,
      lon: a.lon + (b.lon - a.lon) * f,
      i: lo,
      speed: seg.move && dt > 0 ? seg.dist / dt : 0,
      acc: a.acc, // accuracy of the last real point
    };
  }

  /** Label under the marker: speed while moving, otherwise how long it has been standing. */
  _tagAt(e, t, pos) {
    const { t: tr } = this._i18n;
    if (t < e.pts[0].t) return tr('tag_no_position');
    if (pos.speed > 0.5) return this._i18n.speed(pos.speed);
    const stop = e.stops.find((s) => t >= s.t0 && t <= s.t1);
    if (!stop) return tr('tag_stopped');
    return tr(stop.arrOpen ? 'tag_stopped_over' : 'tag_stopped_for', { duration: formatDuration((t - stop.arr) / 1000) });
  }

  _render() {
    if (!this._range) return;
    const t = this._t;
    this._$('slider').value = Math.round(t / 1000);
    this._$('now').textContent = this._i18n.dateTime(t);
    const cursor = this._$('cursor');
    if (cursor) cursor.style.left = `${((t - this._range[0]) / (this._range[1] - this._range[0])) * 100}%`;

    const items = [];
    this._ents.forEach((e, idx) => {
      const live = this._$('live' + idx);
      const pos = this._positionAt(e, t);
      if (!pos || !e.marker) { if (live) live.textContent = ''; return; }
      const ll = [pos.lat, pos.lon];
      e.marker.setLatLng(ll);
      // Travelled part of the route: rebuild only when a new point has been passed.
      if (pos.i !== e.doneIdx) {
        e.doneLL = e.pts.slice(0, pos.i + 1).map((p) => [p.lat, p.lon]);
        e.doneLL.push(ll);
        e.doneIdx = pos.i;
      } else {
        e.doneLL[e.doneLL.length - 1] = ll;
      }
      e.done.setLatLngs(e.doneLL);

      const tag = this._tagAt(e, t, pos);
      const zone = this._zoneAt(pos);
      if (tag !== e.tag || zone !== e.zone) {
        e.tag = tag;
        e.zone = zone;
        e.marker.setTooltipContent(escapeHtml(tag) + (zone ? `<small>${escapeHtml(zone)}</small>` : ''));
        if (live) live.textContent = zone ? `${tag} · ${zone}` : tag;
      }
      if (idx === this._selected && this._accuracy) {
        this._accuracy.setLatLng(ll);
        this._accuracy.setRadius(pos.acc || 0);
      }
      if (e.visible) items.push({ e, idx, ll });
    });

    // Following keeps the selected entity in the middle, otherwise all visible ones.
    const followed = items.filter((it) => this._selected == null || it.idx === this._selected);
    if (this._$('follow').checked && followed.length && !this._map._animatingZoom) {
      this._follow(followed.map((it) => it.ll));
    }
    this._seenGroups.clear();
    layoutMarkers(L, this._map, items, this._groups);
    // A spread group collapses again once its members part or meet someone else.
    this._spread.forEach((key) => { if (!this._seenGroups.has(key)) this._spread.delete(key); });
    this._markSelected();
  }

  /** Enlarges the selected marker or highlights its avatar in a group (Leaflet rebuilds icons when re-added). */
  _markSelected() {
    this._ents.forEach((e, i) => {
      const el = e.marker && e.marker.getElement();
      if (el) el.classList.toggle('rp-sel', i === this._selected);
    });
    this._groups.markers.forEach((m) => {
      const el = m.getElement();
      if (el) el.querySelectorAll('.av').forEach((av) => av.classList.toggle('sel', Number(av.dataset.i) === this._selected));
    });
  }

  /** Keeps the centre of the markers in the middle at the user's zoom; zooms out only when they do not fit. */
  _follow(positions) {
    const map = this._map, bounds = L.latLngBounds(positions);
    if (this._followZoom == null) this._followZoom = map.getZoom();
    let zoom = this._followZoom;
    if (positions.length > 1) zoom = Math.min(zoom, map.getBoundsZoom(bounds, false, L.point(80, 80)));
    const c = bounds.getCenter(), mc = map.getCenter();
    if (zoom !== map.getZoom() || Math.abs(c.lat - mc.lat) > 1e-7 || Math.abs(c.lng - mc.lng) > 1e-7) {
      this._programmaticMove = true;
      this._inRender = true;
      map.setView(c, zoom, { animate: false });
      this._programmaticMove = false;
      this._inRender = false;
    }
  }
}

/** True when the element sits in a panel view (walks up through shadow roots). */
function insidePanelView(el) {
  for (let n = el; n; n = n.parentNode || n.host) {
    if (n.localName === 'hui-panel-view') return true;
  }
  return false;
}
