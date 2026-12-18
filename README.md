# Skitourenguru (Home Assistant Custom Integration)

Aktuelles Lawinenrisiko einzelner Skitouren von [Skitourenguru](https://www.skitourenguru.com) als Sensoren in
Home Assistant. Kein Konto und kein API-Key nötig.

> [!WARNING]
> Skitourenguru ist eine **ergänzende Planungshilfe** und ersetzt weder das Lawinenbulletin noch die eigene
> Beurteilung vor Ort. Diese Integration zeigt nur, was Skitourenguru berechnet, ohne Gewähr auf Richtigkeit,
> Vollständigkeit oder Aktualität. Plane deine Tour immer auch mit dem aktuellen Lawinenbulletin und prüfe
> die Bewertung direkt auf [skitourenguru.com](https://www.skitourenguru.com).

## Funktionen

- Touren per **ID, Link oder Name** hinzufügen, z. B. `7972`, `https://www.skitourenguru.com/?id=7972` oder `Piz Buin`
- Jede Tour ist ein eigenes Gerät mit Link zur Tour auf skitourenguru.com
- Gültigkeit wie auf der Webseite: nach Ablauf der Bewertung zeigen Risiko und Gefahrenstufe **unbekannt**,
  nicht den alten Wert
- Lawinenbulletin der Region (Gefahrenstufe, Kernzone, Expositionen, Lawinenprobleme)
- Schlüsselstellen der Route (graue Ringe auf der Karte von Skitourenguru) mit Höhe und Distanz ab
  Start, dazu Skidepot und Höhenprofil aus dem GPX-Track (einmal am Tag geladen)
- Schonend für den Server von Skitourenguru: Abfrage alle 30 min, heruntergeladen wird nur, wenn sich die
  Daten geändert haben (ETag), also etwa nach jeder Neuberechnung am Morgen und Abend

## Sensoren

### Je Tour

| Sensor | Wert | Attribute |
|---|---|---|
| Lawinenrisiko | Risiko laut Skitourenguru (0–3) | Status, Kategorie, Bewertung (↑ und ↓ / ↑ oder ↓), Routentyp, Gipfel, Start, Höhen, Länge, Aufstiegszeit, Schwierigkeit, Popularität, Wildschutz, Gültigkeit, typische Bewertungen, Link |
| Risikokategorie | Niedrig (0–1), Erhöht (1–2), Hoch (≥ 2) | |
| Gefahrenstufe Region | Gefahrenstufe 1–5 des Bulletins | Region, Stufe Kernzone/ausserhalb, Kernzone ab/bis, Expositionen Kernzone, Lawinenprobleme, Zusammenfassung, Veröffentlicht, Gültig bis, Lawinenwarndienst |
| Schneehöhe | mittlere Schneehöhe entlang der Route (cm) | Minimum, Maximum, Schneebedeckung, Stand |
| Schneebedeckung | Anteil der Route mit Schnee (%) | |
| Schlüsselstellen | Anzahl der Schlüsselstellen | Liste mit Stufe 1–3, Beschreibung, Höhe, Distanz ab Start; höchste Stufe, Skidepot, Tracklänge, Höhenprofil (nicht in der Datenbank) |
| Schwierigkeit (Diagnose) | SAC-/Skitourenskala, z. B. `WS/2.2` | |

### Skitourenguru (einmal)

| Sensor | Wert |
|---|---|
| Status der Bewertung | Gültig / Abgelaufen / Ungültig |
| Bewertung gültig bis | Ende der Gültigkeit (Attribute: gültig ab, Bulletin, Revision) |
| Berechnet (Diagnose) | Zeitpunkt der Berechnung |

**Gültigkeit:** Wie auf der Webseite gilt eine Bewertung bis zum angegebenen Zeitpunkt. Danach ist sie
*abgelaufen* (Skitourenguru rechnet gerade neu), zwei Stunden später *ungültig*. Sobald sie nicht mehr gilt,
zeigen Lawinenrisiko und Risikokategorie *unbekannt*. Die Gefahrenstufe gilt bis zum Ende des Bulletins.
Schneehöhe und Tourdaten bleiben stehen.

## Dashboard-Karte

Die Integration bringt eine eigene Karte mit, die sich automatisch in jedem Dashboard laden lässt
(keine Ressource nötig). Sie zeigt alle gespeicherten Touren:

- Lawinenrisiko als farbiges Feld (Niedrig / Erhöht / Hoch) mit Skala 0–3, Status der Bewertung
- Gefahrenstufe der Region, Höhenprofil der Route bis zum Gipfel, eingefärbt nach Gefahrenstufe, mit
  Kernzone und dem Anteil der Höhenmeter darin; Expositionsrose, wenn die Kernzone nur einzelne
  Hangrichtungen betrifft
- Schlüsselstellen als Ringe im Profil (ein bis drei Ringe wie auf Skitourenguru) und als Liste mit Höhe,
  Distanz und Hinweis, wenn sie in der Höhe der Kernzone liegen; Skidepot
- Lawinenprobleme und Zusammenfassung des Bulletins, Link zum Lawinenwarndienst
- Aufstieg, Länge, Aufstiegszeit, Schwierigkeit, Beliebtheit, Schneehöhe, Schneebedeckung, Wildschutz
- Risiko der Tour bei den zehn typischen Bulletins im Vergleich zum aktuellen Wert
- Verlauf des Risikos der letzten Tage (aus der History von Home Assistant)

```yaml
type: custom:skitourenguru-card
# alles optional:
title: Skitouren
tours: []            # Geräte der Touren; leer = alle
sort: risk           # risk | name | config
expanded: true       # Details aufgeklappt (antippen klappt um)
show_typical: true
show_history: true
history_days: 14
```

Die Karte lässt sich auch im Karten-Editor über „Skitourenguru – Touren“ hinzufügen. In einem
Abschnitt-Dashboard am besten mit `grid_options: {columns: full}` in einem breiten Abschnitt: ab etwa
560 px Breite stehen Bulletin und Eckdaten nebeneinander.

## Installation

### Über HACS (empfohlen)
1. HACS → ⋮ → *Benutzerdefinierte Repositories* → `https://github.com/Schleifmaschine/skitourenguru`, Typ *Integration*.
2. „Skitourenguru“ herunterladen, Home Assistant neu starten.
3. *Einstellungen → Geräte & Dienste → Integration hinzufügen → „Skitourenguru“*.

### Manuell
1. Ordner `custom_components/skitourenguru` nach `/config/custom_components/` kopieren.
2. Home Assistant neu starten.
3. *Einstellungen → Geräte & Dienste → Integration hinzufügen → „Skitourenguru“*.

Beim Einrichten lässt sich gleich die erste Tour angeben. Weitere Touren kommen über
*Skitourenguru → Tour hinzufügen* dazu, entfernt werden sie über das Menü der jeweiligen Tour.
Bei einer Suche nach Namen erscheint eine Auswahl, wenn mehrere Touren passen.

Getestet mit Home Assistant 2026.12.

## Beispiele

### Benachrichtigung, wenn das Risiko einer Tour niedrig ist

```yaml
triggers:
  - trigger: state
    entity_id: sensor.imbachhorn_von_judendorf_risikokategorie
    to: low
actions:
  - action: notify.notify
    data:
      message: >-
        Imbachhorn: Risiko
        {{ states('sensor.imbachhorn_von_judendorf_lawinenrisiko') }} (niedrig),
        gültig bis {{ states('sensor.skitourenguru_bewertung_gultig_bis') | as_datetime | as_local }}
```

### Karte im Dashboard

Die Karte von Skitourenguru lässt sich als Webseiten-Karte einbinden:

```yaml
type: iframe
url: https://www.skitourenguru.com/?id=7972
aspect_ratio: 75%
```

## Bekannte Einschränkungen

- Die Daten stammen aus den Dateien, die auch die Webseite von Skitourenguru lädt. Es gibt dafür keine
  offizielle Schnittstelle; ändert Skitourenguru das Format, kann die Integration ausfallen.
- Einige Attributwerte (Schwierigkeit, Popularität, Routentyp, Wildschutz) sind immer deutsch.
- Im Sommer gibt es keine gültigen Bewertungen, die Risiko-Sensoren zeigen dann *unbekannt*.

---
Inoffizielles Community-Projekt, nicht mit der Skitourenguru GmbH verbunden. Alle Bewertungen und Daten:
Skitourenguru ([skitourenguru.com](https://www.skitourenguru.com)). Name und Logo sind Marken von Skitourenguru.
