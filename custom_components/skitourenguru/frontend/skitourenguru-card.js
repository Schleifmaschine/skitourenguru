/*
 * Skitourenguru – Übersicht der gespeicherten Skitouren für das Dashboard.
 *
 * type: custom:skitourenguru-card
 * title: Skitouren          (optional)
 * tours: [<Gerät>, …]       (optional; ohne Angabe alle Touren der Integration)
 * sort: risk | name | config
 * expanded: true            (Details aufgeklappt)
 * show_history: true        (Verlauf des Risikos)
 * history_days: 14
 * show_typical: true        (Risiko bei typischen Bulletins)
 *
 * Alle Werte kommen aus den Sensoren der Integration; die Karte lädt selbst nichts
 * aus dem Internet. Nur der Verlauf wird über die History von Home Assistant geholt.
 */

const VERSION = "0.3.0";
const DOMAIN = "skitourenguru";
const ICON_URL = `/${DOMAIN}/icon.png`;

const RISK_COLORS = { low: "#43a047", elevated: "#fb8c00", high: "#e53935" };
// Farben der europäischen Gefahrenskala (EAWS)
const DANGER_COLORS = { 1: "#ccff66", 2: "#ffff00", 3: "#ff9900", 4: "#ff0000", 5: "#9c0000" };
const ASPECTS_DE = ["N", "NNO", "NO", "ONO", "O", "OSO", "SO", "SSO", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
const ASPECTS_EN = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
// Die zehn typischen Bulletins: Gefahrenstufe je Spalte (Reihenfolge wie in den Daten)
const TYPICAL_LEVELS = [1, 2, 2, 2, 3, 3, 3, 3, 4, 4];
const PROBLEM_ICONS = {
  Neuschnee: "mdi:weather-snowy-heavy",
  Triebschnee: "mdi:weather-windy",
  Altschnee: "mdi:layers-triple-outline",
  Nassschnee: "mdi:water-outline",
  Gleitschnee: "mdi:arrow-bottom-right-bold-box-outline",
  Wechten: "mdi:wave",
  "Günstige Situation": "mdi:check-circle-outline",
  "Kein ausgeprägtes Lawinenproblem": "mdi:check-circle-outline",
};
const TOUR_KEYS = ["risk", "risk_level", "snow_depth", "snow_coverage", "danger_level", "cruxes", "difficulty"];

const TEXTS = {
  de: {
    title: "Skitouren",
    low: "Niedrig",
    elevated: "Erhöht",
    high: "Hoch",
    unknown: "Unbekannt",
    risk: "Lawinenrisiko",
    valid_until: "Gültig bis",
    expired: "Bewertung abgelaufen",
    invalid: "Keine gültige Bewertung",
    expired_hint: "Skitourenguru rechnet gerade neu.",
    invalid_hint: "Für diese Zeit gibt es kein gültiges Bulletin.",
    evening: "Abendbulletin",
    morning: "Morgenbulletin",
    from: "von",
    gain: "Aufstieg",
    length: "Länge",
    time: "Aufstiegszeit",
    difficulty: "Schwierigkeit",
    popularity: "Beliebtheit",
    snow: "Schnee Ø",
    coverage: "Schneebedeckt",
    measured: "Schnee gemessen",
    bulletin: "Lawinenbulletin",
    level: "Stufe",
    levels: { 1: "Gering", 2: "Mäßig", 3: "Erheblich", 4: "Groß", 5: "Sehr groß" },
    core: "Kernzone",
    above: "über",
    below: "unter",
    all_aspects: "alle Expositionen",
    aspects: "Expositionen",
    elsewhere: "sonst",
    same_everywhere: "in allen Höhen und Expositionen",
    core_part: (hm, pct) => `${hm} Hm der Tour (${pct} %) liegen in der Kernzone`,
    core_none_below: "Die Tour bleibt unterhalb der Kernzone",
    core_none_above: "Die Tour liegt oberhalb der Kernzone",
    core_all: "Die ganze Tour liegt in der Höhe der Kernzone",
    core_aspect_hint: "nur in den markierten Expositionen",
    problems: "Lawinenprobleme",
    typical: "Risiko dieser Tour bei typischen Bulletins",
    current: "aktuell",
    history: "Verlauf",
    days: "Tage",
    today: "heute",
    no_history: "Noch kein Verlauf",
    open: "Auf Skitourenguru öffnen",
    warning_service: "Lawinenwarndienst",
    assessed: "bewertet",
    no_tours: "Keine Touren gefunden. Touren fügst du in der Integration Skitourenguru über „Tour hinzufügen“ hinzu.",
    disclaimer: "Ergänzende Planungshilfe. Ersetzt weder das Lawinenbulletin noch die Beurteilung vor Ort.",
    schematic: "schematisch",
    profile: "Höhenprofil der Route",
    details: "Details",
    cruxes: "Schlüsselstellen",
    crux_count: (n) => (n === 1 ? "1 Schlüsselstelle" : `${n} Schlüsselstellen`),
    crux_classes: { 1: "Lawinengelände", 2: "Typisches Lawinengelände", 3: "Sehr typisches Lawinengelände" },
    crux_after: "nach",
    crux_in_core: "in der Kernzone",
    crux_core_height: "auf Höhe der Kernzone",
    crux_none: "Skitourenguru markiert auf dieser Route keine Schlüsselstellen.",
    crux_hint: "Nur nach dem Gelände bestimmt. Vor jeder Schlüsselstelle den Einzelhang beurteilen.",
    ski_depot: "Skidepot",
    // Formular
    label_title: "Titel",
    label_tours: "Touren (leer = alle)",
    label_sort: "Sortierung",
    label_expanded: "Details aufgeklappt",
    label_show_history: "Verlauf anzeigen",
    label_history_days: "Verlauf (Tage)",
    label_show_typical: "Typische Bulletins anzeigen",
    sort_risk: "Nach Risiko",
    sort_name: "Nach Name",
    sort_config: "Wie ausgewählt",
  },
  en: {
    title: "Ski tours",
    low: "Low",
    elevated: "Elevated",
    high: "High",
    unknown: "Unknown",
    risk: "Avalanche risk",
    valid_until: "Valid until",
    expired: "Rating expired",
    invalid: "No valid rating",
    expired_hint: "Skitourenguru is recalculating.",
    invalid_hint: "There is no valid bulletin for this time.",
    evening: "evening bulletin",
    morning: "morning bulletin",
    from: "from",
    gain: "Ascent",
    length: "Length",
    time: "Ascent time",
    difficulty: "Difficulty",
    popularity: "Popularity",
    snow: "Snow avg.",
    coverage: "Snow covered",
    measured: "Snow measured",
    bulletin: "Avalanche bulletin",
    level: "Level",
    levels: { 1: "Low", 2: "Moderate", 3: "Considerable", 4: "High", 5: "Very high" },
    core: "Core zone",
    above: "above",
    below: "below",
    all_aspects: "all aspects",
    aspects: "Aspects",
    elsewhere: "elsewhere",
    same_everywhere: "at all elevations and aspects",
    core_part: (hm, pct) => `${hm} m of the ascent (${pct} %) are in the core zone`,
    core_none_below: "The tour stays below the core zone",
    core_none_above: "The tour is above the core zone",
    core_all: "The whole tour is within the core zone elevation",
    core_aspect_hint: "only on the marked aspects",
    problems: "Avalanche problems",
    typical: "Risk of this tour for typical bulletins",
    current: "now",
    history: "History",
    days: "days",
    today: "today",
    no_history: "No history yet",
    open: "Open on Skitourenguru",
    warning_service: "Warning service",
    assessed: "assessed",
    no_tours: "No tours found. Add tours in the Skitourenguru integration with “Add tour”.",
    disclaimer: "A planning aid only. It does not replace the avalanche bulletin or your own assessment on site.",
    schematic: "schematic",
    profile: "Elevation profile of the route",
    details: "Details",
    cruxes: "Cruxes",
    crux_count: (n) => (n === 1 ? "1 crux" : `${n} cruxes`),
    crux_classes: { 1: "Avalanche terrain", 2: "Typical avalanche terrain", 3: "Very typical avalanche terrain" },
    crux_after: "after",
    crux_in_core: "in the core zone",
    crux_core_height: "at core zone elevation",
    crux_none: "Skitourenguru marks no cruxes on this route.",
    crux_hint: "Based on terrain only. Assess the individual slope before each crux.",
    ski_depot: "Ski depot",
    label_title: "Title",
    label_tours: "Tours (empty = all)",
    label_sort: "Sort order",
    label_expanded: "Show details",
    label_show_history: "Show history",
    label_history_days: "History (days)",
    label_show_typical: "Show typical bulletins",
    sort_risk: "By risk",
    sort_name: "By name",
    sort_config: "As selected",
  },
};

const DEFAULTS = {
  sort: "risk",
  expanded: true,
  show_history: true,
  history_days: 14,
  show_typical: true,
};

// --- Hilfen -------------------------------------------------------------------

const esc = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const num = (value) => {
  const n = typeof value === "number" ? value : parseFloat(value);
  return Number.isFinite(n) ? n : null;
};

const riskLevel = (risk) => (risk === null ? null : risk < 1 ? "low" : risk < 2 ? "elevated" : "high");

const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));

