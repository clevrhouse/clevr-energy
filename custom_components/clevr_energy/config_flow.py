"""Use the already-scanned Clevr Victron installation by default."""

import voluptuous as vol
from homeassistant import config_entries
from homeassistant.core import callback
from homeassistant.helpers.selector import (BooleanSelector, EntitySelector, EntitySelectorConfig, SelectSelector,
                                            SelectSelectorConfig, SelectSelectorMode, TextSelector)

from . import DOMAIN, house_shape
from .discovery import ARRAY_SUBENTRY, MAX_ARRAYS, PLACES, choose_entry, discover, victron_entries


def dropdown(options, multiple=False):
    return SelectSelector(SelectSelectorConfig(options=[{"value": value, "label": label} for value, label in options],
                                               multiple=multiple, mode=SelectSelectorMode.LIST if multiple else SelectSelectorMode.DROPDOWN))


PLACE_LABELS = {"roof": "Roof", "left": "Left wall", "right": "Right wall", "back": "Back of the house (not drawn, shown as a label)",
                "ground": "Ground mount / carport", "fence": "Fence"}
HOUSE_SHAPES = (("pitched", "Pitched roof"), ("flat", "Flat roof"))
SEASONAL = (("auto", "Automatic: 1 December to 10 January"), ("on", "Always on"), ("off", "Off"))


OPTIONAL_ENTITIES = ("weather", "soc_history", "grid_connected")
FORECAST_DOMAINS = ("victron_remote_monitoring", "solcast_solar", "open_meteo_solar_forecast", "forecast_solar")


class ClevrEnergyFlow(config_entries.ConfigFlow, domain=DOMAIN):
    VERSION = 1

    async def async_step_user(self, user_input=None):
        await self.async_set_unique_id(DOMAIN)
        self._abort_if_unique_id_configured()
        entries = victron_entries(self.hass)
        if not entries:
            return self.async_abort(reason="victron_missing")
        entry = choose_entry(self.hass, user_input.get("victron_entry") if user_input else None)
        if entry is not None:
            return self.async_create_entry(title="Clevr Energy · Sky House", data={"victron_entry": entry.entry_id})
        fields = {vol.Required("victron_entry"): dropdown((entry.entry_id, entry.title) for entry in entries)}
        return self.async_show_form(step_id="user", data_schema=vol.Schema(fields))

    @staticmethod
    @callback
    def async_get_options_flow(config_entry):
        return ClevrEnergyOptions()

    @classmethod
    @callback
    def async_get_supported_subentry_types(cls, config_entry):
        return {ARRAY_SUBENTRY: PvArrayFlow}


class PvArrayFlow(config_entries.ConfigSubentryFlow):
    """One PV array: where it is on the house and which GX devices or sensors measure it."""

    def _arrays(self):
        return [sub for sub in self._get_entry().subentries.values() if sub.subentry_type == ARRAY_SUBENTRY]

    def _devices(self):
        entry = choose_entry(self.hass, self._get_entry().data.get("victron_entry"))
        _, candidates = discover(self.hass, entry, self._get_entry().options)
        return candidates

    async def async_step_user(self, user_input=None):
        if len(self._arrays()) >= MAX_ARRAYS:
            return self.async_abort(reason="too_many_arrays")
        return await self._form("user", user_input, None)

    async def async_step_reconfigure(self, user_input=None):
        return await self._form("reconfigure", user_input, self._get_reconfigure_subentry())

    async def _form(self, step, user_input, current):
        devices = self._devices()
        errors = {}
        if user_input is not None:
            data = {
                "name": (user_input.get("name") or "").strip() or PLACE_LABELS[user_input["place"]].split(" (")[0],
                "place": user_input["place"],
                "devices": [d for d in user_input.get("devices", []) if d in devices],
                "power_sensors": list(user_input.get("power_sensors") or []),
                "energy_sensors": list(user_input.get("energy_sensors") or []),
            }
            taken = {sub.data.get("place") for sub in self._arrays() if current is None or sub.subentry_id != current.subentry_id}
            used = {d for sub in self._arrays() if current is None or sub.subentry_id != current.subentry_id for d in sub.data.get("devices", [])}
            if not (data["devices"] or data["power_sensors"] or data["energy_sensors"]):
                errors["base"] = "no_source"
            elif data["place"] in taken:
                errors["place"] = "place_taken"
            elif used.intersection(data["devices"]):
                errors["devices"] = "device_used"
            if not errors:
                if current is None:
                    return self.async_create_entry(title=data["name"], data=data)
                return self.async_update_and_abort(self._get_entry(), current, title=data["name"], data=data)
        values = user_input or (dict(current.data) if current else {})
        taken = {sub.data.get("place") for sub in self._arrays() if current is None or sub.subentry_id != current.subentry_id}
        free = [place for place in PLACES if place not in taken] or list(PLACES)
        place = values.get("place") if values.get("place") in PLACES else free[0]
        fields = {
            vol.Optional("name", description={"suggested_value": values.get("name")}): TextSelector(),
            vol.Required("place", default=place): dropdown([(p, PLACE_LABELS[p]) for p in PLACES]),
        }
        if devices:
            fields[vol.Optional("devices", default=[d for d in values.get("devices", []) if d in devices])] = dropdown(
                [(key, info["label"]) for key, info in devices.items()], multiple=True)
        fields[vol.Optional("power_sensors", description={"suggested_value": values.get("power_sensors") or None})] = \
            EntitySelector(EntitySelectorConfig(domain="sensor", device_class="power", multiple=True))
        fields[vol.Optional("energy_sensors", description={"suggested_value": values.get("energy_sensors") or None})] = \
            EntitySelector(EntitySelectorConfig(domain="sensor", device_class="energy", multiple=True))
        return self.async_show_form(step_id=step, data_schema=vol.Schema(fields), errors=errors)


