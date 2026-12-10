// Visual card editor, built on HA's own <ha-form>.
// Only the common options are shown; colors, names and pictures stay in YAML.

import { DEFAULT_COLORS, DEFAULT_CONFIG, DEFAULT_TILE_URL, RANGES } from './constants.js';
import { createLocalizer } from './localize.js';

/**
 * Form schema; `t` translates the section title and the range choices (ha-form shows them
 * as is). The hours field is shown only for range: hours.
 * The number fields offer everyday ranges (a month of hours, four hours of stop…); YAML may go
 * up to NUMBER_LIMITS in constants.js, which is what the card itself enforces.
 */
const schema = (t, range) => [
  { name: 'entities', selector: { entity: { multiple: true, filter: { domain: ['device_tracker', 'person'] } } } },
  {
    name: 'range',
    selector: {
      select: {
        mode: 'dropdown',
        options: RANGES.map((value) => ({ value, label: t(value === 'hours' ? 'editor_range_hours' : value) })),
      },
    },
  },
  ...(range === 'hours'
    ? [{ name: 'hours', selector: { number: { min: 1, max: 744, mode: 'box', unit_of_measurement: 'h' } } }]
    : []),
  { name: 'start_at_end', selector: { boolean: {} } },
  { name: 'live', selector: { boolean: {} } },
  {
    name: '',
    type: 'expandable',
    flatten: true,
    title: t('editor_advanced'),
    schema: [
      { name: 'stop_minutes', selector: { number: { min: 1, max: 240, mode: 'box', unit_of_measurement: 'min' } } },
      { name: 'stop_radius', selector: { number: { min: 10, max: 2000, mode: 'box', unit_of_measurement: 'm' } } },
      { name: 'max_accuracy', selector: { number: { min: 10, max: 5000, mode: 'box', unit_of_measurement: 'm' } } },
      { name: 'tile_url', selector: { text: {} } },
      { name: 'tile_attribution', selector: { text: {} } },
      { name: 'tile_referrer', selector: { boolean: {} } },
      { name: 'dark_tiles', selector: { boolean: {} } },
    ],
  },
];

/** Fields with a helper text below them (`editor_<name>_helper`). */
const HELPERS = ['tile_url', 'tile_referrer'];

const FORM_FIELDS = ['range', 'hours', 'start_at_end', 'live', 'stop_minutes', 'stop_radius', 'max_accuracy', 'tile_url', 'tile_attribution', 'tile_referrer', 'dark_tiles'];

export class RoutePlayerCardEditor extends HTMLElement {
  setConfig(config) {
    this._config = config;
    this._update();
  }

  set hass(hass) {
    this._hass = hass;
    this._update();
  }

  _update() {
    if (!this._config || !this._hass) return;
    if (!this._form) this._createForm();
    this._form.hass = this._hass;
    const data = { entities: (this._config.entities || []).map((e) => (typeof e === 'string' ? e : e.entity)) };
    for (const key of FORM_FIELDS) data[key] = this._config[key] ?? DEFAULT_CONFIG[key];
    if (data.tile_url === DEFAULT_TILE_URL) data.tile_url = '';
    if (!this._config.tile_attribution) data.tile_attribution = '';
    if (!RANGES.includes(data.range)) data.range = DEFAULT_CONFIG.range;
    if (data.range !== this._range) {
      this._range = data.range;
      this._form.schema = schema(this._t, data.range);
    }
    this._form.data = data;
  }

  _createForm() {
    const { t } = createLocalizer(this._hass);
    this._t = t;
    this._form = document.createElement('ha-form');
    this._form.computeLabel = (s) => t(`editor_${s.name}`);
    this._form.computeHelper = (s) => (HELPERS.includes(s.name) ? t(`editor_${s.name}_helper`) : undefined);
    this._form.addEventListener('value-changed', (ev) => this._changed(ev.detail.value));
    const note = document.createElement('p');
    note.style.cssText = 'font-size:12px;color:var(--secondary-text-color);margin:8px 0 0';
    note.textContent = t('editor_note');
    this.append(this._form, note);
  }

  _changed(value) {
    // Keep color, name and picture of entities that stay; give new ones an unused color.
    const old = (this._config.entities || []).map((e) => (typeof e === 'string' ? { entity: e } : e));
    const used = new Set(old.map((e) => e.color).filter(Boolean));
    const entities = (value.entities || []).map((id) => {
      const prev = old.find((e) => e.entity === id);
      if (prev) return prev;
      const color = DEFAULT_COLORS.find((c) => !used.has(c)) || DEFAULT_COLORS[used.size % DEFAULT_COLORS.length];
      used.add(color);
      return { entity: id, color };
    });

    const config = { ...this._config, entities };
    // Store only values that differ from the defaults, so the YAML stays short.
    for (const key of FORM_FIELDS) {
      const v = value[key];
      if (v === undefined || v === '' || v === DEFAULT_CONFIG[key]) delete config[key];
      else config[key] = v;
    }
    this._config = config;
    this.dispatchEvent(new CustomEvent('config-changed', { detail: { config }, bubbles: true, composed: true }));
  }
}