/** Lesbare Textfarbe auf einer Hintergrundfarbe */
const textOn = (hex) => {
  const c = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? "#1b1b1b" : "#ffffff";
};

class SkitourenguruCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._config = null;
    this._hass = null;
    this._signature = null;
    this._expanded = new Map(); // Gerät -> aufgeklappt
    this._history = new Map(); // Entität -> [{t, v}]
    this._historyKey = null;
    this._historyBusy = false;
  }

  // --- Lovelace -------------------------------------------------------------

  static getStubConfig() {
    return {};
  }

  static getConfigForm() {
    const texts = (hass) => TEXTS[((hass && hass.language) || "de").split("-")[0]] || TEXTS.en;
    return {
      schema: [
        { name: "title", selector: { text: {} } },
        { name: "tours", selector: { device: { integration: DOMAIN, multiple: true } } },
        {
          name: "sort",
          selector: {
            select: {
              mode: "dropdown",
              options: ["risk", "name", "config"].map((value) => ({ value, label: TEXTS.de[`sort_${value}`] })),
            },
          },
        },
        { name: "expanded", default: true, selector: { boolean: {} } },
        { name: "show_typical", default: true, selector: { boolean: {} } },
        { name: "show_history", default: true, selector: { boolean: {} } },
        { name: "history_days", default: 14, selector: { number: { min: 2, max: 60, mode: "box" } } },
      ],
      computeLabel: (schema, hass) => texts(hass)[`label_${schema.name}`] || schema.name,
    };
  }

  setConfig(config) {
    if (config.sort !== undefined && !["risk", "name", "config"].includes(config.sort)) {
      throw new Error("sort: risk, name oder config");
    }
    if (config.tours !== undefined && !Array.isArray(config.tours)) {
      throw new Error("tours: Liste von Geräten");
    }
    this._config = { ...DEFAULTS, ...config };
    this._expanded.clear();
    this._signature = null;
    this._historyKey = null;
    if (this._hass) this._update();
  }

  set hass(hass) {
    this._hass = hass;
    if (this._config) this._update();
  }

  getCardSize() {
    return 3 + this._tourCount() * (this._config && this._config.expanded ? 9 : 2);
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6 };
  }

  // --- Daten ----------------------------------------------------------------

  _t(key) {
    const lang = ((this._hass && this._hass.language) || "de").split("-")[0];
    const texts = TEXTS[lang] || TEXTS.en;
    return texts[key] ?? TEXTS.en[key] ?? key;
  }

  get _lang() {
    return (this._hass && (this._hass.locale?.language || this._hass.language)) || "de";
  }

  /** Schlüssel eines Sensors: aus dem Entitätsregister, sonst an den Attributen erkannt */
  _key(entityId, entry) {
    if (entry.translation_key) return entry.translation_key;
    const state = this._hass.states[entityId];
    if (!state) return null;
    const a = state.attributes;
    if ("typical_ratings" in a || "assessment" in a) return "risk";
    if ("profile" in a || "cruxes" in a || "track_length" in a) return "cruxes";
    if ("level_core" in a || "region" in a) return "danger_level";
    if ("coverage" in a) return "snow_depth";
    if (a.unit_of_measurement === "%") return "snow_coverage";
    if (Array.isArray(a.options) && a.options.includes("elevated")) return "risk_level";
    if (Array.isArray(a.options) && a.options.includes("expired")) return "status";
    if (a.device_class === "timestamp") return "bulletin" in a ? "valid_to" : "calculated";
    return "difficulty";
  }

  /** Touren (Geräte mit Risiko-Sensor) und das Gerät mit dem Datenstand */
  _collect() {
    const hass = this._hass;
    const devices = new Map();
    for (const [entityId, entry] of Object.entries(hass.entities || {})) {
      if (entry.platform !== DOMAIN || !entry.device_id) continue;
      const key = this._key(entityId, entry);
      if (!key) continue;
      if (!devices.has(entry.device_id)) devices.set(entry.device_id, {});
      devices.get(entry.device_id)[key] = entityId;
    }
    let hub = null;
    let tours = [];
    for (const [deviceId, entities] of devices) {
      if (entities.status || entities.valid_to) hub = entities;
      if (entities.risk) tours.push({ deviceId, entities });
    }
    const wanted = this._config.tours;
    if (Array.isArray(wanted) && wanted.length) {
      tours = tours.filter((tour) => wanted.includes(tour.deviceId));
      if (this._config.sort === "config") {
        tours.sort((a, b) => wanted.indexOf(a.deviceId) - wanted.indexOf(b.deviceId));
      }
    }
    tours = tours.map((tour) => this._tourData(tour));
    if (this._config.sort === "name") {
      tours.sort((a, b) => a.name.localeCompare(b.name, this._lang));
    } else if (this._config.sort === "risk") {
      tours.sort((a, b) => (a.risk ?? 99) - (b.risk ?? 99) || a.name.localeCompare(b.name, this._lang));
    }
    return { hub, tours };
  }

  _tourData({ deviceId, entities }) {
    const hass = this._hass;
    const st = (key) => (entities[key] ? hass.states[entities[key]] : undefined);
    const riskState = st("risk");
    const a = (riskState && riskState.attributes) || {};
    const device = (hass.devices || {})[deviceId] || {};
    const region = st("danger_level");
    const snow = st("snow_depth");
    const coverage = st("snow_coverage");
    const terrain = st("cruxes");
    const risk = riskState ? num(riskState.state) : null;
    return {
      deviceId,
      entities,
      name: a.summit || device.name_by_user || device.name || entities.risk,
      deviceName: device.name_by_user || device.name,
      risk,
      level: riskLevel(risk),
      available: Boolean(riskState) && riskState.state !== "unavailable",
      attrs: a,
      region: region && {
        level: num(region.state),
        ...region.attributes,
      },
      snow: snow && { depth: num(snow.state), ...snow.attributes },
      coverage: coverage ? num(coverage.state) : num(snow && snow.attributes.coverage),
      terrain: terrain && Array.isArray(terrain.attributes.cruxes)
        ? {
            cruxes: terrain.attributes.cruxes,
            skiDepot: terrain.attributes.ski_depot || null,
            length: num(terrain.attributes.track_length),
            profile: Array.isArray(terrain.attributes.profile) ? terrain.attributes.profile : null,
          }
        : null,
    };
  }

  _tourCount() {
    if (!this._hass || !this._config) return 1;
    try {
      return Math.max(1, this._collect().tours.length);
    } catch (err) {
      return 1;
    }
  }

  // --- Aktualisieren --------------------------------------------------------

  _update() {
    const { hub, tours } = this._collect();
    const hass = this._hass;
    const ids = [
      ...(hub ? Object.values(hub) : []),
      ...tours.flatMap((tour) => Object.values(tour.entities)),
    ];
    const signature = JSON.stringify([
      this._config,
      hass.language,
      hass.themes && hass.themes.darkMode,
      ids.map((id) => (hass.states[id] ? hass.states[id].last_updated : "-")),
      [...this._expanded],
      this._historyKey,
      this._history.size,
    ]);
    if (signature === this._signature) return;
    this._signature = signature;
    this._render(hub, tours);
    if (this._config.show_history) this._loadHistory(tours);
  }

  async _loadHistory(tours) {
    const hass = this._hass;
    if (!hass.callWS || this._historyBusy) return;
    const ids = tours.map((tour) => tour.entities.risk).filter(Boolean);
    if (!ids.length) return;
    const days = clamp(num(this._config.history_days) || 14, 2, 60);
    // Neu laden, wenn sich ein Risiko ändert, spätestens nach einer Stunde
    const key = JSON.stringify([
      ids,
      days,
      ids.map((id) => hass.states[id] && hass.states[id].last_changed),
      Math.floor(Date.now() / 3600000),
    ]);
    if (key === this._historyKey) return;
    this._historyBusy = true;
    const end = new Date();
    const start = new Date(end.getTime() - days * 86400000);
    try {
      const result = await hass.callWS({
        type: "history/history_during_period",
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        entity_ids: ids,
        minimal_response: true,
        no_attributes: true,
        significant_changes_only: false,
      });
      this._history.clear();
      for (const id of ids) {
        const rows = (result && result[id]) || [];
        this._history.set(
          id,
          rows
            .map((row) => {
              const time = row.lu ?? row.lc ?? row.last_updated ?? row.last_changed;
              const t = typeof time === "number" ? time * 1000 : Date.parse(time);
              return { t, v: num(row.s ?? row.state) };
            })
            .filter((p) => Number.isFinite(p.t)),
        );
      }
      this._history.start = start.getTime();
      this._history.end = end.getTime();
    } catch (err) {
      // Ohne Verlauf bleibt der Rest der Karte nutzbar
      this._history.clear();
      this._history.error = true;
    } finally {
      this._historyBusy = false;
      this._historyKey = key;
      this._signature = null;
      this._update();
    }
  }

  // --- Zeichnen -------------------------------------------------------------

  _render(hub, tours) {
    const root = this.shadowRoot;
    const title = this._config.title ?? this._t("title");
    const body = tours.length
      ? tours.map((tour, i) => this._renderTour(tour, i)).join("")
      : `<div class="empty">${esc(this._t("no_tours"))}</div>`;
    root.innerHTML = `
      <style>${STYLES}</style>
      <ha-card>
        <div class="head">
          <div class="title">
            <img class="logo" src="${ICON_URL}" alt="" />
            <span>${esc(title)}</span>
          </div>
          ${this._renderStatus(hub)}
        </div>
        ${body}
        <div class="disclaimer">${esc(this._t("disclaimer"))} Daten: Skitourenguru.</div>
      </ha-card>`;
    root.querySelectorAll("[data-more-info]").forEach((el) =>
      el.addEventListener("click", (event) => {
        event.stopPropagation();
        this._moreInfo(el.dataset.moreInfo);
      }),
    );
    root.querySelectorAll("a").forEach((el) => el.addEventListener("click", (event) => event.stopPropagation()));
    root.querySelectorAll("[data-toggle]").forEach((el) =>
      el.addEventListener("click", () => {
        const id = el.dataset.toggle;
        const now = this._isExpanded(id);
        this._expanded.set(id, !now);
        this._signature = null;
        this._update();
      }),
    );
  }

  _isExpanded(deviceId) {
    return this._expanded.has(deviceId) ? this._expanded.get(deviceId) : Boolean(this._config.expanded);
  }

  _moreInfo(entityId) {
    if (!entityId) return;
    const event = new Event("hass-more-info", { bubbles: true, composed: true });
    event.detail = { entityId };
    this.dispatchEvent(event);
  }

  _formatTime(value, withDay = true) {
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    const options = { hour: "2-digit", minute: "2-digit" };
    if (withDay) Object.assign(options, { weekday: "short", day: "numeric", month: "numeric" });
    const tz = this._hass.config && this._hass.config.time_zone;
    try {
      return new Intl.DateTimeFormat(this._lang, { ...options, timeZone: tz }).format(date);
    } catch (err) {
      return new Intl.DateTimeFormat(this._lang, options).format(date);
    }
  }

  _number(value, digits = 0) {
    return Number(value).toLocaleString(this._lang, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  }

  _renderStatus(hub) {
    if (!hub) return "";
    const status = hub.status && this._hass.states[hub.status];
    const validTo = hub.valid_to && this._hass.states[hub.valid_to];
    const state = status ? status.state : "valid";
    const bulletin = (validTo && validTo.attributes.bulletin) || "";
    const kind = /_EV_/.test(bulletin) ? this._t("evening") : /_MO_/.test(bulletin) ? this._t("morning") : "";
    let text;
    let cls;
    if (state === "valid" && validTo && !["unknown", "unavailable"].includes(validTo.state)) {
      text = `${this._t("valid_until")} ${this._formatTime(validTo.state)}`;
      cls = "ok";
    } else if (state === "expired") {
      text = this._t("expired");
      cls = "warn";
    } else {
      text = this._t("invalid");
      cls = "off";
    }
    return `
      <div class="status ${cls}" data-more-info="${esc(hub.valid_to || hub.status)}" title="${esc(bulletin)}">
        <span class="dot"></span>
        <span>${esc(text)}${kind ? ` · <span class="muted">${esc(kind)}</span>` : ""}</span>
      </div>`;
  }

  _renderTour(tour, index) {
    const a = tour.attrs;
    const expanded = this._isExpanded(tour.deviceId);
    const color = tour.level ? RISK_COLORS[tour.level] : "var(--disabled-text-color, #9e9e9e)";
    const label = tour.level ? this._t(tour.level) : this._t("unknown");
    const value = tour.risk === null ? "–" : this._number(tour.risk, 2);
    const statusHint =
      a.status === "expired" ? this._t("expired_hint") : a.status === "invalid" ? this._t("invalid_hint") : "";
    const sub = [
      a.start ? `${this._t("from")} ${esc(a.start)}${a.start_elevation ? ` · ${this._number(a.start_elevation)} m` : ""}` : "",
      a.route_type ? esc(a.route_type) : "",
    ]
      .filter(Boolean)
      .join(" · ");

    const head = `
      <div class="tour-head" data-toggle="${esc(tour.deviceId)}">
        <div class="badge" style="background:${color};color:${tour.level ? textOn(color) : "#fff"}"
             data-more-info="${esc(tour.entities.risk)}">
          <div class="badge-value">${value}</div>
          <div class="badge-label">${esc(label)}</div>
        </div>
        <div class="tour-name">
          <div class="summit">
            <span class="name" data-more-info="${esc(tour.entities.risk)}">${esc(tour.name)}</span>
            ${a.summit_elevation ? `<span class="ele">${this._number(a.summit_elevation)} m</span>` : ""}
          </div>
          <div class="sub">${sub}</div>
          ${this._renderGauge(tour)}
        </div>
        <div class="actions">
          ${a.url ? `<a class="icon-btn" href="${esc(a.url)}" target="_blank" rel="noopener noreferrer"
               title="${esc(this._t("open"))}"><ha-icon icon="mdi:open-in-new"></ha-icon></a>` : ""}
          <ha-icon class="chevron ${expanded ? "open" : ""}" icon="mdi:chevron-down"></ha-icon>
        </div>
      </div>`;

    const chips = this._renderChips(tour, !expanded);
    if (!expanded) {
      return `<section class="tour">${head}${chips}</section>`;
    }
    return `
      <section class="tour">
        ${head}
        ${statusHint ? `<div class="hint"><ha-icon icon="mdi:timer-sand"></ha-icon>${esc(statusHint)}</div>` : ""}
        ${chips}
        <div class="grid2">
          ${this._renderBulletin(tour, index)}
          <div class="side">
            ${this._renderFacts(tour)}
            ${this._renderCruxes(tour)}
          </div>
        </div>
        <div class="charts">
          ${this._config.show_typical && a.typical_ratings ? this._renderTypical(tour) : ""}
          ${this._config.show_history ? this._renderHistory(tour) : ""}
        </div>
      </section>`;
  }

  _renderGauge(tour) {
    const pos = tour.risk === null ? null : clamp(tour.risk / 3, 0, 1) * 100;
    return `
      <div class="gauge" title="${esc(this._t("risk"))} 0–3">
        <div class="seg low"></div><div class="seg elevated"></div><div class="seg high"></div>
        ${pos === null ? "" : `<div class="marker" style="left:${pos}%"></div>`}
      </div>`;
  }

  _renderChips(tour, summary = false) {
    const a = tour.attrs;
    const chips = [];
    if (summary) {
      const r = tour.region;
      if (r && r.level) {
        chips.push([null, `${this._t("level")} ${r.level} · ${this._t("levels")[r.level]}`, "", DANGER_COLORS[r.level]]);
      }
      if (num(a.elevation_gain) !== null) chips.push(["mdi:arrow-top-right", `${this._number(a.elevation_gain)} Hm`, ""]);
      if (tour.snow && tour.snow.depth !== null) chips.push(["mdi:snowflake", `${this._number(tour.snow.depth)} cm`, ""]);
      const n = tour.terrain ? tour.terrain.cruxes.length : 0;
      if (n) chips.push(["mdi:target", this._t("crux_count")(n), "crux"]);
    }
    if (a.assessment) chips.push(["mdi:swap-vertical", `${a.assessment} ${this._t("assessed")}`, ""]);
    if (a.wildlife) chips.push(["mdi:paw", a.wildlife, "wild"]);
    if (!chips.length) return "";
    return `<div class="chips">${chips
      .map(([icon, text, cls, swatch]) => `<span class="chip ${cls}">${
        swatch ? `<span class="swatch" style="background:${swatch}"></span>` : `<ha-icon icon="${icon}"></ha-icon>`
      }${esc(text)}</span>`)
      .join("")}</div>`;
  }

  _renderFacts(tour) {
    const a = tour.attrs;
    const facts = [];
    if (num(a.elevation_gain) !== null) facts.push(["mdi:arrow-top-right", `${this._number(a.elevation_gain)} Hm`, this._t("gain")]);
    if (num(a.length) !== null) facts.push(["mdi:map-marker-distance", `${this._number(a.length / 1000, 1)} km`, this._t("length")]);
    if (num(a.ascent_time) !== null) {
      const minutes = Math.round(a.ascent_time * 60);
      facts.push(["mdi:timer-outline", `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")} h`, this._t("time")]);
    }
    if (a.difficulty) {
      const match = /^(.*?)\s*\((.*)\)$/.exec(a.difficulty);
      facts.push([
        "mdi:signal-cellular-2",
        match ? match[1] : a.difficulty,
        match ? `${this._t("difficulty")} · ${match[2]}` : this._t("difficulty"),
      ]);
    }
    if (a.popularity) facts.push(["mdi:account-group-outline", a.popularity, this._t("popularity")]);
    const snow = tour.snow;
    if (snow && snow.depth !== null) {
      const range = num(snow.minimum) !== null && num(snow.maximum) !== null ? ` (${snow.minimum}–${snow.maximum})` : "";
      facts.push(["mdi:snowflake", `${this._number(snow.depth)} cm`, `${this._t("snow")}${range}`, snow.measured]);
    }
    if (tour.coverage !== null) facts.push(["mdi:texture-box", `${this._number(tour.coverage)} %`, this._t("coverage"), null, tour.coverage]);
    return `
      <div class="facts">
        ${facts
          .map(([icon, value, label, measured, bar]) => `
            <div class="fact" ${measured ? `title="${esc(this._t("measured"))}: ${esc(this._formatTime(measured))}"` : ""}>
              <ha-icon icon="${icon}"></ha-icon>
              <div>
                <div class="fact-value">${esc(value)}</div>
                <div class="fact-label">${esc(label)}</div>
                ${bar !== undefined && bar !== null ? `<div class="mini-bar"><div style="width:${clamp(bar, 0, 100)}%"></div></div>` : ""}
              </div>
            </div>`)
          .join("")}
      </div>`;
  }

  _renderBulletin(tour, index) {
    const r = tour.region;
    if (!r) return "<div></div>";
    const valid = r.level !== null;
    const core = num(r.level_core) ?? r.level;
    const outside = num(r.level_outside) ?? r.level;
    const levelName = (level) => (level ? this._t("levels")[level] || "" : this._t("unknown"));
    const coreFrom = num(r.core_from);
    const coreTo = num(r.core_to);
    const aspectsAll = !r.core_aspects || r.core_aspects === "alle";
    const aspects = aspectsAll ? [] : String(r.core_aspects).split(/,\s*/);
    const lang = this._lang.startsWith("de") ? "de" : "en";
    const aspectText = aspectsAll
      ? this._t("all_aspects")
      : aspects.map((asp) => (lang === "de" ? asp : ASPECTS_EN[ASPECTS_DE.indexOf(asp)] || asp)).join(", ");

    let zone = "";
    if (valid && core && outside && core !== outside) {
      const range = [
        coreFrom !== null ? `${this._t("above")} ${this._number(coreFrom)} m` : "",
        coreTo !== null ? `${this._t("below")} ${this._number(coreTo)} m` : "",
      ].filter(Boolean).join(", ");
      zone = `
        <div class="zone-row">
          <span class="lvl" style="background:${DANGER_COLORS[core]};color:${textOn(DANGER_COLORS[core])}">${core}</span>
          <span><b>${esc(this._t("core"))}</b>${range ? ` ${esc(range)}` : ""} · ${esc(aspectText)}</span>
        </div>
        <div class="zone-row">
          <span class="lvl" style="background:${DANGER_COLORS[outside]};color:${textOn(DANGER_COLORS[outside])}">${outside}</span>
          <span>${esc(this._t("elsewhere"))}</span>
        </div>`;
    } else if (valid) {
      zone = `<div class="zone-row muted">${esc(this._t("same_everywhere"))}</div>`;
    }

    const problems = r.problems
      ? `<div class="problems">${String(r.problems)
          .split(/,\s*/)
          .map((p) => `<span class="chip"><ha-icon icon="${PROBLEM_ICONS[p] || "mdi:alert-outline"}"></ha-icon>${esc(p)}</span>`)
          .join("")}</div>`
      : "";

    const level = valid ? r.level : null;
    const levelColor = level ? DANGER_COLORS[level] : "var(--disabled-text-color, #9e9e9e)";
    return `
      <div class="bulletin">
        <div class="bulletin-head" data-more-info="${esc(tour.entities.danger_level)}">
          <span class="lvl big" style="background:${levelColor};color:${level ? textOn(levelColor) : "#fff"}">${level || "?"}</span>
          <div>
            <div class="bulletin-title">${esc(levelName(level))}${r.region ? ` <span class="muted">· ${esc(r.region)}</span>` : ""}</div>
            <div class="fact-label">${esc(this._t("bulletin"))}${r.published ? ` · ${esc(this._formatTime(r.published))}` : ""}</div>
          </div>
        </div>
        <div class="terrain">
          ${this._renderMountain(tour, index, { valid, core, outside, coreFrom, coreTo, aspectsAll })}
          ${valid && !aspectsAll && core !== outside ? this._renderRose(aspects, core, outside) : ""}
        </div>
        <div class="core-text">${esc(this._coreText(tour, { valid, core, outside, coreFrom, coreTo, aspectsAll }))}</div>
        ${zone}
        ${problems}
        ${r.summary ? `<div class="summary">${esc(r.summary)}</div>` : ""}
        ${r.url ? `<a class="link" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">
            <ha-icon icon="mdi:open-in-new"></ha-icon>${esc(this._t("warning_service"))}</a>` : ""}
      </div>`;
  }

  _coreText(tour, zone) {
    const a = tour.attrs;
    const start = num(a.start_elevation);
    const top = num(a.summit_elevation);
    if (!zone.valid || start === null || top === null || top <= start) return "";
    if (!zone.core || zone.core === zone.outside || (zone.coreFrom === null && zone.coreTo === null)) return "";
    const lo = Math.max(start, zone.coreFrom ?? -Infinity);
    const hi = Math.min(top, zone.coreTo ?? Infinity);
    const hint = zone.aspectsAll ? "" : ` (${this._t("core_aspect_hint")})`;
    if (hi <= lo) {
      return (zone.coreFrom !== null && top <= zone.coreFrom ? this._t("core_none_below") : this._t("core_none_above")) + ".";
    }
    if (lo <= start && hi >= top) return `${this._t("core_all")}${hint}.`;
    const hm = Math.round(hi - lo);
    const pct = Math.round((100 * (hi - lo)) / (top - start));
    return `${this._t("core_part")(this._number(hm), pct)}${hint}.`;
  }

  /** Berg von der Starthöhe zum Gipfel, gefärbt nach Gefahrenstufe je Höhe.
   *  Mit Höhenprofil ist der Aufstieg die echte Route, sonst schematisch. */
  _renderMountain(tour, index, zone) {
    const a = tour.attrs;
    const start = num(a.start_elevation);
    const top = num(a.summit_elevation);
    if (start === null || top === null || top <= start) return "";
    const terrain = tour.terrain;
    const profile = terrain && terrain.profile && terrain.profile.length > 2 ? terrain.profile : null;
    const length = profile ? num(profile[profile.length - 1][0]) : null;
    const real = Boolean(profile && length);
    const W = 320;
    const H = 120;
    const eles = real ? profile.map((p) => num(p[1])).filter((e) => e !== null) : [];
    const low = Math.min(start, ...eles);
    const peak = Math.max(top, ...eles);
    const span = peak - low;
    const lo = low - span * 0.22;
    const hi = peak + span * 0.2;
    const y = (ele) => H - ((ele - lo) / (hi - lo)) * H;
    const xs = W * 0.7;
    const xAt = (distance) => (clamp(distance / length, 0, 1) * xs);
    const seed = (parseInt(String(a.url || "").replace(/\D/g, ""), 10) || 7) % 97;
    const pts = [];
    if (real) {
      for (const [d, e] of profile) {
        if (num(d) !== null && num(e) !== null) pts.push([xAt(d), y(e)]);
      }
    } else {
      // Grat: stetig ansteigend mit kleinen Absätzen
      for (let i = 0; i <= 40; i++) {
        const u = i / 40;
        const bump = Math.sin(u * Math.PI * 3 + seed) * 0.035 * Math.sin(u * Math.PI);
        const ele = start + span * clamp(Math.pow(u, 1.25) + bump, 0, 1);
        pts.push([u * xs, y(ele)]);
      }
    }
    const ascent = pts.length;
    const summitY = pts[ascent - 1][1];
    const summitEle = real ? eles[eles.length - 1] : top;
    // Abstieg auf der anderen Seite, nur angedeutet
    for (let i = 1; i <= 16; i++) {
      const u = i / 16;
      const ele = summitEle - span * 0.6 * Math.pow(u, 0.85) + Math.sin(u * Math.PI * 2 + seed) * span * 0.02;
      pts.push([xs + u * (W - xs), y(ele)]);
    }
    const ridge = pts.map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(1)},${py.toFixed(1)}`).join("");
    const shape = `${ridge}L${W},${H}L0,${H}Z`;
    const route = pts.slice(0, ascent).map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(1)},${(py - 5).toFixed(1)}`).join("");
    const id = `m${index}`;
    const grey = "var(--secondary-background-color, #e0e0e0)";
    const outsideColor = zone.valid && zone.outside ? DANGER_COLORS[zone.outside] : grey;
    const coreColor = zone.valid && zone.core ? DANGER_COLORS[zone.core] : grey;
    let coreLayer = "";
    let lines = "";
    if (zone.valid && zone.core && zone.core !== zone.outside && (zone.coreFrom !== null || zone.coreTo !== null)) {
      const yTop = zone.coreTo !== null ? clamp(y(zone.coreTo), 0, H) : 0;
      const yBottom = zone.coreFrom !== null ? clamp(y(zone.coreFrom), 0, H) : H;
      const fill = zone.aspectsAll ? coreColor : `url(#${id}-hatch)`;
      coreLayer = `
        <clipPath id="${id}-band"><rect x="0" y="${yTop}" width="${W}" height="${Math.max(0, yBottom - yTop)}"/></clipPath>
        <path d="${shape}" fill="${fill}" clip-path="url(#${id}-band)"/>`;
      for (const ele of [zone.coreFrom, zone.coreTo]) {
        if (ele === null || ele <= lo || ele >= hi) continue;
        lines += `
          <line x1="0" x2="${W}" y1="${y(ele)}" y2="${y(ele)}" class="core-line"/>
          <text x="${W - 4}" y="${y(ele) - 4}" text-anchor="end" class="svg-label halo">${this._number(ele)} m</text>`;
      }
    } else if (zone.valid && zone.core) {
      coreLayer = `<path d="${shape}" fill="${coreColor}"/>`;
    }
    // Schlüsselstellen als Ringe wie auf Skitourenguru, Skidepot als Raute
    let markers = "";
    if (real) {
      const depot = terrain.skiDepot;
      if (depot && num(depot.distance) !== null && num(depot.elevation) !== null) {
        const dx = xAt(depot.distance);
        const dy = y(depot.elevation) - 5;
        markers += `<path d="M${dx.toFixed(1)},${(dy - 5).toFixed(1)}l5,5l-5,5l-5,-5z" class="depot">
          <title>${esc(this._t("ski_depot"))} · ${this._number(depot.elevation)} m</title></path>`;
      }
      for (const crux of terrain.cruxes) {
        if (num(crux.distance) === null || num(crux.elevation) === null) continue;
        const level = clamp(num(crux.class) || 1, 1, 3);
        const cx = xAt(crux.distance).toFixed(1);
        const cy = (y(crux.elevation) - 5).toFixed(1);
        const rings = [3, 5.5, 8].slice(0, level).map((r) => `<circle cx="${cx}" cy="${cy}" r="${r}"/>`).join("");
        markers += `<g class="crux-mark"><circle cx="${cx}" cy="${cy}" r="${[3, 5.5, 8][level - 1] + 1.5}" class="crux-bg"/>${rings}
          <title>${esc(this._t("crux_classes")[level])} · ${this._number(crux.elevation)} m</title></g>`;
      }
    }
    return `
      <svg class="mountain" viewBox="0 0 ${W} ${H}" role="img"
           aria-label="${esc(this._t(real ? "profile" : "schematic"))}">
        <defs>
          <pattern id="${id}-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="8" height="8" fill="${outsideColor}"/>
            <rect width="4.5" height="8" fill="${coreColor}"/>
          </pattern>
          <linearGradient id="${id}-shade" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stop-color="#fff" stop-opacity="0.35"/>
            <stop offset="1" stop-color="#000" stop-opacity="0.18"/>
          </linearGradient>
        </defs>
        <path d="${shape}" fill="${outsideColor}"/>
        ${coreLayer}
        <path d="${shape}" fill="url(#${id}-shade)"/>
        <path d="${ridge}" class="ridge"/>
        <path d="${route}" class="route"/>
        ${lines}
        ${markers}
        <circle cx="${pts[0][0] + 6}" cy="${pts[0][1] - 5}" r="3.5" class="pin"/>
        <path d="M${xs - 6},${summitY - 9}l6,-10l6,10z" class="flag"/>
        <text x="${xs + 10}" y="${summitY - 10}" class="svg-label strong halo">${this._number(top)} m</text>
        <text x="4" y="${H - 5}" class="svg-label strong halo">${this._number(start)} m</text>
      </svg>`;
  }

  /** Schlüsselstellen und Skidepot entlang der Route */
  _renderCruxes(tour) {
    const terrain = tour.terrain;
    if (!terrain) return "";
    const r = tour.region;
    const valid = Boolean(r) && r.level !== null;
    const core = valid ? num(r.level_core) ?? r.level : null;
    const outside = valid ? num(r.level_outside) ?? r.level : null;
    const from = valid ? num(r.core_from) : null;
    const to = valid ? num(r.core_to) : null;
    const aspectsAll = !valid || !r.core_aspects || r.core_aspects === "alle";
    const inCore = (ele) =>
      valid && core && core !== outside && (from !== null || to !== null) &&
      (from === null || ele >= from) && (to === null || ele <= to);
    const km = (m) => `${this._t("crux_after")} ${this._number(m / 1000, 1)} km`;
    const ringIcon = (level) => `
      <svg class="rings" viewBox="0 0 24 24" aria-hidden="true">
        ${[4, 7, 10].slice(0, level).map((rad) => `<circle cx="12" cy="12" r="${rad}"/>`).join("")}
      </svg>`;
    const rows = terrain.cruxes.map((crux) => {
      const level = clamp(num(crux.class) || 1, 1, 3);
      const ele = num(crux.elevation);
      const tag = ele !== null && inCore(ele)
        ? `<span class="tag" style="background:${DANGER_COLORS[core]};color:${textOn(DANGER_COLORS[core])}">${esc(
            this._t(aspectsAll ? "crux_in_core" : "crux_core_height"))}</span>`
        : "";
      return `
        <div class="crux-row">
          ${ringIcon(level)}
          <div>
            <div class="fact-value">${ele !== null ? `${this._number(ele)} m` : "–"}${
              num(crux.distance) !== null ? ` <span class="crux-km">· ${esc(km(crux.distance))}</span>` : ""}</div>
            <div class="fact-label">${esc(this._t("crux_classes")[level])}</div>
            ${tag}
          </div>
        </div>`;
    });
    const depot = terrain.skiDepot;
    if (depot && num(depot.elevation) !== null) {
      rows.push(`
        <div class="crux-row">
          <ha-icon icon="mdi:ski"></ha-icon>
          <div>
            <div class="fact-value">${this._number(depot.elevation)} m${
              num(depot.distance) !== null ? ` <span class="crux-km">· ${esc(km(depot.distance))}</span>` : ""}</div>
            <div class="fact-label">${esc(this._t("ski_depot"))}</div>
          </div>
        </div>`);
    }
    const count = terrain.cruxes.length;
    return `
      <div class="block cruxes" data-more-info="${esc(tour.entities.cruxes || "")}">
        <div class="block-title">${esc(this._t("cruxes"))}</div>
        ${count ? "" : `<div class="muted small">${esc(this._t("crux_none"))}</div>`}
        ${rows.join("")}
        ${count ? `<div class="muted small crux-hint">${esc(this._t("crux_hint"))}</div>` : ""}
      </div>`;
  }

  /** Expositionsrose: Kernzone in den betroffenen Richtungen */
  _renderRose(aspects, core, outside) {
    const R = 30;
    const r0 = 9;
    const c = 40;
    const sectors = ASPECTS_DE.map((asp, i) => {
      const a0 = ((i * 22.5 - 11.25 - 90) * Math.PI) / 180;
      const a1 = ((i * 22.5 + 11.25 - 90) * Math.PI) / 180;
      const p = (ang, rad) => `${(c + rad * Math.cos(ang)).toFixed(2)},${(c + rad * Math.sin(ang)).toFixed(2)}`;
      const inCore = aspects.includes(asp);
      const fill = inCore ? DANGER_COLORS[core] : DANGER_COLORS[outside];
      return `<path d="M${p(a0, r0)}L${p(a0, R)}A${R},${R} 0 0 1 ${p(a1, R)}L${p(a1, r0)}A${r0},${r0} 0 0 0 ${p(a0, r0)}Z"
                fill="${fill}" opacity="${inCore ? 1 : 0.35}"><title>${asp}</title></path>`;
    }).join("");
    const en = !this._lang.startsWith("de");
    const labels = [["N", 40, 7], [en ? "E" : "O", 76, 43], ["S", 40, 79], ["W", 4, 43]]
      .map(([t, x, yy]) => `<text x="${x}" y="${yy}" text-anchor="middle" class="svg-label">${t}</text>`)
      .join("");
    return `<svg class="rose" viewBox="0 0 80 82" aria-label="${esc(this._t("aspects"))}">${sectors}${labels}</svg>`;
  }

  _renderTypical(tour) {
    const ratings = Object.entries(tour.attrs.typical_ratings || {});
    if (ratings.length !== TYPICAL_LEVELS.length) return "";
    const W = 320;
    const H = 96;
    const top = 8;
    const bottom = 70;
    const y = (v) => bottom - (clamp(v, 0, 3) / 3) * (bottom - top);
    const gap = 6;
    const groups = [1, 2, 3, 4];
    const width = (W - 24 - gap * 3) / ratings.length;
    let x = 22;
    let prev = null;
    const bars = [];
    const groupX = {};
    ratings.forEach(([label, value], i) => {
      const level = TYPICAL_LEVELS[i];
      if (prev !== null && level !== prev) x += gap;
      prev = level;
      const v = num(value) ?? 0;
      const color = RISK_COLORS[riskLevel(v)];
      (groupX[level] = groupX[level] || []).push(x + width / 2);
      bars.push(`
        <rect x="${(x + 1.5).toFixed(1)}" y="${y(v).toFixed(1)}" width="${(width - 3).toFixed(1)}"
              height="${Math.max(1, bottom - y(v)).toFixed(1)}" rx="2" fill="${color}">
          <title>${esc(label)}: ${this._number(v, 2)}</title>
        </rect>`);
      x += width;
    });
    const grid = [1, 2, 3]
      .map((v) => `<line x1="20" x2="${W}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="14" y="${y(v) + 3}" text-anchor="end" class="svg-label">${v}</text>`)
      .join("");
    const legend = groups
      .map((level) => {
        const xs = groupX[level];
        if (!xs) return "";
        const cx = (xs[0] + xs[xs.length - 1]) / 2;
        return `<rect x="${cx - 4 - 30}" y="${bottom + 10}" width="8" height="8" rx="1.5" fill="${DANGER_COLORS[level]}"/>
          <text x="${cx - 22}" y="${bottom + 17}" class="svg-label">${esc(this._t("levels")[level])}</text>`;
      })
      .join("");
    const current =
      tour.risk === null ? "" : `<line x1="20" x2="${W}" y1="${y(tour.risk)}" y2="${y(tour.risk)}" class="current"/>`;
    const currentLegend =
      tour.risk === null
        ? ""
        : `<span class="legend-current"><span class="dash"></span>${esc(this._t("current"))} ${this._number(tour.risk, 2)}</span>`;
    return `
      <div class="block">
        <div class="block-title">${esc(this._t("typical"))}${currentLegend}</div>
        <svg class="typical" viewBox="0 0 ${W} ${H}">${grid}${bars.join("")}${current}${legend}</svg>
      </div>`;
  }

  _renderHistory(tour) {
    const days = clamp(num(this._config.history_days) || 14, 2, 60);
    const title = `${this._t("history")} · ${days} ${this._t("days")}`;
    const points = this._history.get(tour.entities.risk);
    if (!points) return "";
    const known = points.filter((p) => p.v !== null);
    if (!known.length) {
      return `<div class="block"><div class="block-title">${esc(title)}</div><div class="muted small">${esc(this._t("no_history"))}</div></div>`;
    }
    const W = 320;
    const H = 64;
    const t0 = this._history.start;
    const t1 = this._history.end;
    const x = (t) => 20 + ((t - t0) / (t1 - t0)) * (W - 22);
    const y = (v) => 4 + (1 - clamp(v, 0, 3) / 3) * (H - 18);
    // Treppenlinie, unterbrochen wo das Risiko unbekannt war
    let path = "";
    let open = false;
    points.forEach((p, i) => {
      const next = points[i + 1] ? points[i + 1].t : t1;
      if (p.v === null) {
        open = false;
        return;
      }
      const x0 = x(Math.max(p.t, t0)).toFixed(1);
      const x1 = x(next).toFixed(1);
      const yy = y(p.v).toFixed(1);
      path += `${open ? "L" : "M"}${x0},${yy}L${x1},${yy}`;
      open = true;
    });
    const bands = [
      [0, 1, RISK_COLORS.low],
      [1, 2, RISK_COLORS.elevated],
      [2, 3, RISK_COLORS.high],
    ]
      .map(([a, b, c]) => `<rect x="20" y="${y(b)}" width="${W - 22}" height="${y(a) - y(b)}" fill="${c}" opacity="0.13"/>`)
      .join("");
    const ticks = [];
    for (let d = 0; d <= days; d += days > 20 ? 7 : days > 7 ? 2 : 1) {
      const t = t1 - d * 86400000;
      ticks.push(`<line x1="${x(t)}" x2="${x(t)}" y1="${H - 14}" y2="${H - 11}" class="grid"/>`);
    }
    const first = new Intl.DateTimeFormat(this._lang, { day: "numeric", month: "numeric" }).format(new Date(t0));
    const last = known[known.length - 1];
    return `
      <div class="block" data-more-info="${esc(tour.entities.risk)}">
        <div class="block-title">${esc(title)}</div>
        <svg class="history" viewBox="0 0 ${W} ${H}">
          ${bands}
          ${[1, 2].map((v) => `<line x1="20" x2="${W - 2}" y1="${y(v)}" y2="${y(v)}" class="grid"/>`).join("")}
          ${ticks.join("")}
          <path d="${path}" class="spark"/>
          <circle cx="${x(Math.min(t1, Math.max(last.t, t0)))}" cy="${y(last.v)}" r="3" class="spark-dot"
                  fill="${RISK_COLORS[riskLevel(last.v)]}" style="display:${tour.risk === null ? "none" : "inline"}"/>
          <text x="20" y="${H - 1}" class="svg-label">${esc(first)}</text>
          <text x="${W - 2}" y="${H - 1}" text-anchor="end" class="svg-label">${esc(this._t("today"))}</text>
          <text x="14" y="${y(1) + 3}" text-anchor="end" class="svg-label">1</text>
          <text x="14" y="${y(2) + 3}" text-anchor="end" class="svg-label">2</text>
        </svg>
      </div>`;
  }
}

