"""Resolve the sensor plan already configured by Clevr Victron."""

import re
import unicodedata

from homeassistant.config_entries import ConfigEntryState
from homeassistant.helpers import entity_registry as er

VICTRON_DOMAIN = "clevr_victron"
PV_PATH = {"pvinverter": "Ac/Power", "solarcharger": "Yield/Power"}
FEEDS = {"snapshot": "live_snapshot", "energy_snapshot": "energy_snapshot", "pv_ac_power": "ac_pv_power", "pv_mppt_power": "mppt_power",
         "battery_soc": "battery_soc"}
ARRAY_LABELS = {"roof": {"roof", "rooftop", "acoperis", "toit", "dach"}, "wall": {"wall", "vertical", "perete", "fatada", "facade", "fassade"}}


# Where a PV array can be drawn. "back" sits behind the house and is shown as a labelled badge.
PLACES = ("roof", "left", "right", "back", "ground", "fence")
MAX_ARRAYS = 6
ARRAY_SUBENTRY = "pv_array"


def short_label(candidate):
    """Device name without the GX service path: "Fronius Symo · pvinverter/20" -> "Fronius Symo"."""
    return candidate.get("label", "").split(" \u00b7 ")[0]


def resolve_arrays(entry, candidates, specs):
    """Turn user-defined PV arrays into the power and energy entities the panel reads.

    Each spec: name, place, devices (GX sources such as "pvinverter/20"), power_sensors, energy_sensors.
    When an array holds every PV inverter (or every MPPT) and nothing else, its live power comes from
    the matching aggregate in the Clevr Victron snapshot, so the flows balance with the total.
    """
    inventory = (entry.data.get("inventory", {}).get("devices", []) if entry else [])
    by_service = {service: {f"{service}/{d['instance']}" for d in inventory if d.get("service") == service}
                  for service in PV_PATH}
    arrays = []
    for spec in specs[:MAX_ARRAYS]:
        devices = [d for d in spec.get("devices", []) if d in candidates]
        sensors = [s for s in spec.get("power_sensors", []) if isinstance(s, str) and s]
        energy_sensors = [s for s in spec.get("energy_sensors", []) if isinstance(s, str) and s]
        if not devices and not sensors and not energy_sensors:
            continue
        field = None
        if devices and not sensors:
            for service, snapshot_field in (("pvinverter", "ap"), ("solarcharger", "mp")):
                if by_service[service] and set(devices) == by_service[service]:
                    field = snapshot_field
        device_power = [candidates[d].get("power") for d in devices]
        energy = [e for d in devices for e in candidates[d].get("energy", [])]
        place = spec.get("place") if spec.get("place") in PLACES else "roof"
        arrays.append({
            "name": spec.get("name") or place.capitalize(),
            "place": place,
            "label": " + ".join(dict.fromkeys([short_label(candidates[d]) for d in devices] + [s.split(".", 1)[-1] for s in sensors])),
            "power": [p for p in device_power if p] + sensors,
            # Live power is complete only when every device has a power entity (or the snapshot covers them).
            "power_complete": field is not None or all(device_power),
            "snapshot_field": field,
            "energy": energy + energy_sensors,
            "energy_complete": all(candidates[d].get("energy") for d in devices),
        })
    return arrays


def legacy_arrays(mapping, house):
    """Before arrays were configurable: the auto-detected roof and wall devices."""
    arrays = []
    for role, place in (("roof", "roof"), ("wall", "left")):
        source = mapping.get(f"{role}_source")
        if not source:
            continue
        power = [source["power"]] if source.get("power") else list(source.get("powers") or [])
        arrays.append({"name": role.capitalize(), "place": place, "label": source.get("label", ""), "power": power,
                       "power_complete": bool(power) or bool(source.get("snapshot_field")),
                       "snapshot_field": source.get("snapshot_field"), "energy": list(source.get("energy") or []),
                       "energy_complete": bool(source.get("energy"))})
    return arrays


def victron_entries(hass):
    """Use configured Clevr GX entries even when the equipment is offline."""
    return [entry for entry in hass.config_entries.async_entries(VICTRON_DOMAIN)
            if entry.disabled_by is None and entry.data.get("portal")]


def choose_entry(hass, entry_id=None):
    entries = victron_entries(hass)
    selected = next((entry for entry in entries if entry.entry_id == entry_id), None)
    if entry_id or len(entries) < 2:
        return selected or (entries[0] if not entry_id and entries else None)
    loaded = [entry for entry in entries if entry.state == ConfigEntryState.LOADED]
    return loaded[0] if len(loaded) == 1 else None


def _words(label):
    normalized = unicodedata.normalize("NFKD", label.lower())
    return set(re.findall(r"[a-z0-9]+", "".join(c for c in normalized if not unicodedata.combining(c))))


