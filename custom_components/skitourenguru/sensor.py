"""Sensoren je Tour (Lawinenrisiko, Schnee, Gefahrenstufe) und für den Datenstand."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from homeassistant.components.sensor import (
    SensorDeviceClass,
    SensorEntity,
    SensorEntityDescription,
    SensorStateClass,
)
from homeassistant.config_entries import ConfigSubentry
from homeassistant.const import PERCENTAGE, EntityCategory, UnitOfLength
from homeassistant.core import HomeAssistant
from homeassistant.helpers.device_registry import DeviceEntryType, DeviceInfo
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import (
    ASPECTS,
    ATTRIBUTION,
    CONF_TOUR_ID,
    DANGER_LEVELS,
    DIFFICULTY_SCALE,
    DOMAIN,
    POPULARITY_SCALE,
    RISK_ELEVATED,
    RISK_HIGH,
    RISK_LEVELS,
    RISK_LOW,
    ROUTE_TYPES,
    STATUSES,
    SUBENTRY_TOUR,
    TOUR_URL,
    TYPICAL_BULLETINS,
)
from .coordinator import (
    SkitourenguruConfigEntry,
    SkitourenguruCoordinator,
    SkitourenguruData,
)

PARALLEL_UPDATES = 0

type Props = dict[str, Any]


# --- Werte aus den Tourdaten ------------------------------------------------


def _risk(tour: Props) -> float | None:
    risk = tour.get("risk")
    return float(risk) if isinstance(risk, (int, float)) else None


def _current_risk(tour: Props, data: SkitourenguruData) -> float | None:
    """Risiko nur, solange die Bewertung gilt (sonst unbekannt)."""
    return _risk(tour) if data.is_valid else None


def risk_level(risk: float | None) -> str | None:
    """Kategorie laut Skitourenguru: 0–1 tief, 1–2 erhöht, ab 2 hoch."""
    if risk is None:
        return None
    if risk < 1:
        return RISK_LOW
    if risk < 2:
        return RISK_ELEVATED
    return RISK_HIGH


def _route_type(tour: Props) -> int:
    rt = tour.get("rt")
    return rt if isinstance(rt, int) else 0


def _difficulty(tour: Props) -> str | None:
    """Manuelle Bewertung, sonst die automatische."""
    manual = tour.get("diff") or 0
    value = manual or tour.get("ad") or 0
    label = DIFFICULTY_SCALE.get(value)
    if label is None:
        return None
    return f"{label} ({'manuell' if manual else 'automatisch'})"


def _snow(tour: Props, index: int) -> int | None:
    snow = tour.get("snow")
    if isinstance(snow, list) and len(snow) > index and isinstance(snow[index], (int, float)):
        return int(snow[index])
    return None


def _wildlife(tour: Props) -> str | None:
    wild = tour.get("wild")
    if not isinstance(wild, (int, float)) or wild == 0:
        return None
    if wild < 0:
        return "Route quert ein Wildschutzgebiet"
    if wild < 200:
        return f"Wildschutzgebiet {int(wild)} m neben der Route"
    return None


def _risk_attributes(tour: Props, data: SkitourenguruData) -> dict[str, Any]:
    route_type = _route_type(tour)
    ratings = tour.get("sri")
    attrs: dict[str, Any] = {
        "status": data.status(),
        "category": risk_level(_current_risk(tour, data)),
        # Bei Hüttenzu- und -abstiegen wird nur eine Richtung bewertet
        "assessment": "↑ und ↓" if route_type == 0 else "↑ oder ↓",
        "route_type": ROUTE_TYPES.get(route_type),
        "summit": tour.get("stop"),
        "summit_elevation": tour.get("stopEle"),
        "start": tour.get("start"),
        "start_elevation": tour.get("startEle"),
        "elevation_gain": tour.get("ele"),
        "length": tour.get("len"),
        "ascent_time": tour.get("time"),
        "difficulty": _difficulty(tour),
        "popularity": POPULARITY_SCALE.get(tour.get("pop") or 2),
        "wildlife": _wildlife(tour),
        "valid_from": data.routes.valid_from,
        "valid_to": data.routes.valid_to,
        "url": TOUR_URL.format(tour_id=tour.get("id")),
    }
    # Die typischen Bewertungen hängen nicht vom aktuellen Bulletin ab
    if isinstance(ratings, list) and len(ratings) == len(TYPICAL_BULLETINS):
        attrs["typical_ratings"] = dict(zip(TYPICAL_BULLETINS, ratings, strict=True))
    return {key: value for key, value in attrs.items() if value is not None}


def _snow_attributes(tour: Props, data: SkitourenguruData) -> dict[str, Any]:
    attrs = {
        "minimum": _snow(tour, 0),
        "maximum": _snow(tour, 1),
        "coverage": _snow(tour, 4),
        "measured": data.routes.snow_date,
    }
    return {key: value for key, value in attrs.items() if value is not None}


def _aspect_text(aspects: list[str]) -> str | None:
    if not aspects:
        return None
    if len(aspects) == len(ASPECTS):
        return "alle"
    return ", ".join(aspects)


def _region_attributes(tour: Props, data: SkitourenguruData) -> dict[str, Any]:
    region = data.regions.get(tour.get("areaid")) or {}
    if not region:
        return {}
    level = data.region_level(int(tour["id"]))
    attrs = {
        "level_name": DANGER_LEVELS.get(level) if level else None,
        "region": region.get("name"),
        "level_core": region.get("level_core"),
        "level_outside": region.get("level_outside"),
        "core_from": region.get("core_from"),
        "core_to": region.get("core_to"),
        "core_aspects": _aspect_text(region.get("core_aspects") or []),
        "problems": ", ".join(region.get("problems") or []) or None,
        "summary": region.get("summary"),
        "published": region.get("published"),
        "valid_to": region.get("valid_to"),
        "url": region.get("url"),
    }
    return {key: value for key, value in attrs.items() if value is not None}


def _crux_count(tour: Props, data: SkitourenguruData) -> int | None:
    terrain = data.terrain.get(int(tour["id"]))
    return len(terrain["cruxes"]) if terrain else None


def _crux_attributes(tour: Props, data: SkitourenguruData) -> dict[str, Any]:
    terrain = data.terrain.get(int(tour["id"]))
    if not terrain:
        return {}
    attrs = {
        "cruxes": terrain["cruxes"],
        "highest_class": max((c["class"] or 0 for c in terrain["cruxes"]), default=None) or None,
        "ski_depot": terrain["ski_depot"],
        "track_length": terrain["track_length"],
        "profile": terrain["profile"],
    }
    return {key: value for key, value in attrs.items() if value is not None}


# --- Beschreibungen ---------------------------------------------------------


@dataclass(frozen=True, kw_only=True)
class TourSensorDescription(SensorEntityDescription):
    """Sensor einer Tour."""

    value_fn: Callable[[Props, SkitourenguruData], Any]
    attrs_fn: Callable[[Props, SkitourenguruData], dict[str, Any]] | None = None


TOUR_SENSORS: tuple[TourSensorDescription, ...] = (
    TourSensorDescription(
        key="risk",
        translation_key="risk",
        state_class=SensorStateClass.MEASUREMENT,
        suggested_display_precision=2,
        value_fn=_current_risk,
        attrs_fn=_risk_attributes,
    ),
    TourSensorDescription(
        key="risk_level",
        translation_key="risk_level",
        device_class=SensorDeviceClass.ENUM,
        options=RISK_LEVELS,
        value_fn=lambda tour, data: risk_level(_current_risk(tour, data)),
    ),
    TourSensorDescription(
        key="snow_depth",
        translation_key="snow_depth",
        device_class=SensorDeviceClass.DISTANCE,
        native_unit_of_measurement=UnitOfLength.CENTIMETERS,
        state_class=SensorStateClass.MEASUREMENT,
        suggested_display_precision=0,
        value_fn=lambda tour, _: _snow(tour, 2),
        attrs_fn=_snow_attributes,
    ),
    TourSensorDescription(
        key="snow_coverage",
        translation_key="snow_coverage",
        native_unit_of_measurement=PERCENTAGE,
        state_class=SensorStateClass.MEASUREMENT,
        suggested_display_precision=0,
        value_fn=lambda tour, _: _snow(tour, 4),
    ),
    TourSensorDescription(
        key="danger_level",
        translation_key="danger_level",
        state_class=SensorStateClass.MEASUREMENT,
        value_fn=lambda tour, data: data.region_level(int(tour["id"])),
        attrs_fn=_region_attributes,
    ),
    TourSensorDescription(
        key="cruxes",
        translation_key="cruxes",
        value_fn=_crux_count,
        attrs_fn=_crux_attributes,
    ),
    TourSensorDescription(
        key="difficulty",
        translation_key="difficulty",
        entity_category=EntityCategory.DIAGNOSTIC,
        value_fn=lambda tour, _: _difficulty(tour),
    ),
)


@dataclass(frozen=True, kw_only=True)
class StatusSensorDescription(SensorEntityDescription):
    """Sensor zum Datenstand von Skitourenguru."""

    value_fn: Callable[[SkitourenguruData], datetime | str | None]


STATUS_SENSORS: tuple[StatusSensorDescription, ...] = (
    StatusSensorDescription(
        key="status",
        translation_key="status",
        device_class=SensorDeviceClass.ENUM,
        options=STATUSES,
        value_fn=lambda data: data.status(),
    ),
    StatusSensorDescription(
        key="valid_to",
        translation_key="valid_to",
        device_class=SensorDeviceClass.TIMESTAMP,
        value_fn=lambda data: data.routes.valid_to,
    ),
    StatusSensorDescription(
        key="calculated",
        translation_key="calculated",
        device_class=SensorDeviceClass.TIMESTAMP,
        entity_category=EntityCategory.DIAGNOSTIC,
        value_fn=lambda data: data.routes.generated,
    ),
)


# --- Einrichtung ------------------------------------------------------------


async def async_setup_entry(
    hass: HomeAssistant,
    entry: SkitourenguruConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Sensoren für den Datenstand und für jede Tour anlegen."""
    coordinator = entry.runtime_data
    async_add_entities(
        SkitourenguruStatusSensor(coordinator, description)
        for description in STATUS_SENSORS
    )
    for subentry in entry.subentries.values():
        if subentry.subentry_type != SUBENTRY_TOUR:
            continue
        async_add_entities(
            (
                SkitourenguruTourSensor(coordinator, subentry, description)
                for description in TOUR_SENSORS
            ),
            config_subentry_id=subentry.subentry_id,
        )