const STYLES = `
  :host { display: block; }
  ha-card { overflow: hidden; container-type: inline-size; }
  .head {
    display: flex; align-items: center; justify-content: space-between; gap: 8px 12px;
    flex-wrap: wrap; padding: 14px 16px 10px;
  }
  .title { display: flex; align-items: center; gap: 10px; font-size: 1.3em; font-weight: 500; }
  .logo { width: 28px; height: 28px; border-radius: 6px; }
  .status {
    display: inline-flex; align-items: center; gap: 7px; padding: 4px 11px; border-radius: 999px;
    font-size: 0.85em; background: var(--secondary-background-color); cursor: pointer;
  }
  .status .dot { width: 8px; height: 8px; border-radius: 50%; background: #9e9e9e; }
  .status.ok .dot { background: #43a047; box-shadow: 0 0 0 3px rgba(67,160,71,.25); }
  .status.warn .dot { background: #fb8c00; }
  .muted { color: var(--secondary-text-color); }
  .small { font-size: 0.85em; }
  .empty { padding: 8px 16px 16px; color: var(--secondary-text-color); }

  .tour { border-top: 1px solid var(--divider-color); padding: 14px 16px 16px; }
  .tour-head { display: grid; grid-template-columns: auto 1fr auto; gap: 14px; align-items: center; cursor: pointer; }
  .badge {
    width: 72px; height: 72px; border-radius: 16px; display: flex; flex-direction: column;
    align-items: center; justify-content: center; box-shadow: 0 2px 6px rgba(0,0,0,.18);
  }
  .badge-value { font-size: 1.6em; font-weight: 700; line-height: 1.1; letter-spacing: -0.02em; }
  .badge-label { font-size: 0.72em; font-weight: 600; text-transform: uppercase; letter-spacing: 0.06em; opacity: .9; }
  .tour-name { min-width: 0; }
  .summit { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
  .name { font-size: 1.25em; font-weight: 600; }
  .ele { color: var(--secondary-text-color); font-weight: 500; }
  .sub { color: var(--secondary-text-color); font-size: 0.88em; margin-top: 2px; }
  .actions { display: flex; align-items: center; gap: 2px; color: var(--secondary-text-color); }
  .icon-btn { color: inherit; display: inline-flex; padding: 6px; border-radius: 50%; }
  .icon-btn:hover { background: var(--secondary-background-color); }
  .chevron { transition: transform .2s; }
  .chevron.open { transform: rotate(180deg); }

  .gauge { position: relative; display: flex; gap: 2px; height: 8px; margin-top: 9px; max-width: 360px; }
  .seg { flex: 1; border-radius: 2px; opacity: .85; }
  .seg.low { background: ${RISK_COLORS.low}; border-radius: 4px 2px 2px 4px; }
  .seg.elevated { background: ${RISK_COLORS.elevated}; }
  .seg.high { background: ${RISK_COLORS.high}; border-radius: 2px 4px 4px 2px; }
  .marker {
    position: absolute; top: -4px; width: 14px; height: 14px; margin-left: -7px; border-radius: 50%;
    background: var(--card-background-color, #fff); border: 3px solid var(--primary-text-color);
    box-sizing: border-box;
  }

  .hint {
    display: flex; align-items: center; gap: 6px; margin-top: 10px; font-size: .9em;
    color: var(--secondary-text-color);
  }
  .hint ha-icon { --mdc-icon-size: 18px; }
  .chips, .problems { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
  .chip {
    display: inline-flex; align-items: center; gap: 5px; padding: 3px 10px 3px 7px; border-radius: 999px;
    background: var(--secondary-background-color); font-size: .82em;
  }
  .chip ha-icon { --mdc-icon-size: 16px; color: var(--secondary-text-color); }
  .chip .swatch { width: 12px; height: 12px; border-radius: 3px; margin: 0 2px; }
  .chip.wild { background: rgba(251,140,0,.16); }
  .chip.wild ha-icon { color: #fb8c00; }

  .grid2 { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 16px; margin-top: 14px; }
  .charts { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 0 20px; }
  @container (max-width: 560px) { .grid2, .charts { grid-template-columns: minmax(0, 1fr); } }

  .bulletin { display: flex; flex-direction: column; gap: 8px; }
  .bulletin-head { display: flex; align-items: center; gap: 10px; cursor: pointer; }
  .bulletin-title { font-weight: 600; }
  .lvl {
    display: inline-flex; align-items: center; justify-content: center; min-width: 22px; height: 22px;
    border-radius: 5px; font-weight: 700; font-size: .85em; flex: none;
  }
  .lvl.big { width: 38px; height: 38px; font-size: 1.25em; border-radius: 9px; }
  .terrain { display: flex; align-items: flex-end; gap: 8px; }
  .mountain { flex: 1; min-width: 0; width: 100%; height: auto; border-radius: 10px; background: linear-gradient(var(--secondary-background-color), transparent); }
  .rose { width: 76px; height: 78px; flex: none; }
  .ridge { fill: none; stroke: rgba(0,0,0,.35); stroke-width: 1; vector-effect: non-scaling-stroke; }
  .route { fill: none; stroke: var(--primary-text-color); stroke-width: 2; stroke-dasharray: 4 3; vector-effect: non-scaling-stroke; }
  .core-line { stroke: var(--primary-text-color); stroke-width: 1; stroke-dasharray: 3 3; opacity: .7; vector-effect: non-scaling-stroke; }
  .pin { fill: var(--primary-text-color); }
  .crux-mark circle { fill: none; stroke: #424242; stroke-width: 1.4; }
  .crux-mark .crux-bg { fill: rgba(255,255,255,.75); stroke: none; }
  .depot { fill: #fff; stroke: #424242; stroke-width: 1.4; }
  .side { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
  .cruxes { display: flex; flex-direction: column; gap: 10px; cursor: pointer; }
  .cruxes .block-title { margin-bottom: 0; }
  .crux-row { display: flex; gap: 9px; align-items: flex-start; }
  .crux-row ha-icon { color: var(--state-icon-color, var(--primary-color)); --mdc-icon-size: 22px; margin-top: 1px; }
  .rings { width: 22px; height: 22px; flex: none; margin-top: 1px; }
  .rings circle { fill: none; stroke: var(--primary-text-color); stroke-width: 1.6; opacity: .75; }
  .crux-km { font-weight: 400; font-size: .85em; color: var(--secondary-text-color); }
  .tag { display: inline-block; margin-top: 3px; padding: 1px 7px; border-radius: 9px; font-size: .74em; font-weight: 600; }
  .crux-hint { font-style: italic; }
  .flag { fill: var(--primary-text-color); }
  .svg-label { font-size: 10px; fill: var(--secondary-text-color); font-family: inherit; }
  .svg-label.halo { paint-order: stroke; stroke: var(--card-background-color, #fff); stroke-width: 3px; stroke-linejoin: round; }
  .svg-label.strong { fill: var(--primary-text-color); font-weight: 600; }
  .core-text { font-size: .9em; }
  .zone-row { display: flex; align-items: center; gap: 8px; font-size: .88em; }
  .summary { font-size: .9em; font-style: italic; color: var(--secondary-text-color); }
  .link { display: inline-flex; align-items: center; gap: 4px; font-size: .85em; color: var(--primary-color); text-decoration: none; }
  .link ha-icon { --mdc-icon-size: 16px; }

  .facts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 10px; align-content: start; }
  .fact { display: flex; gap: 9px; align-items: flex-start; }
  .fact ha-icon { color: var(--state-icon-color, var(--primary-color)); --mdc-icon-size: 22px; margin-top: 1px; }
  .fact > div { min-width: 0; flex: 1; }
  .fact-value { font-weight: 600; font-size: 1.02em; }
  .fact-label { font-size: .78em; color: var(--secondary-text-color); }
  .mini-bar { height: 4px; border-radius: 2px; background: var(--secondary-background-color); margin-top: 4px; overflow: hidden; }
  .mini-bar > div { height: 100%; background: #64b5f6; border-radius: 2px; }

  .block { margin-top: 16px; }
  .legend-current { display: inline-flex; align-items: center; gap: 5px; text-transform: none; letter-spacing: 0; font-weight: 500; }
  .legend-current .dash { width: 16px; border-top: 1.5px dashed var(--primary-text-color); }
  .block-title { display: flex; justify-content: space-between; gap: 8px; flex-wrap: wrap; font-size: .8em; font-weight: 600; text-transform: uppercase; letter-spacing: .05em; color: var(--secondary-text-color); margin-bottom: 4px; }
  .typical, .history { display: block; width: 100%; height: auto; }
  .history { cursor: pointer; }
  .grid { stroke: var(--divider-color); stroke-width: 1; vector-effect: non-scaling-stroke; }
  .current { stroke: var(--primary-text-color); stroke-width: 1.2; stroke-dasharray: 5 3; vector-effect: non-scaling-stroke; }
  .spark { fill: none; stroke: var(--primary-text-color); stroke-width: 2; stroke-linejoin: round; vector-effect: non-scaling-stroke; }
  .disclaimer { padding: 10px 16px 14px; font-size: .75em; color: var(--secondary-text-color); border-top: 1px solid var(--divider-color); }
`;

if (!customElements.get("skitourenguru-card")) {
  customElements.define("skitourenguru-card", SkitourenguruCard);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: "skitourenguru-card",
    name: "Skitourenguru – Touren",
    description: "Lawinenrisiko, Bulletin, Schnee und Eckdaten deiner gespeicherten Skitouren.",
    preview: true,
    documentationURL: "https://github.com/Schleifmaschine/skitourenguru",
  });
  console.info(`%c SKITOURENGURU-CARD %c ${VERSION} `, "background:#1e88e5;color:#fff", "background:#ddd;color:#000");
}