def discover(hass, entry, preferences=None):
    """Map stable Victron unique IDs to the current registry entity IDs."""
    if entry is None:
        return {}, {}
    preferences = preferences or {}
    registry = er.async_get(hass)
    prefix = f"{entry.data['portal']}_"

    def entity(key):
        entity_id = registry.async_get_entity_id("sensor", VICTRON_DOMAIN, prefix + key)
        registered = registry.async_get(entity_id) if entity_id else None
        if registered and registered.config_entry_id == entry.entry_id and not registered.disabled:
            return entity_id
        return None

    plan = entry.data.get("plan", {})
    groups = plan.get("groups", {})
    mapping = {key: entity(role) for key, role in FEEDS.items()}

    def counters(planned):
        resolved = [entity(key) for key in planned if isinstance(key, str)]
        return list(dict.fromkeys(resolved)) if len(resolved) == len(planned) and all(resolved) else []

    mapping["discovered_statistics"] = {
        role: counters(groups.get(role, [])) for role in ("charge", "discharge", "import", "export")
    }
    solar_roles = ("ac_pv", "mppt")
    mapping["discovered_statistics"]["pv"] = counters([key for role in solar_roles for key in groups.get(role, [])])
    settings = {**entry.data, **entry.options}
    forecast = settings.get("forecast_remaining")
    if isinstance(forecast, str) and forecast.startswith("sensor."):
        mapping["forecast_remaining"] = forecast

    devices = entry.data.get("inventory", {}).get("devices", [])
    mapping["pv_power_sources"] = [mapping[role] for service, role in (("pvinverter", "pv_ac_power"), ("solarcharger", "pv_mppt_power"))
                                   if any(device.get("service") == service for device in devices)]
    # Aggregate feeds also cover installations without per-device power entities.
    candidates = {}
    fronius = []
    for device in devices:
        service = device.get("service")
        if service not in PV_PATH:
            continue
        source = f"{service}/{device['instance']}"
        path = f"{source}/{PV_PATH[service]}"
        key = next((spec["key"] for spec in plan.get("specs", []) if spec.get("path") == path), None)
        energy_role = "ac_pv" if service == "pvinverter" else "mppt"
        counter_keys = [key for key in groups.get(energy_role, []) if isinstance(key, str) and key.startswith(source.replace("/", "_") + "_")]
        label = device.get("CustomName") or device.get("ProductName") or source
        power = entity(key) if key else None
        energy = counters(counter_keys)
        if power or energy:
            candidates[source] = {"label": f"{label} · {source}", "power": power, "energy": energy}
        if service == "pvinverter" and ("FroniusDeviceType" in device.get("paths", []) or
                "fronius" in _words(f"{device.get('ProductName', '')} {label}")):
            fronius.append(source)

    if fronius:
        devices = [candidates.get(source, {}) for source in fronius]
        if all(device.get("power") for device in devices):
            mapping["fronius_power_sources"] = [device["power"] for device in devices]
        if all(device.get("energy") for device in devices):
            mapping["fronius_energy_sources"] = [entity_id for device in devices for entity_id in device["energy"]]

    for role, aliases in ARRAY_LABELS.items():
        selected = preferences.get(f"{role}_device")
        if selected in candidates:
            mapping[f"{role}_source"] = candidates[selected]
            continue
        service, group, feed, label = (
            ("pvinverter", "ac_pv", "pv_ac_power", "Fronius") if role == "roof"
            else ("solarcharger", "mppt", "pv_mppt_power", "Victron MPPT")
        )
        sources = [f"{service}/{d['instance']}" for d in entry.data.get("inventory", {}).get("devices", []) if d.get("service") == service]
        chosen = fronius if role == "roof" and fronius else sources
        if not chosen or (role == "roof" and not fronius and len(sources) > 1):
            continue
        all_devices = set(chosen) == set(sources)
        units = [candidates.get(source, {}) for source in chosen]
        mapping[f"{role}_source"] = {
            "label": label,
            "power": units[0].get("power") if len(units) == 1 and units[0].get("power") else mapping[feed] if all_devices else None,
            "powers": [unit["power"] for unit in units] if all(unit.get("power") for unit in units) else [],
            "snapshot_field": ("ap" if role == "roof" else "mp") if all_devices else None,
            "energy": counters(groups.get(group, [])) if all_devices else mapping.get("fronius_energy_sources", []),
        }
    if mapping.get("roof_source") and mapping["roof_source"] == mapping.get("wall_source"):
        mapping.pop("roof_source")
        mapping.pop("wall_source")
    return {key: value for key, value in mapping.items() if value is not None}, candidates