class SkitourenguruStatusSensor(CoordinatorEntity[SkitourenguruCoordinator], SensorEntity):
    """Gültigkeit und Berechnungszeit der aktuellen Bewertung."""

    _attr_attribution = ATTRIBUTION
    _attr_has_entity_name = True
    entity_description: StatusSensorDescription

    def __init__(
        self, coordinator: SkitourenguruCoordinator, description: StatusSensorDescription
    ) -> None:
        super().__init__(coordinator)
        self.entity_description = description
        entry_id = coordinator.config_entry.entry_id
        self._attr_unique_id = f"{entry_id}_{description.key}"
        self._attr_device_info = DeviceInfo(
            entry_type=DeviceEntryType.SERVICE,
            identifiers={(DOMAIN, entry_id)},
            manufacturer="Skitourenguru",
            name="Skitourenguru",
            configuration_url="https://www.skitourenguru.com",
        )

    @property
    def native_value(self) -> datetime | str | None:
        return self.entity_description.value_fn(self.coordinator.data)

    @property
    def extra_state_attributes(self) -> dict[str, Any] | None:
        if self.entity_description.key != "valid_to":
            return None
        routes = self.coordinator.data.routes
        attrs = {
            "valid_from": routes.valid_from,
            "bulletin": routes.bulletin_file,
            "revision": routes.revision,
        }
        return {key: value for key, value in attrs.items() if value is not None}


