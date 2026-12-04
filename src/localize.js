// Translations and locale-aware formatting. The card follows the language,
// time format and unit system set in Home Assistant. Unknown languages fall back to English.
//
// To add a language, copy the `en` block, translate it and add it to STRINGS.
// Plural entries use Intl.PluralRules categories (one, few, many, other).

export const STRINGS = {
  en: {
    card_name: 'Route Player',
    card_description: 'Location history on a map with a timeline and playback',
    error_entities: 'Set "entities": a list of device_tracker or person entities',
    entities_title: 'Choose which entities are shown',
    entities_all: 'All',
    entities_some: '{shown} of {total}',
    show_all: 'Show all',
    hide_all: 'Hide all',
    toggle: 'Show / hide',
    select: 'Select on the map',
    no_data: 'no data in this range',
    stats: '{distance} · {stops}',
    stops: { one: '{n} stop', other: '{n} stops' },
    today: 'Today',
    yesterday: 'Yesterday',
    last_24h: '24 h',
    last_7d: '7 days',
    prev_range: 'Previous day (or period of the same length)',
    next_range: 'Next day (or period of the same length)',
    load: 'Load',
    play_pause: 'Play / pause',
    timeline_title: 'When each entity was moving – click to jump',
    speed_title: 'Playback speed',
    speed_real: 'real time',
    skip_stops: 'skip stops',
    skip_stops_title: 'When nobody is moving, jump to the next trip',
    follow: 'follow',
    follow_title: 'Keep the markers in the middle of the map',
    routes: 'routes',
    routes_title: 'Show the route lines and stops; turn off to watch only the markers move',
    zones: 'zones',
    zones_title: 'Show the zone circles from Home Assistant',
    passive_zones: 'passive zones',
    passive_zones_title: 'Show also the passive zones (they do not change the person state)',
    options: 'Options',
    options_title: 'Playback and map options',
    live: 'Switch to live',
    live_title: 'Switch to live mode: current positions in real time',
    live_badge: 'LIVE',
    history: 'History',
    history_title: 'Switch back to the route history',
    msg_fill_range: 'Fill in both the start and end date and time',
    msg_bad_range: 'The start must be before the end',
    msg_loading: 'Loading history…',
    msg_load_error: 'Loading failed: {error}',
    msg_no_positions: 'No positions in this range (older history may already be purged by the recorder)',
    tag_no_position: 'no position yet',
    tag_stopped: 'stopped',
    tag_stopped_for: 'stopped {duration}',
    tag_stopped_over: 'stopped over {duration}',
    stop_duration: 'stopped {duration}',
    stop_duration_over: 'stopped over {duration}',
    stop_arrival: '(arrived {time})',
    editor_entities: 'Tracked entities (with location)',
    editor_range: 'Default time range',
    editor_range_hours: 'Last hours',
    editor_hours: 'Hours back from now',
    editor_start_at_end: 'Open at the end (current positions)',
    editor_live: 'Open in live mode (current positions in real time)',
    editor_advanced: 'Advanced',
    editor_stop_minutes: 'Minimum stop duration',
    editor_stop_radius: 'Stop radius',
    editor_max_accuracy: 'Ignore points with GPS accuracy worse than',
    editor_tile_url: 'Map tile URL',
    editor_tile_url_helper: 'Leave empty for OpenStreetMap',
    editor_tile_attribution: 'Map tile attribution (HTML)',
    editor_tile_referrer: 'Send the Home Assistant address (Referer) to the tile server',
    editor_tile_referrer_helper: 'Only for providers whose API key is restricted to your domain; OpenStreetMap gets it always',
    editor_dark_tiles: 'Darken the map in a dark theme',
    editor_note: 'Name and picture are taken from the entity. Color, name or picture can be changed in the YAML code editor.',
  },
  cs: {
    card_name: 'Přehrávač tras',
    card_description: 'Historie poloh na mapě s časovou osou a přehráváním',
    error_entities: 'Zadej „entities“: seznam entit device_tracker nebo person',
    entities_title: 'Výběr zobrazených entit',
    entities_all: 'Vše',
    entities_some: '{shown} z {total}',
    show_all: 'Zobrazit vše',
    hide_all: 'Skrýt vše',
    toggle: 'Zobrazit / skrýt',
    select: 'Vybrat na mapě',
    no_data: 'bez dat v úseku',
    stats: '{distance} · {stops}',
    stops: { one: '{n} zastávka', few: '{n} zastávky', many: '{n} zastávky', other: '{n} zastávek' },
    today: 'Dnes',
    yesterday: 'Včera',
    last_24h: '24 h',
    last_7d: '7 dní',
    prev_range: 'Předchozí den (nebo stejně dlouhé období)',
    next_range: 'Další den (nebo stejně dlouhé období)',
    load: 'Načíst',
    play_pause: 'Přehrát / pauza',
    timeline_title: 'Kdy se kdo pohyboval – klikni pro skok',
    speed_title: 'Rychlost přehrávání',
    speed_real: 'skutečná',
    skip_stops: 'přeskakovat stání',
    skip_stops_title: 'Když nikdo nejede, přeskočí na další jízdu',
    follow: 'sledovat',
    follow_title: 'Mapa drží značky uprostřed',
    routes: 'trasy',
    routes_title: 'Zobrazí čáry tras a zastávky; vypni, když chceš vidět jen pohyb značek',
    zones: 'zóny',
    zones_title: 'Zobrazí kruhy zón z Home Assistantu',
    passive_zones: 'pasivní zóny',
    passive_zones_title: 'Zobrazí i pasivní zóny (nemění stav osoby)',
    options: 'Možnosti',
    options_title: 'Možnosti přehrávání a mapy',
    live: 'Přepnout na živě',
    live_title: 'Přepnout na živý režim: aktuální polohy v reálném čase',
    live_badge: 'ŽIVĚ',
    history: 'Historie',
    history_title: 'Přepnout zpět na historii tras',
    msg_fill_range: 'Vyplň celé datum a čas „od“ i „do“',
    msg_bad_range: 'Začátek „od“ musí být dřív než konec „do“',
    msg_loading: 'Načítám historii…',
    msg_load_error: 'Chyba při načítání: {error}',
    msg_no_positions: 'V tomhle úseku nejsou žádné polohy (starší historii už mohl recorder smazat)',
    tag_no_position: 'zatím bez polohy',
    tag_stopped: 'stojí',
    tag_stopped_for: 'stojí {duration}',
    tag_stopped_over: 'stojí přes {duration}',
    stop_duration: 'stání {duration}',
    stop_duration_over: 'stání přes {duration}',
    stop_arrival: '(příjezd {time})',
    editor_entities: 'Sledované entity (polohy)',
    editor_range: 'Výchozí rozsah',
    editor_range_hours: 'Posledních pár hodin',
    editor_hours: 'Počet hodin zpět',
    editor_start_at_end: 'Otevřít na konci (aktuální polohy)',
    editor_live: 'Otevřít v živém režimu (aktuální polohy v reálném čase)',
    editor_advanced: 'Pokročilé',
    editor_stop_minutes: 'Nejkratší zastávka',
    editor_stop_radius: 'Okruh zastávky',
    editor_max_accuracy: 'Zahodit body s přesností GPS horší než',
    editor_tile_url: 'Adresa mapových dlaždic',
    editor_tile_url_helper: 'Prázdné = OpenStreetMap',
    editor_tile_attribution: 'Uvedení zdroje dlaždic (HTML)',
    editor_tile_referrer: 'Posílat serveru dlaždic adresu Home Assistantu (Referer)',
    editor_tile_referrer_helper: 'Jen pro poskytovatele s klíčem omezeným na doménu; OpenStreetMap ji dostává vždy',
    editor_dark_tiles: 'Ztmavit mapu v tmavém motivu',
    editor_note: 'Jméno a obrázek se berou z entity. Barvu, jméno nebo obrázek jde změnit v editoru kódu (YAML).',
  },
  nl: {
    card_name: 'Routespeler',
    card_description: 'Locatiegeschiedenis op een kaart met tijdlijn en afspelen',
    error_entities: 'Vul "entities" in: een lijst met device_tracker- of person-entiteiten',
    entities_title: 'Kies welke entiteiten getoond worden',
    entities_all: 'Alle',
    entities_some: '{shown} van {total}',
    show_all: 'Alles tonen',
    hide_all: 'Alles verbergen',
    toggle: 'Tonen / verbergen',
    select: 'Selecteren op de kaart',
    no_data: 'geen gegevens in deze periode',
    stats: '{distance} · {stops}',
    stops: { one: '{n} stop', other: '{n} stops' },
    today: 'Vandaag',
    yesterday: 'Gisteren',
    last_24h: '24 u',
    last_7d: '7 dagen',
    prev_range: 'Vorige dag (of een even lange periode)',
    next_range: 'Volgende dag (of een even lange periode)',
    load: 'Laden',
    play_pause: 'Afspelen / pauzeren',
    timeline_title: 'Wanneer iedereen onderweg was – klik om te springen',
    speed_title: 'Afspeelsnelheid',
    speed_real: 'echte tijd',
    skip_stops: 'stops overslaan',
    skip_stops_title: 'Als niemand beweegt, spring naar de volgende rit',
    follow: 'volgen',
    follow_title: 'Houd de markers in het midden van de kaart',
    routes: 'routes',
    routes_title: 'Toon de routelijnen en stops; zet uit om alleen de markers te zien bewegen',
    zones: 'zones',
    zones_title: 'Toon de zonecirkels uit Home Assistant',
    passive_zones: 'passieve zones',
    passive_zones_title: 'Toon ook de passieve zones (die veranderen de status van een persoon niet)',
    options: 'Opties',
    options_title: 'Opties voor afspelen en kaart',
    live: 'Naar live',
    live_title: 'Naar de live-modus: huidige posities in realtime',
    live_badge: 'LIVE',
    history: 'Geschiedenis',
    history_title: 'Terug naar de routegeschiedenis',
    msg_fill_range: 'Vul zowel de begin- als de einddatum en -tijd in',
    msg_bad_range: 'Het begin moet vóór het einde liggen',
    msg_loading: 'Geschiedenis laden…',
    msg_load_error: 'Laden mislukt: {error}',
    msg_no_positions: 'Geen posities in deze periode (oudere geschiedenis is mogelijk al door de recorder opgeschoond)',
    tag_no_position: 'nog geen positie',
    tag_stopped: 'staat stil',
    tag_stopped_for: 'staat {duration} stil',
    tag_stopped_over: 'staat al ruim {duration} stil',
    stop_duration: '{duration} stilgestaan',
    stop_duration_over: 'ruim {duration} stilgestaan',
    stop_arrival: '(aangekomen {time})',
    editor_entities: 'Gevolgde entiteiten (met locatie)',
    editor_range: 'Standaardperiode',
    editor_range_hours: 'Laatste uren',
    editor_hours: 'Aantal uren terug',
    editor_start_at_end: 'Openen aan het eind (huidige posities)',
    editor_live: 'Openen in live-modus (huidige posities in realtime)',
    editor_advanced: 'Geavanceerd',
    editor_stop_minutes: 'Minimale duur van een stop',
    editor_stop_radius: 'Straal van een stop',
    editor_max_accuracy: 'Punten negeren met een GPS-nauwkeurigheid slechter dan',
    editor_tile_url: 'URL van de kaarttegels',
    editor_tile_url_helper: 'Leeg laten voor OpenStreetMap',
    editor_tile_attribution: 'Bronvermelding van de kaarttegels (HTML)',
    editor_tile_referrer: 'Het Home Assistant-adres (Referer) meesturen naar de tegelserver',
    editor_tile_referrer_helper: 'Alleen voor aanbieders waarvan de API-sleutel aan je domein gekoppeld is; OpenStreetMap krijgt het altijd',
    editor_dark_tiles: 'Kaart donkerder maken in een donker thema',
    editor_note: 'Naam en afbeelding komen van de entiteit. Kleur, naam of afbeelding pas je aan in de YAML-code-editor.',
  },
};

