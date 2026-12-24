"""Sky House presentation layer for the existing Clevr Victron integration."""

import asyncio
from datetime import date
import math
from pathlib import Path

import voluptuous as vol
from homeassistant.components import frontend, panel_custom, websocket_api
from homeassistant.components.http import StaticPathConfig
from homeassistant.helpers.storage import Store

from .discovery import ARRAY_SUBENTRY, PLACES, choose_entry, discover, legacy_arrays, resolve_arrays, victron_entries

DOMAIN = "clevr_energy"
PANEL = "clevr-energy"
VERSION = "0.8.2"
# Every file of a release lives under its own versioned URL, so a browser can never
# combine a new main module with stale cached copies of the modules it imports.
STATIC = f"/clevr_energy_static/{VERSION}"
MODULE = f"{STATIC}/clevr-sky-house.js"
# Unversioned path kept for dashboard card resources added before 0.1.5.
ASSETS = "/clevr_energy_assets"


async def async_setup(hass, config):
    """Serve the static UI and register authenticated settings endpoints."""
    await hass.http.async_register_static_paths([
        StaticPathConfig(STATIC, str(Path(__file__).parent / "frontend"), True),
        StaticPathConfig(ASSETS, str(Path(__file__).parent / "frontend"), False),
    ])
    hass.data[DOMAIN] = {
        "store": Store(hass, 1, f"{DOMAIN}.payback"),
        "lock": asyncio.Lock(),
    }
    websocket_api.async_register_command(hass, ws_settings)
    websocket_api.async_register_command(hass, ws_save_payback)
    websocket_api.async_register_command(hass, ws_solar_forecast)
    return True


async def async_setup_entry(hass, entry):
    """Expose the Sky House sidebar view."""
    await panel_custom.async_register_panel(
        hass, PANEL, "clevr-sky-house-panel", sidebar_title="Clevr Energy",
        sidebar_icon="mdi:solar-power-variant", module_url=MODULE,
    )
    entry.async_on_unload(entry.add_update_listener(_reload))
    return True


async def _reload(hass, entry):
    await hass.config_entries.async_reload(entry.entry_id)


async def async_unload_entry(hass, entry):
    frontend.async_remove_panel(hass, PANEL)
    return True


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/settings"})
@websocket_api.async_response
async def ws_settings(hass, connection, msg):
    entries = hass.config_entries.async_entries(DOMAIN)
    selected = entries[0] if entries else None
    options = dict(selected.options) if selected else {}
    victron = choose_entry(hass, selected.data.get("victron_entry") if selected else None)
    found, candidates = discover(hass, victron, options)
    mappings = {**found, **options}
    mappings["house"] = house_shape(options.get("house"))
    specs = [dict(sub.data, name=sub.data.get("name") or sub.title) for sub in (selected.subentries.values() if selected else [])
             if sub.subentry_type == ARRAY_SUBENTRY]
    mappings["arrays"] = resolve_arrays(victron, candidates, specs) if specs else legacy_arrays(found, mappings["house"])
    mappings["arrays_configured"] = bool(specs)
    if len(victron_entries(hass)) > 1:
        mappings["site_scoped_statistics"] = True
    if victron is None:
        mappings["discovery_missing"] = True
    runtime = hass.data[DOMAIN]
    async with runtime["lock"]:
        payback = await runtime["store"].async_load() or {}
    connection.send_result(msg["id"], {"mapping": mappings, "payback": payback})


def house_shape(value):
    """Roof shape of the drawn house. Older releases called them "generic" and "mine"."""
    return {"mine": "flat", "generic": "pitched"}.get(value, value if value in ("flat", "pitched") else "pitched")


def _price(value, key):
    """'' or a finite, non-negative price as a string."""
    if value in ("", None):
        return ""
    result = float(value)
    if not math.isfinite(result) or result < 0:
        raise ValueError(f"Invalid {key}")
    return str(result)


def clean_upgrade(value):
    """The solar upgrade: its cost, date, the places of the PV arrays it added (or its share, %), and earlier kWh."""
    if value is None:
        return None
    if not isinstance(value, dict):
        raise ValueError("Invalid solar upgrade")
    cost = _price(value.get("cost"), "upgrade cost")
    if cost and float(cost) == 0:
        raise ValueError("Invalid upgrade cost")
    day = value.get("comm") or ""
    arrays = value.get("arrays") or []
    if not isinstance(arrays, list) or any(place not in PLACES for place in arrays):
        raise ValueError("Invalid upgrade arrays")
    share = _price(value.get("share"), "upgrade share")
    if share and float(share) > 100:
        raise ValueError("Invalid upgrade share")
    return {"cost": cost, "comm": date.fromisoformat(day).isoformat() if day else "",
            "arrays": list(dict.fromkeys(arrays)), "share": share, "pre": _price(value.get("pre"), "upgrade energy")}


def clean_battery_upgrade(value):
    """Battery capacity added later: its cost, date, the kWh added and the total kWh since then."""
    if value is None:
        return None
    if not isinstance(value, dict):
        raise ValueError("Invalid battery upgrade")
    clean = {key: _price(value.get(key), f"battery upgrade {key}") for key in ("cost", "add", "total")}
    if any(text and float(text) == 0 for text in clean.values()):
        raise ValueError("Invalid battery upgrade")
    day = value.get("comm") or ""
    return {**clean, "comm": date.fromisoformat(day).isoformat() if day else ""}