class SkitourenguruTourSensor(CoordinatorEntity[SkitourenguruCoordinator], SensorEntity):
    """Ein Wert einer Skitour."""

    _attr_attribution = ATTRIBUTION
    _attr_has_entity_name = True
    # Das Höhenprofil ist groß und ändert sich nicht: nicht in die Datenbank
    _unrecorded_attributes = frozenset({"profile"})
    entity_description: TourSensorDescription

    def __init__(
        self,
        coordinator: SkitourenguruCoordinator,
        subentry: ConfigSubentry,
        description: TourSensorDescription,
    ) -> None:
        super().__init__(coordinator)
        self.entity_description = description
        self._tour_id = int(subentry.data[CONF_TOUR_ID])
        self._attr_unique_id = f"tour_{self._tour_id}_{description.key}"
        tour = coordinator.data.tour(self._tour_id) or {}
        index = coordinator.data.routes.index.get(self._tour_id)
        stop = tour.get("stop") or (index.stop if index else None)
        start = tour.get("start") or (index.start if index else None)
        name = f"{stop} von {start}" if stop and start else subentry.title
        model = ROUTE_TYPES.get(_route_type(tour)) if tour else None
        self._attr_device_info = DeviceInfo(
            entry_type=DeviceEntryType.SERVICE,
            identifiers={(DOMAIN, f"tour_{self._tour_id}")},
            manufacturer="Skitourenguru",
            model=model,
            model_id=str(self._tour_id),
            name=name,
            configuration_url=TOUR_URL.format(tour_id=self._tour_id),
        )

    @property
    def _tour(self) -> Props | None:
        return self.coordinator.data.tour(self._tour_id)

    @property
    def available(self) -> bool:
        return super().available and self._tour is not None

    @property
    def native_value(self) -> Any:
        tour = self._tour
        if tour is None:
            return None
        return self.entity_description.value_fn(tour, self.coordinator.data)

    @property
    def extra_state_attributes(self) -> dict[str, Any] | None:
        tour = self._tour
        if tour is None or self.entity_description.attrs_fn is None:
            return None
        return self.entity_description.attrs_fn(tour, self.coordinator.data)
