"""Einrichtung: ein Eintrag für Skitourenguru, jede Tour als Untereintrag."""

from __future__ import annotations

import logging
from typing import Any

import voluptuous as vol

from homeassistant.config_entries import (
    ConfigEntry,
    ConfigEntryState,
    ConfigFlow,
    ConfigFlowResult,
    ConfigSubentryData,
    ConfigSubentryFlow,
    SubentryFlowResult,
)
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.selector import (
    SelectOptionDict,
    SelectSelector,
    SelectSelectorConfig,
    SelectSelectorMode,
    TextSelector,
)

from .api import (
    SkitourenguruClient,
    SkitourenguruError,
    TourIndexEntry,
    parse_routes,
    parse_tour_id,
    search_index,
)
from .const import CONF_TOUR, CONF_TOUR_ID, DOMAIN, SUBENTRY_TOUR, TOUR_URL

_LOGGER = logging.getLogger(__name__)

STEP_TOUR_SCHEMA = vol.Schema({vol.Required(CONF_TOUR): TextSelector()})
STEP_FIRST_TOUR_SCHEMA = vol.Schema({vol.Optional(CONF_TOUR): TextSelector()})


async def _async_load_index(
    hass: HomeAssistant, entry: ConfigEntry | None
) -> dict[int, TourIndexEntry]:
    """Index aller Touren: aus dem laufenden Eintrag oder frisch geladen."""
    if (
        entry is not None
        and entry.state is ConfigEntryState.LOADED
        and getattr(entry, "runtime_data", None) is not None
        and entry.runtime_data.data is not None
    ):
        return entry.runtime_data.data.routes.index
    client = SkitourenguruClient(async_get_clientsession(hass))
    raw = await client.async_get(client.routes_url, conditional=False)
    snapshot = await hass.async_add_executor_job(parse_routes, raw, set())
    return snapshot.index


def _subentry(entry: TourIndexEntry) -> ConfigSubentryData:
    return ConfigSubentryData(
        data={CONF_TOUR_ID: entry.tour_id},
        subentry_type=SUBENTRY_TOUR,
        title=entry.title,
        unique_id=str(entry.tour_id),
    )


def _options(matches: list[TourIndexEntry]) -> list[SelectOptionDict]:
    return [
        SelectOptionDict(value=str(m.tour_id), label=f"{m.title} (ID {m.tour_id})")
        for m in matches
    ]


class _TourLookup:
    """Gemeinsame Suche: ID, Link oder Name einer Tour."""

    _matches: list[TourIndexEntry]

    def _lookup(
        self, index: dict[int, TourIndexEntry], text: str
    ) -> tuple[list[TourIndexEntry], str | None]:
        """Treffer und ggf. Fehlerschlüssel."""
        tour_id = parse_tour_id(text)
        if tour_id is not None:
            if tour_id in index:
                return [index[tour_id]], None
            return [], "unknown_tour"
        matches = search_index(index, text)
        if not matches:
            return [], "no_match"
        return matches, None


class SkitourenguruConfigFlow(_TourLookup, ConfigFlow, domain=DOMAIN):
    """Skitourenguru einrichten, optional gleich mit der ersten Tour."""

    VERSION = 1

    def __init__(self) -> None:
        self._matches = []

    @classmethod
    @callback
    def async_get_supported_subentry_types(
        cls, config_entry: ConfigEntry
    ) -> dict[str, type[ConfigSubentryFlow]]:
        """Touren lassen sich als Untereinträge hinzufügen."""
        return {SUBENTRY_TOUR: TourSubentryFlow}

    async def async_step_user(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Erste Tour (optional) angeben."""
        errors: dict[str, str] = {}
        if user_input is not None:
            text = (user_input.get(CONF_TOUR) or "").strip()
            try:
                index = await _async_load_index(self.hass, None)
            except SkitourenguruError:
                _LOGGER.exception("Skitourenguru nicht erreichbar")
                errors["base"] = "cannot_connect"
            else:
                if not text:
                    return self.async_create_entry(title="Skitourenguru", data={})
                matches, error = self._lookup(index, text)
                if error:
                    errors[CONF_TOUR] = error
                elif len(matches) == 1:
                    return self._create(matches[0])
                else:
                    self._matches = matches
                    return await self.async_step_select()
        return self.async_show_form(
            step_id="user",
            data_schema=self.add_suggested_values_to_schema(
                STEP_FIRST_TOUR_SCHEMA, user_input
            ),
            errors=errors,
        )

    async def async_step_select(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Eine von mehreren gefundenen Touren auswählen."""
        if user_input is not None:
            chosen = int(user_input[CONF_TOUR_ID])
            for match in self._matches:
                if match.tour_id == chosen:
                    return self._create(match)
        return self.async_show_form(
            step_id="select",
            data_schema=vol.Schema(
                {
                    vol.Required(CONF_TOUR_ID): SelectSelector(
                        SelectSelectorConfig(
                            options=_options(self._matches),
                            mode=SelectSelectorMode.DROPDOWN,
                        )
                    )
                }
            ),
            description_placeholders={"count": str(len(self._matches))},
        )

    def _create(self, tour: TourIndexEntry) -> ConfigFlowResult:
        return self.async_create_entry(
            title="Skitourenguru", data={}, subentries=[_subentry(tour)]
        )


class TourSubentryFlow(_TourLookup, ConfigSubentryFlow):
    """Weitere Tour hinzufügen."""

    def __init__(self) -> None:
        self._matches = []

    async def async_step_user(
        self, user_input: dict[str, Any] | None = None
    ) -> SubentryFlowResult:
        """Tour per ID, Link oder Name angeben."""
        errors: dict[str, str] = {}
        if user_input is not None:
            try:
                index = await _async_load_index(self.hass, self._get_entry())
            except SkitourenguruError:
                _LOGGER.exception("Skitourenguru nicht erreichbar")
                errors["base"] = "cannot_connect"
            else:
                matches, error = self._lookup(index, user_input[CONF_TOUR])
                if error:
                    errors[CONF_TOUR] = error
                elif len(matches) == 1:
                    return self._create(matches[0])
                else:
                    self._matches = matches
                    return await self.async_step_select()
        return self.async_show_form(
            step_id="user",
            data_schema=self.add_suggested_values_to_schema(
                STEP_TOUR_SCHEMA, user_input
            ),
            errors=errors,
            description_placeholders={"example": TOUR_URL.format(tour_id=7972)},
        )

    async def async_step_select(
        self, user_input: dict[str, Any] | None = None
    ) -> SubentryFlowResult:
        """Eine von mehreren gefundenen Touren auswählen."""
        if user_input is not None:
            chosen = int(user_input[CONF_TOUR_ID])
            for match in self._matches:
                if match.tour_id == chosen:
                    return self._create(match)
        return self.async_show_form(
            step_id="select",
            data_schema=vol.Schema(
                {
                    vol.Required(CONF_TOUR_ID): SelectSelector(
                        SelectSelectorConfig(
                            options=_options(self._matches),
                            mode=SelectSelectorMode.DROPDOWN,
                        )
                    )
                }
            ),
            description_placeholders={"count": str(len(self._matches))},
        )

    def _create(self, tour: TourIndexEntry) -> SubentryFlowResult:
        entry = self._get_entry()
        if any(sub.unique_id == str(tour.tour_id) for sub in entry.subentries.values()):
            return self.async_abort(reason="already_configured")
        return self.async_create_entry(
            title=tour.title,
            data={CONF_TOUR_ID: tour.tour_id},
            unique_id=str(tour.tour_id),
        )