class ClevrEnergyOptions(config_entries.OptionsFlow):
    async def async_step_init(self, user_input=None):
        current = self.config_entry.options
        entry = choose_entry(self.hass, self.config_entry.data.get("victron_entry"))
        _, devices = discover(self.hass, entry, current)
        if user_input is not None:
            roof, wall = (user_input.get(f"{part}_device", "auto") for part in ("roof", "wall"))
            if roof == "auto" or roof != wall:
                data = {**current, **user_input}
                if data.get("forecast_entry") == "auto":
                    data.pop("forecast_entry")
                # An emptied entity field means "automatic": drop the old choice.
                for key in OPTIONAL_ENTITIES:
                    if not user_input.get(key):
                        data.pop(key, None)
                return self.async_create_entry(title="", data=data)
            errors = {"base": "same_pv_device"}
        else:
            errors = {}
        values = user_input or current
        fields = {
            vol.Optional("house", default=house_shape(values.get("house"))): dropdown(HOUSE_SHAPES),
            vol.Optional("weather", description={"suggested_value": values.get("weather")}):
                EntitySelector(EntitySelectorConfig(domain="weather")),
            vol.Optional("soc_history", description={"suggested_value": values.get("soc_history")}):
                EntitySelector(EntitySelectorConfig(domain="sensor", device_class="battery")),
            vol.Optional("grid_connected", description={"suggested_value": values.get("grid_connected")}):
                EntitySelector(EntitySelectorConfig(domain=["sensor", "binary_sensor"])),
            vol.Optional("seasonal", default=values.get("seasonal", "auto") if values.get("seasonal") in dict(SEASONAL) else "auto"): dropdown(SEASONAL),
            vol.Optional("demo", default=values.get("demo", False)): BooleanSelector(),
        }
        providers = [entry for entry in self.hass.config_entries.async_entries() if entry.domain in FORECAST_DOMAINS]
        if providers:
            choices = [("auto", "Automatic"), *((entry.entry_id, f"{entry.title or entry.domain} ({entry.domain.replace('_', ' ')})") for entry in providers)]
            chosen = values.get("forecast_entry", "auto")
            fields[vol.Optional("forecast_entry", default=chosen if chosen in dict(choices) else "auto")] = dropdown(choices)
        has_arrays = any(sub.subentry_type == ARRAY_SUBENTRY for sub in getattr(self.config_entry, "subentries", {}).values())
        if len(devices) >= 2 and not has_arrays:
            options = [("auto", "Auto-detect by Victron device name"), *((key, info["label"]) for key, info in devices.items())]
            for role in ("roof_device", "wall_device"):
                default = values.get(role, "auto")
                fields[vol.Optional(role, default=default if default in devices else "auto")] = dropdown(options)
        return self.async_show_form(step_id="init", data_schema=vol.Schema(fields), errors=errors)