const M_PER_MILE = 1609.344;

/** Picks the best supported language for an HA language code such as "cs" or "en-GB". */
function pickLanguage(code) {
  const base = String(code || 'en').toLowerCase().split(/[-_]/)[0];
  return Object.prototype.hasOwnProperty.call(STRINGS, base) ? base : 'en'; // Object.hasOwn is ES2022
}

/**
 * Locale for Intl formatters: `code` with "_" turned into "-" (en_US → en-US), or
 * `fallback` when it is still not a valid BCP 47 tag, so Intl never throws a RangeError.
 */
function validLocale(code, fallback) {
  if (typeof code !== 'string' || !code) return fallback;
  try {
    return Intl.getCanonicalLocales(code.replace(/_/g, '-'))[0] || fallback;
  } catch {
    return fallback;
  }
}

function fill(text, vars) {
  return text.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}

/**
 * Creates a localizer for the given HA state (or a bare language code when hass
 * is not available yet, e.g. in setConfig).
 */
export function createLocalizer(hassOrLang) {
  const hass = typeof hassOrLang === 'object' ? hassOrLang : null;
  const locale = (hass && hass.locale) || {};
  const langCode = locale.language || (hass && hass.language) || hassOrLang || document.documentElement.lang;
  const lang = pickLanguage(langCode);
  const strings = STRINGS[lang];
  // Number and date formatting use the exact HA locale (e.g. en-GB), texts the base language.
  const formatLocale = validLocale(langCode, lang);
  const hour12 = locale.time_format === '12' ? true : locale.time_format === '24' ? false : undefined;
  const imperial = !!(hass && hass.config && hass.config.unit_system && hass.config.unit_system.length === 'mi');
  const plurals = new Intl.PluralRules(formatLocale);

  const dateTimeFmt = new Intl.DateTimeFormat(formatLocale, {
    weekday: 'short', day: 'numeric', month: 'numeric', hour: 'numeric', minute: '2-digit', hour12,
  });
  const timeFmt = new Intl.DateTimeFormat(formatLocale, { hour: 'numeric', minute: '2-digit', hour12 });
  const numberFmt = new Intl.NumberFormat(formatLocale, { maximumFractionDigits: 1 });

  /** Translates a key; plural keys take `n` in vars. */
  function t(key, vars = {}) {
    let entry = strings[key] ?? STRINGS.en[key] ?? key;
    if (typeof entry === 'object') entry = entry[plurals.select(vars.n)] ?? entry.other;
    return fill(entry, vars);
  }

  return {
    lang,
    t,
    imperial,
    /** Date and time, e.g. "Fri 27/11, 9:05"; without the day when `withDay` is false. */
    dateTime: (ms, withDay = true) => (withDay ? dateTimeFmt : timeFmt).format(new Date(ms)),
    /** Distance in km or miles, e.g. "12.4 km". */
    distance: (meters) => (imperial
      ? `${numberFmt.format(meters / M_PER_MILE)} mi`
      : `${numberFmt.format(meters / 1000)} km`),
    /** Speed in km/h or mph, e.g. "54 km/h". */
    speed: (mps) => (imperial ? `${Math.round(mps * 3600 / M_PER_MILE)} mph` : `${Math.round(mps * 3.6)} km/h`),
    /** Playback speed label, e.g. "5 min/s". */
    playbackSpeed: (v) => (v === 1 ? t('speed_real')
      : v < 60 ? `${v} s/s` : v < 3600 ? `${v / 60} min/s` : `${v / 3600} h/s`),
  };
}

/** Duration such as "45 min", "2 h 5 min" or "3 d 4 h" (the units read the same in all supported languages). */
export function formatDuration(seconds) {
  const m = Math.round(seconds / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), rm = m % 60;
  if (h < 24) return rm ? `${h} h ${rm} min` : `${h} h`;
  const d = Math.floor(h / 24), rh = h % 24;
  return rh ? `${d} d ${rh} h` : `${d} d`;
}
