"""Konstanten für Skitourenguru."""

from __future__ import annotations

from datetime import timedelta
from zoneinfo import ZoneInfo

DOMAIN = "skitourenguru"

BASE_URL = "https://www.skitourenguru.com"
DATA_URL = f"{BASE_URL}/calc_data2/json"
# Alle Touren der Alpen mit aktuellem Risiko, Schnee und Stammdaten (gzip ~1,5 MB)
ROUTES_URL = f"{DATA_URL}/Alps_Symbols_900913.json"
TOUR_URL = f"{BASE_URL}/?id={{tour_id}}"
# Je Tour: Track (mit Höhen), Schlüsselstellen und Skidepot. Ändern sich selten.
GPX_URL = f"{BASE_URL}/calc_data2/gpx/Alps_ID{{tour_id:06d}}.gpx"
CRUXES_URL = f"{DATA_URL}/Alps_Cruxes_{{tour_id:08d}}_900913.json"
SKI_DEPOTS_URL = f"{DATA_URL}/Alps_SkiDepots_{{tour_id:08d}}_900913.json"
TERRAIN_INTERVAL = timedelta(hours=24)
# Punkte des Höhenprofils für die Dashboard-Karte
PROFILE_POINTS = 80

ATTRIBUTION = "Daten: Skitourenguru (skitourenguru.com)"
USER_AGENT = "HomeAssistant-Skitourenguru/0.3"

# Skitourenguru rechnet morgens und abends neu, die Datei ist 5 min gecacht.
UPDATE_INTERVAL = timedelta(minutes=30)
REQUEST_TIMEOUT = 90

# Zeitangaben ohne Zone in den Daten sind Schweizer Lokalzeit
DATA_TZ = ZoneInfo("Europe/Zurich")

# Wie die Webseite: nach Ablauf der Gültigkeit "abgelaufen" (es wird neu
# gerechnet), zwei Stunden danach "ungültig" (kein gültiges Bulletin).
STATUS_VALID = "valid"
STATUS_EXPIRED = "expired"
STATUS_INVALID = "invalid"
STATUSES = [STATUS_VALID, STATUS_EXPIRED, STATUS_INVALID]
INVALID_AFTER = timedelta(hours=2)

CONF_TOUR_ID = "tour_id"
CONF_TOUR = "tour"
SUBENTRY_TOUR = "tour"

# Risikokategorien laut Skitourenguru: 0–1 tief, 1–2 erhöht, 2–3 hoch
RISK_LOW = "low"
RISK_ELEVATED = "elevated"
RISK_HIGH = "high"
RISK_LEVELS = [RISK_LOW, RISK_ELEVATED, RISK_HIGH]

DIFFICULTY_SCALE = {
    0: None,
    1: "L/1.2",
    2: "L+/1.3",
    3: "WS−/2.1",
    4: "WS/2.2",
    5: "WS+/2.3",
    6: "ZS−/3.1",
    7: "ZS/3.2",
    8: "ZS+/3.3",
    9: "S−/4.1",
    10: "S/4.2",
    11: "S+/4.3",
    12: "SS−/5.1",
    13: "SS/5.2",
    14: "SS+/5.3",
    15: "AS−/5.3",
    16: "AS/5.4",
    17: "AS+/5.4",
    18: "EX/5.5",
}

POPULARITY_SCALE = {
    0: "Unbekannt",
    1: "Keine",
    2: "Sehr gering",
    3: "Gering",
    4: "Mittel",
    5: "Hoch",
    6: "Sehr hoch",
}

ROUTE_TYPES = {
    0: "Tal zum Gipfel",
    1: "Tal zur Hütte",
    2: "Hütte zum Gipfel",
}

# Die zehn typischen Bulletins, für die Skitourenguru jede Route bewertet ("sri")
TYPICAL_BULLETINS = [
    "Gering, alle, alle",
    "Mässig, 2200 m, NW-N-NE",
    "Mässig, 1800 m, W-N-E",
    "Mässig, alle, alle",
    "Erheblich, 2200 m, NW-N-NE",
    "Erheblich, 1800 m, W-N-E",
    "Erheblich, 1600 m, alle",
    "Erheblich, alle, alle",
    "Gross, 1800 m, alle",
    "Gross, alle, alle",
]

# Schlüsselstellen: Skitourenguru markiert sie nur nach dem Gelände (graue Ringe)
CRUX_CLASSES = {
    1: "Lawinengelände",
    2: "Typisches Lawinengelände",
    3: "Sehr typisches Lawinengelände",
}

DANGER_LEVELS = {
    1: "Gering",
    2: "Mässig",
    3: "Erheblich",
    4: "Gross",
    5: "Sehr gross",
}

# Expositionen im Bulletin: 16 Zeichen, beginnend bei Nord im Uhrzeigersinn
ASPECTS = [
    "N", "NNO", "NO", "ONO", "O", "OSO", "SO", "SSO",
    "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW",
]

AVALANCHE_PROBLEMS = {
    "NEW_SNOW": "Neuschnee",
    "WIND_SLAB": "Triebschnee",
    "PERSISTENT_WEAK_LAYERS": "Altschnee",
    "WET_SNOW": "Nassschnee",
    "GLIDING_SNOW": "Gleitschnee",
    "FAVOURABLE_SITUATION": "Günstige Situation",
    "CORNICES": "Wechten",
    "NO_DISTINCT_AVALANCHE_PROBLEM": "Kein ausgeprägtes Lawinenproblem",
    # So geschrieben in den Daten von Skitourenguru
    "NO_DISTICT_AVALANCHE_PROBLEM": "Kein ausgeprägtes Lawinenproblem",
}
