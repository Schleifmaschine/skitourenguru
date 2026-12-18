"""Datenabruf für alle Touren eines Config Entries."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import datetime
import logging
from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.event import async_track_point_in_utc_time
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed
from homeassistant.util import dt as dt_util

from .api import (
    RoutesSnapshot,
    SkitourenguruClient,
    SkitourenguruError,
    parse_bulletin,
    parse_routes,
    parse_terrain,
)
from .const import (
    CONF_TOUR_ID,
    CRUXES_URL,
    DOMAIN,
    GPX_URL,
    INVALID_AFTER,
    STATUS_EXPIRED,
    STATUS_INVALID,
    STATUS_VALID,
    SKI_DEPOTS_URL,
    SUBENTRY_TOUR,
    TERRAIN_INTERVAL,
    UPDATE_INTERVAL,
)

_LOGGER = logging.getLogger(__name__)

type SkitourenguruConfigEntry = ConfigEntry[SkitourenguruCoordinator]


@dataclass(slots=True)
class SkitourenguruData:
    """Aktueller Stand: Tourendatei und Lawinenregionen der Touren."""

    routes: RoutesSnapshot
    regions: dict[int, dict[str, Any]] = field(default_factory=dict)
    # Höhenprofil, Schlüsselstellen und Skidepot je Tour
    terrain: dict[int, dict[str, Any]] = field(default_factory=dict)

    def tour(self, tour_id: int) -> dict[str, Any] | None:
        """Volle Daten einer Tour."""
        return self.routes.tours.get(tour_id)

    def region_level(self, tour_id: int, now: datetime | None = None) -> int | None:
        """Gefahrenstufe der Region, solange ihr Bulletin gilt."""
        region = self.region(tour_id)
        if not region:
            return None
        valid_to = region.get("valid_to")
        if isinstance(valid_to, datetime) and (now or dt_util.utcnow()) >= valid_to:
            return None
        return region.get("level")

    def region(self, tour_id: int) -> dict[str, Any] | None:
        """Lawinenregion, in der die Tour liegt."""
        tour = self.tour(tour_id)
        if not tour:
            return None
        return self.regions.get(tour.get("areaid"))

    def status(self, now: datetime | None = None) -> str:
        """Gültigkeit der Bewertungen, wie sie die Webseite anzeigt."""
        valid_to = self.routes.valid_to
        if valid_to is None:
            return STATUS_INVALID
        now = now or dt_util.utcnow()
        if now >= valid_to + INVALID_AFTER:
            return STATUS_INVALID
        if now >= valid_to:
            return STATUS_EXPIRED
        return STATUS_VALID

    @property
    def is_valid(self) -> bool:
        """Bewertungen dürfen angezeigt werden."""
        return self.status() == STATUS_VALID


class SkitourenguruCoordinator(DataUpdateCoordinator[SkitourenguruData]):
    """Lädt die Tourendatei von Skitourenguru und das passende Bulletin."""

    config_entry: SkitourenguruConfigEntry

    def __init__(self, hass: HomeAssistant, entry: SkitourenguruConfigEntry) -> None:
        super().__init__(
            hass,
            _LOGGER,
            config_entry=entry,
            name=DOMAIN,
            update_interval=UPDATE_INTERVAL,
        )
        self.client = SkitourenguruClient(async_get_clientsession(hass))
        self._bulletin_file: str | None = None
        self._terrain: dict[int, dict[str, Any]] = {}
        self._terrain_loaded: dict[int, datetime] = {}
        self._unsub_expiry: list[Callable[[], None]] = []

    @property
    def tour_ids(self) -> set[int]:
        """IDs aller eingerichteten Touren."""
        return {
            int(sub.data[CONF_TOUR_ID])
            for sub in self.config_entry.subentries.values()
            if sub.subentry_type == SUBENTRY_TOUR
        }

    async def _async_update_data(self) -> SkitourenguruData:
        previous = self.data
        wanted = self.tour_ids
        try:
            raw = await self.client.async_get(self.client.routes_url)
        except SkitourenguruError as err:
            raise UpdateFailed(f"Tourendatei nicht erreichbar: {err}") from err

        if raw is None and previous is not None:
            routes = previous.routes
        else:
            if raw is None:
                # 304 ohne eigene Daten (sollte nicht vorkommen): ganz neu laden
                self.client.forget(self.client.routes_url)
                raw = await self.client.async_get(self.client.routes_url)
            try:
                routes = await self.hass.async_add_executor_job(parse_routes, raw, wanted)
            except SkitourenguruError as err:
                raise UpdateFailed(str(err)) from err
            missing = wanted - routes.tours.keys()
            if missing:
                _LOGGER.warning(
                    "Skitourenguru kennt diese Touren nicht mehr: %s",
                    ", ".join(str(m) for m in sorted(missing)),
                )

        regions = previous.regions if previous else {}
        regions = await self._async_update_regions(routes, regions)
        await self._async_update_terrain(wanted & routes.tours.keys())
        data = SkitourenguruData(
            routes=routes,
            regions=regions,
            terrain={tid: self._terrain[tid] for tid in wanted if tid in self._terrain},
        )
        self._schedule_expiry(data)
        return data

    def _schedule_expiry(self, data: SkitourenguruData) -> None:
        """Entities genau dann neu zeichnen, wenn Bewertung oder Bulletin ablaufen."""
        self._cancel_expiry()
        now = dt_util.utcnow()
        moments = {
            moment
            for region in data.regions.values()
            if isinstance(moment := region.get("valid_to"), datetime)
        }
        if data.routes.valid_to is not None:
            moments |= {data.routes.valid_to, data.routes.valid_to + INVALID_AFTER}
        for moment in sorted(m for m in moments if m > now):
            self._unsub_expiry.append(
                async_track_point_in_utc_time(self.hass, self._handle_expiry, moment)
            )

    @callback
    def _handle_expiry(self, _now: datetime) -> None:
        self.async_update_listeners()

    @callback
    def _cancel_expiry(self) -> None:
        while self._unsub_expiry:
            self._unsub_expiry.pop()()

    async def async_shutdown(self) -> None:
        """Zeitpunkte beim Entladen verwerfen."""
        self._cancel_expiry()
        await super().async_shutdown()

    async def _async_update_terrain(self, tour_ids: set[int]) -> None:
        """Track, Schlüsselstellen und Skidepot einmal am Tag je Tour laden.

        Fehler hier lassen die übrigen Werte stehen; es bleibt der letzte Stand.
        """
        now = dt_util.utcnow()
        for tour_id in sorted(tour_ids):
            loaded = self._terrain_loaded.get(tour_id)
            if loaded is not None and now - loaded < TERRAIN_INTERVAL:
                continue
            try:
                gpx = await self.client.async_get(
                    GPX_URL.format(tour_id=tour_id),
                    conditional=False,
                    accept="application/gpx+xml, application/xml, */*",
                )
                cruxes = await self.client.async_get(
                    CRUXES_URL.format(tour_id=tour_id), conditional=False, missing_ok=True
                )
                depots = await self.client.async_get(
                    SKI_DEPOTS_URL.format(tour_id=tour_id), conditional=False, missing_ok=True
                )
                if not gpx:
                    raise SkitourenguruError("GPX-Track ist leer")
                terrain = await self.hass.async_add_executor_job(
                    parse_terrain, gpx, cruxes, depots
                )
            except SkitourenguruError as err:
                _LOGGER.warning("Schlüsselstellen der Tour %s nicht geladen: %s", tour_id, err)
                # Nicht bei jedem Abruf neu versuchen, aber bald wieder
                self._terrain_loaded[tour_id] = now - TERRAIN_INTERVAL + UPDATE_INTERVAL * 4
                continue
            self._terrain[tour_id] = terrain
            self._terrain_loaded[tour_id] = now
        for tour_id in set(self._terrain) - tour_ids:
            self._terrain.pop(tour_id, None)
            self._terrain_loaded.pop(tour_id, None)

    async def _async_update_regions(
        self, routes: RoutesSnapshot, regions: dict[int, dict[str, Any]]
    ) -> dict[int, dict[str, Any]]:
        """Bulletin laden, wenn es neu ist. Fehler hier lassen das Risiko stehen."""
        area_ids = {
            int(tour["areaid"])
            for tour in routes.tours.values()
            if isinstance(tour.get("areaid"), int)
        }
        if not area_ids or not routes.bulletin_file:
            return {}
        url = self.client.bulletin_url(routes.bulletin_file)
        if routes.bulletin_file != self._bulletin_file or not area_ids <= regions.keys():
            self.client.forget(url)
        try:
            raw = await self.client.async_get(url)
        except SkitourenguruError as err:
            _LOGGER.warning("Lawinenbulletin nicht erreichbar: %s", err)
            return regions
        if raw is None:
            return regions
        language = (self.hass.config.language or "de").split("-")[0]
        try:
            parsed = await self.hass.async_add_executor_job(
                parse_bulletin, raw, area_ids, language
            )
        except SkitourenguruError as err:
            _LOGGER.warning("Lawinenbulletin nicht lesbar: %s", err)
            return regions
        self._bulletin_file = routes.bulletin_file
        return parsed