def clean_payback(values):
    """Store only validated payback assumptions from the dashboard.

    Battery: pCost / pComm, plus batUp for capacity added later. Solar: solCost / solComm, plus solUp for an upgrade.
    Tariffs are a list of periods. Each ends on its "until" date, and the last one (the current tariff) has none.
    Older releases sent a single pImp / pExp / pPgc, which become one period.
    """
    clean = {}
    cost = values.get("pCost", "")
    clean["pCost"] = _price(cost, "pCost")
    if clean["pCost"] and float(clean["pCost"]) == 0:
        raise ValueError("Invalid pCost")
    day = values.get("pComm", "")
    clean["pComm"] = date.fromisoformat(day).isoformat() if day else ""
    clean["batUp"] = clean_battery_upgrade(values.get("batUp"))
    # Solar has its own installed cost and commissioning date; the tariffs are shared.
    clean["solCost"] = _price(values.get("solCost", ""), "solCost")
    if clean["solCost"] and float(clean["solCost"]) == 0:
        raise ValueError("Invalid solCost")
    day = values.get("solComm", "")
    clean["solComm"] = date.fromisoformat(day).isoformat() if day else ""
    clean["solPre"] = _price(values.get("solPre", ""), "solPre")
    clean["solUp"] = clean_upgrade(values.get("solUp"))
    tariffs = values.get("tariffs")
    if tariffs is None:
        tariffs = [{"until": "", "imp": values.get("pImp", ""), "exp": values.get("pExp", ""), "pgc": values.get("pPgc", "")}]
    if not isinstance(tariffs, list) or not 1 <= len(tariffs) <= 60:
        raise ValueError("Invalid tariffs")
    periods, previous = [], None
    for index, tariff in enumerate(tariffs):
        if not isinstance(tariff, dict):
            raise ValueError("Invalid tariff")
        last = index == len(tariffs) - 1
        until = "" if last else str(tariff.get("until") or "")
        if until:
            until_day = date.fromisoformat(until)
            if previous is not None and until_day <= previous:
                raise ValueError("Tariff end dates must increase")
            previous, until = until_day, until_day.isoformat()
        periods.append({"until": until, "imp": _price(tariff.get("imp"), "imp"),
                        "exp": _price(tariff.get("exp"), "exp"), "pgc": _price(tariff.get("pgc"), "pgc")})
    clean["tariffs"] = periods
    currency = str(values.get("pCur") or "")
    if currency and not (len(currency) == 3 and currency.isalpha() and currency.isupper()):
        raise ValueError("Invalid currency")
    clean["pCur"] = currency
    for key, default in (("sShare", 90), ("dShare", 100)):
        value = float(values.get(key, default))
        if not math.isfinite(value) or not 0 <= value <= 100:
            raise ValueError(f"Invalid {key}")
        clean[key] = value
    return clean


@websocket_api.require_admin
@websocket_api.websocket_command({
    vol.Required("type"): f"{DOMAIN}/save_payback", vol.Required("values"): dict,
})
@websocket_api.async_response
async def ws_save_payback(hass, connection, msg):
    try:
        values = clean_payback(msg["values"])
    except (TypeError, ValueError, OverflowError):
        connection.send_error(msg["id"], "invalid_input", "Check the payback inputs.")
        return
    runtime = hass.data[DOMAIN]
    async with runtime["lock"]:
        await runtime["store"].async_save(values)
    connection.send_result(msg["id"], values)


# Preferred forecast providers when the Energy dashboard links none. VRM first: it is
# the forecast the Clevr Victron snapshot already reports.
FORECAST_PRIORITY = ("victron_remote_monitoring", "solcast_solar", "open_meteo_solar_forecast", "forecast_solar")


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/solar_forecast"})
@websocket_api.async_response
async def ws_solar_forecast(hass, connection, msg):
    """Hourly solar forecast (Wh per hour) from an Energy forecast provider.

    Order: the provider chosen in the options, the providers linked to solar sources in
    the Energy dashboard (summed, as the Energy dashboard does), then the first loaded
    provider in FORECAST_PRIORITY.
    """
    try:
        from homeassistant.components.energy.data import async_get_manager
        from homeassistant.components.energy.websocket_api import async_get_energy_platforms
        platforms = await async_get_energy_platforms(hass)
    except Exception:  # Energy integration not loaded
        connection.send_result(msg["id"], {"source": None, "wh_hours": {}})
        return
    entries = hass.config_entries.async_entries(DOMAIN)
    chosen = entries[0].options.get("forecast_entry") if entries else None
    candidates = []
    if chosen:
        candidates = [[chosen]]
    else:
        linked = []
        try:
            manager = await async_get_manager(hass)
            for source in (manager.data or {}).get("energy_sources", []):
                if source.get("type") == "solar" and source.get("config_entry_solar_forecast"):
                    linked += [entry for entry in source["config_entry_solar_forecast"] if entry not in linked]
        except Exception:
            linked = []
        if linked:
            candidates.append(linked)
        loaded = [entry for entry in hass.config_entries.async_entries() if entry.domain in platforms and entry.state.name == "LOADED"]
        loaded.sort(key=lambda entry: FORECAST_PRIORITY.index(entry.domain) if entry.domain in FORECAST_PRIORITY else len(FORECAST_PRIORITY))
        candidates += [[entry.entry_id] for entry in loaded]
    for group in candidates:
        total, titles = {}, []
        for entry_id in group:
            entry = hass.config_entries.async_get_entry(entry_id)
            if entry is None or entry.domain not in platforms:
                continue
            try:
                forecast = await platforms[entry.domain](hass, entry_id)
            except Exception:
                forecast = None
            hours = (forecast or {}).get("wh_hours") or {}
            if not hours:
                continue
            titles.append(entry.title or entry.domain)
            for stamp, value in hours.items():
                if isinstance(value, (int, float)) and math.isfinite(value):
                    total[stamp] = total.get(stamp, 0) + value
        if total:
            connection.send_result(msg["id"], {"source": " + ".join(titles), "wh_hours": total})
            return
    connection.send_result(msg["id"], {"source": None, "wh_hours": {}})
