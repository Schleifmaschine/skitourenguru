"""Skitourenguru – aktuelles Lawinenrisiko und Verhältnisse einzelner Skitouren."""

from __future__ import annotations

import logging
from pathlib import Path

from homeassistant.components.http import StaticPathConfig
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.typing import ConfigType
from homeassistant.loader import async_get_integration

from .const import DOMAIN
from .coordinator import SkitourenguruConfigEntry, SkitourenguruCoordinator

_LOGGER = logging.getLogger(__name__)

PLATFORMS = (Platform.SENSOR,)
CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)

CARD_FILE = "skitourenguru-card.js"
CARD_URL = f"/{DOMAIN}/{CARD_FILE}"


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Die Dashboard-Karte bereitstellen."""
    try:
        await _async_register_card(hass)
    except Exception:  # noqa: BLE001 - die Sensoren sollen auch ohne Karte laufen
        _LOGGER.warning("Die Skitourenguru-Karte konnte nicht registriert werden", exc_info=True)
    return True


async def _async_register_card(hass: HomeAssistant) -> None:
    """Karte ausliefern und in jedem Dashboard automatisch laden."""
    folder = Path(__file__).parent / "frontend"
    await hass.http.async_register_static_paths(
        [StaticPathConfig(f"/{DOMAIN}", str(folder), cache_headers=False)]
    )
    if "frontend" not in hass.config.components:
        return
    from homeassistant.components.frontend import add_extra_js_url  # noqa: PLC0415

    integration = await async_get_integration(hass, DOMAIN)
    add_extra_js_url(hass, f"{CARD_URL}?v={integration.version}")


async def async_setup_entry(hass: HomeAssistant, entry: SkitourenguruConfigEntry) -> bool:
    """Config Entry einrichten."""
    coordinator = SkitourenguruCoordinator(hass, entry)
    await coordinator.async_config_entry_first_refresh()
    entry.runtime_data = coordinator

    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    # Neue oder entfernte Touren (Subentries) lösen ein Neuladen aus
    entry.async_on_unload(entry.add_update_listener(_async_reload))
    return True


async def async_unload_entry(hass: HomeAssistant, entry: SkitourenguruConfigEntry) -> bool:
    """Config Entry entladen."""
    return await hass.config_entries.async_unload_platforms(entry, PLATFORMS)


async def _async_reload(hass: HomeAssistant, entry: SkitourenguruConfigEntry) -> None:
    """Nach Änderung der Touren neu laden."""
    await hass.config_entries.async_reload(entry.entry_id)
