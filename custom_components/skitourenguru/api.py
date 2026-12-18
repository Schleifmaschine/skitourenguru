"""Zugriff auf die öffentlichen JSON-Dateien von Skitourenguru."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime
import json
import logging
import math
import re
import unicodedata
from typing import Any

import aiohttp

from .const import (
    ASPECTS,
    AVALANCHE_PROBLEMS,
    CRUX_CLASSES,
    DATA_TZ,
    DATA_URL,
    PROFILE_POINTS,
    REQUEST_TIMEOUT,
    ROUTES_URL,
    USER_AGENT,
)

_LOGGER = logging.getLogger(__name__)

_ID_PATTERN = re.compile(r"[?&#]id=0*(\d{1,7})\b")
_TRKPT = re.compile(r"<trkpt\b([^>]*)>(.*?)</trkpt>", re.S)
_LAT = re.compile(r'\blat="(-?[\d.]+)"')
_LON = re.compile(r'\blon="(-?[\d.]+)"')
_ELE = re.compile(r"<ele>\s*(-?[\d.]+)\s*</ele>")


class SkitourenguruError(Exception):
    """Daten konnten nicht geladen oder gelesen werden."""


@dataclass(slots=True, frozen=True)
class TourIndexEntry:
    """Kurzinfo zu einer Tour, um sie zu finden und zu benennen."""

    tour_id: int
    start: str
    start_ele: int | None
    stop: str
    stop_ele: int | None

    @property
    def title(self) -> str:
        """Gipfel (Höhe) von Start."""
        stop = f"{self.stop} ({self.stop_ele} m)" if self.stop_ele else self.stop
        return f"{stop} von {self.start}" if self.start else stop


@dataclass(slots=True)
class RoutesSnapshot:
    """Inhalt der Tourendatei: Metadaten, Index aller Touren, Details der gesuchten."""

    revision: str | None
    bulletin_file: str | None
    valid_from: datetime | None
    valid_to: datetime | None
    generated: datetime | None
    snow_date: datetime | None
    index: dict[int, TourIndexEntry]
    tours: dict[int, dict[str, Any]] = field(default_factory=dict)


def parse_tour_id(text: str) -> int | None:
    """Tour-ID aus einer Zahl oder einem Skitourenguru-Link lesen."""
    text = text.strip()
    if text.isdigit():
        return int(text)
    match = _ID_PATTERN.search(text)
    return int(match.group(1)) if match else None


def normalize(text: str) -> str:
    """Für die Suche: Kleinbuchstaben ohne Akzente und Umlautpunkte."""
    decomposed = unicodedata.normalize("NFKD", text.casefold())
    return "".join(c for c in decomposed if not unicodedata.combining(c))


def search_index(
    index: dict[int, TourIndexEntry], query: str, limit: int = 50
) -> list[TourIndexEntry]:
    """Touren suchen, deren Gipfel oder Start alle Suchwörter enthält."""
    words = normalize(query).split()
    if not words:
        return []
    hits: list[tuple[int, TourIndexEntry]] = []
    for entry in index.values():
        stop = normalize(entry.stop)
        haystack = f"{stop} {normalize(entry.start)}"
        if all(word in haystack for word in words):
            # Treffer im Gipfelnamen zuerst
            rank = 0 if all(word in stop for word in words) else 1
            hits.append((rank, entry))
    hits.sort(key=lambda hit: (hit[0], hit[1].stop, hit[1].start))
    return [entry for _, entry in hits[:limit]]


def _parse_time(value: Any) -> datetime | None:
    if not isinstance(value, str) or not value:
        return None
    try:
        parsed = datetime.fromisoformat(value)
    except ValueError:
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=DATA_TZ)
    return parsed


def _int_or_none(value: Any) -> int | None:
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def parse_routes(raw: bytes, wanted: set[int]) -> RoutesSnapshot:
    """Die große Tourendatei lesen (läuft im Executor).

    Behalten werden nur ein kleiner Index aller Touren und die vollen
    Daten der gesuchten Touren, damit der Speicherbedarf klein bleibt.
    """
    try:
        data = json.loads(raw)
    except ValueError as err:
        raise SkitourenguruError(f"Tourendatei ist kein gültiges JSON: {err}") from err

    props = data.get("properties") or {}
    bulletin = props.get("bulletin") or {}
    index: dict[int, TourIndexEntry] = {}
    tours: dict[int, dict[str, Any]] = {}

    for feature in data.get("features") or []:
        p = feature.get("properties") or {}
        tour_id = _int_or_none(p.get("id"))
        if tour_id is None:
            continue
        index[tour_id] = TourIndexEntry(
            tour_id=tour_id,
            start=str(p.get("start") or ""),
            start_ele=_int_or_none(p.get("startEle")),
            stop=str(p.get("stop") or ""),
            stop_ele=_int_or_none(p.get("stopEle")),
        )
        if tour_id in wanted:
            tours[tour_id] = p

    if not index:
        raise SkitourenguruError("Tourendatei enthält keine Touren")

    return RoutesSnapshot(
        revision=props.get("revision"),
        bulletin_file=bulletin.get("json"),
        valid_from=_parse_time(bulletin.get("startValidity")),
        valid_to=_parse_time(bulletin.get("stopValidity")),
        generated=_parse_time(bulletin.get("generated")),
        snow_date=_parse_time(props.get("snow")),
        index=index,
        tours=tours,
    )


def _aspects(mask: Any) -> list[str]:
    if not isinstance(mask, str) or len(mask) != len(ASPECTS):
        return []
    return [name for name, bit in zip(ASPECTS, mask, strict=True) if bit == "1"]


def _texts(texts: list[dict[str, Any]], language: str) -> dict[str, str]:
    """Textblöcke in der gewünschten Sprache, sonst Deutsch, Englisch, erste."""
    by_lang = {t.get("language"): t for t in texts}
    chosen = (
        by_lang.get(language)
        or by_lang.get("de")
        or by_lang.get("en")
        or (texts[0] if texts else None)
    )
    if not chosen:
        return {}
    result: dict[str, str] = {}
    for block in chosen.get("blocks") or []:
        content = re.sub(r"<br\s*/?>", "\n", block.get("content") or "")
        content = re.sub(r"<[^>]+>", "", content).strip()
        if content:
            result[block.get("type") or block.get("title") or ""] = content
    return result


def parse_bulletin(raw: bytes, area_ids: set[int], language: str) -> dict[int, dict[str, Any]]:
    """Lawinenbulletin lesen und die Regionen der Touren aufbereiten."""
    try:
        data = json.loads(raw)
    except ValueError as err:
        raise SkitourenguruError(f"Bulletin ist kein gültiges JSON: {err}") from err

    regions: dict[int, dict[str, Any]] = {}
    for feature in data.get("features") or []:
        p = feature.get("properties") or {}
        area_id = _int_or_none(p.get("areaid"))
        if area_id is None or area_id not in area_ids:
            continue
        inside = _int_or_none(p.get("rdlin"))
        outside = _int_or_none(p.get("rdlout"))
        levels = [lvl for lvl in (inside, outside) if lvl]
        problems: list[str] = []
        for zone in p.get("corezns") or []:
            name = AVALANCHE_PROBLEMS.get(zone.get("avprob"))
            if name and name not in problems:
                problems.append(name)
        lo, hi = p.get("loele"), p.get("hiele")
        texts = _texts(p.get("texts") or [], language)
        regions[area_id] = {
            "name": p.get("name"),
            "level": max(levels) if levels else None,
            "level_core": inside,
            "level_outside": outside,
            "core_from": int(lo) if isinstance(lo, (int, float)) and lo > 0 else None,
            "core_to": int(hi) if isinstance(hi, (int, float)) and hi < 9000 else None,
            "core_aspects": _aspects(p.get("aspects")),
            "problems": problems,
            "published": _parse_time(p.get("pub")),
            "valid_from": _parse_time(p.get("start")),
            "valid_to": _parse_time(p.get("stop")),
            "tendency": p.get("tendency"),
            "summary": texts.get("SUMMARY_TITLE"),
            "situation": texts.get("AVALANCHESITUATION_TITLE"),
            "url": p.get("site"),
        }
    return regions


def _mercator_to_wgs84(x: float, y: float) -> tuple[float, float]:
    """EPSG:900913 (Web-Mercator) in Breite und Länge."""
    lon = math.degrees(x / 6378137)
    lat = math.degrees(2 * math.atan(math.exp(y / 6378137)) - math.pi / 2)
    return lat, lon


def _distance(a: tuple[float, ...], b: tuple[float, ...]) -> float:
    """Abstand zweier Punkte (Breite, Länge) in Metern."""
    lat1, lat2 = math.radians(a[0]), math.radians(b[0])
    dlat = lat2 - lat1
    dlon = math.radians(b[1] - a[1])
    h = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
    return 2 * 6371000 * math.asin(min(1.0, math.sqrt(h)))


def _track(raw: bytes) -> list[tuple[float, float, float]]:
    """Punkte (Breite, Länge, Höhe) aus dem GPX-Track von Skitourenguru."""
    text = raw.decode("utf-8", "replace")
    points: list[tuple[float, float, float]] = []
    for attrs, body in _TRKPT.findall(text):
        lat, lon, ele = _LAT.search(attrs), _LON.search(attrs), _ELE.search(body)
        if lat and lon and ele:
            points.append((float(lat.group(1)), float(lon.group(1)), float(ele.group(1))))
    return points


def _points(raw: bytes | None) -> list[tuple[tuple[float, float], dict[str, Any]]]:
    """Punkte aus einer GeoJSON-Datei (Web-Mercator) mit ihren Eigenschaften."""
    if not raw:
        return []
    try:
        data = json.loads(raw)
    except ValueError as err:
        raise SkitourenguruError(f"Punktdatei ist kein gültiges JSON: {err}") from err
    result = []
    for feature in data.get("features") or []:
        geometry = feature.get("geometry") or {}
        coords = geometry.get("coordinates")
        if geometry.get("type") != "Point" or not isinstance(coords, list) or len(coords) < 2:
            continue
        result.append((_mercator_to_wgs84(coords[0], coords[1]), feature.get("properties") or {}))
    return result


def parse_terrain(
    gpx: bytes, cruxes: bytes | None, ski_depots: bytes | None
) -> dict[str, Any]:
    """Höhenprofil, Schlüsselstellen und Skidepot einer Tour (läuft im Executor).

    Schlüsselstellen und Skidepot werden dem nächsten Punkt des Tracks
    zugeordnet, daraus kommen Höhe und Distanz ab Start.
    """
    track = _track(gpx)
    if len(track) < 2:
        raise SkitourenguruError("GPX-Track enthält keine Punkte")
    cumulative = [0.0]
    for a, b in zip(track, track[1:]):
        cumulative.append(cumulative[-1] + _distance(a, b))
    length = cumulative[-1]

    def locate(point: tuple[float, float]) -> dict[str, int]:
        nearest = min(range(len(track)), key=lambda i: _distance(point, track[i]))
        return {
            "elevation": round(track[nearest][2]),
            "distance": round(cumulative[nearest]),
            "off_track": round(_distance(point, track[nearest])),
        }

    crux_list = []
    for point, props in _points(cruxes):
        level = _int_or_none(props.get("class"))
        crux_list.append(
            {
                "class": level,
                "description": CRUX_CLASSES.get(level or 0),
                **locate(point),
            }
        )
    crux_list.sort(key=lambda crux: crux["distance"])

    depots = [locate(point) for point, _ in _points(ski_depots)]

    profile: list[list[int]] = []
    step = length / PROFILE_POINTS if length else 0
    index = 0
    for n in range(PROFILE_POINTS + 1):
        target = n * step
        while index < len(track) - 1 and cumulative[index + 1] <= target:
            index += 1
        if index < len(track) - 1 and cumulative[index + 1] > cumulative[index]:
            share = (target - cumulative[index]) / (cumulative[index + 1] - cumulative[index])
            ele = track[index][2] + share * (track[index + 1][2] - track[index][2])
        else:
            ele = track[index][2]
        profile.append([round(min(target, length)), round(ele)])

    return {
        "cruxes": crux_list,
        "ski_depot": depots[0] if depots else None,
        "track_length": round(length),
        "profile": profile,
    }


class SkitourenguruClient:
    """Lädt Tourendatei und Bulletin, mit bedingten Abfragen (ETag)."""

    def __init__(self, session: aiohttp.ClientSession) -> None:
        self._session = session
        self._validators: dict[str, dict[str, str]] = {}

    async def async_get(
        self,
        url: str,
        *,
        conditional: bool = True,
        accept: str = "application/json",
        missing_ok: bool = False,
    ) -> bytes | None:
        """Datei laden. None, wenn sie sich seit dem letzten Abruf nicht geändert hat.

        Mit missing_ok gilt eine fehlende Datei (HTTP 404) als leer.
        """
        headers = {"User-Agent": USER_AGENT, "Accept": accept}
        if conditional and (validator := self._validators.get(url)):
            if etag := validator.get("etag"):
                headers["If-None-Match"] = etag
            if modified := validator.get("modified"):
                headers["If-Modified-Since"] = modified
        try:
            async with self._session.get(
                url,
                headers=headers,
                timeout=aiohttp.ClientTimeout(total=REQUEST_TIMEOUT),
            ) as resp:
                if resp.status == 304:
                    return None
                if resp.status == 404 and missing_ok:
                    return b""
                if resp.status != 200:
                    raise SkitourenguruError(f"{url}: HTTP {resp.status}")
                body = await resp.read()
                self._validators[url] = {
                    key: value
                    for key, value in (
                        ("etag", resp.headers.get("ETag")),
                        ("modified", resp.headers.get("Last-Modified")),
                    )
                    if value
                }
                return body
        except (aiohttp.ClientError, TimeoutError) as err:
            raise SkitourenguruError(f"{url}: {err}") from err

    def forget(self, url: str) -> None:
        """Beim nächsten Abruf die ganze Datei laden."""
        self._validators.pop(url, None)

    @staticmethod
    def bulletin_url(file_name: str) -> str:
        """Adresse einer Bulletin-Datei."""
        return f"{DATA_URL}/{file_name}"

    @property
    def routes_url(self) -> str:
        """Adresse der Tourendatei."""
        return ROUTES_URL
