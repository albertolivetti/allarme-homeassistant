"""Import the configuration of Alarmo into Allarme.

Alarmo's file (.storage/alarmo.storage) is only ever read, never written.
"""

from __future__ import annotations

import copy
import json
import logging
from typing import Any
from pathlib import Path

import attr
from homeassistant.core import HomeAssistant
from homeassistant.util import slugify
from homeassistant.helpers import entity_registry as er

from . import const
from .store import (
    STORAGE_VERSION_MAJOR,
    STORAGE_VERSION_MINOR,
    AreaEntry,
    UserEntry,
    MqttConfig,
    SensorEntry,
    MigratableStore,
    SensorGroupEntry,
)

_LOGGER = logging.getLogger(__name__)

ALARMO_STORAGE_FILE = "alarmo.storage"
PLATFORM = "alarm_control_panel"


class AlarmoImportError(Exception):
    """Alarmo configuration cannot be imported."""

    def __init__(self, reason: str) -> None:
        """Store a machine readable reason, translated by the panel."""
        super().__init__(reason)
        self.reason = reason


def _read_file(path: Path) -> dict | None:
    if not path.is_file():
        return None
    with path.open(encoding="utf-8") as handle:
        return json.load(handle)


async def async_read_alarmo(hass: HomeAssistant) -> dict[str, Any]:
    """Read Alarmo's configuration (read only) in the format of Allarme."""
    path = Path(hass.config.path(".storage", ALARMO_STORAGE_FILE))
    try:
        raw = await hass.async_add_executor_job(_read_file, path)
    except (OSError, ValueError) as err:
        _LOGGER.error("Cannot read %s: %s", path, err)
        raise AlarmoImportError("unreadable") from err
    if raw is None:
        raise AlarmoImportError("not_found")

    major = raw.get("version")
    minor = raw.get("minor_version", 1)
    data = raw.get("data")
    if not isinstance(major, int) or not isinstance(data, dict):
        raise AlarmoImportError("unreadable")
    if major > STORAGE_VERSION_MAJOR:
        raise AlarmoImportError("unsupported_version")

    data = copy.deepcopy(data)
    for key in ("areas", "sensors", "users", "automations", "sensor_groups"):
        data.setdefault(key, [])
    if "config" not in data:
        raise AlarmoImportError("unreadable")

    if (major, minor) < (STORAGE_VERSION_MAJOR, STORAGE_VERSION_MINOR):
        # Older Alarmo formats: reuse the migration of the store, in memory only.
        migrator = MigratableStore(hass, STORAGE_VERSION_MAJOR, "allarme_import")
        data = await migrator._async_migrate_func(major, minor, data)

    if not data["areas"]:
        raise AlarmoImportError("no_areas")
    return data


def _only_fields(cls, item: dict) -> dict:
    """Drop keys that Allarme does not know (e.g. newer Alarmo versions)."""
    fields = attr.fields_dict(cls)
    return {key: value for key, value in item.items() if key in fields}


def _rename_push_actions(value: Any) -> Any:
    """Point actionable notifications to Allarme (ALARMO_* -> ALLARME_*)."""
    if isinstance(value, str):
        return value.replace("ALARMO_", "ALLARME_")
    if isinstance(value, list):
        return [_rename_push_actions(el) for el in value]
    if isinstance(value, dict):
        return {key: _rename_push_actions(el) for key, el in value.items()}
    return value


def entity_id_taken_by_other(hass: HomeAssistant, name: str) -> bool:
    """Return True if the entity_id for this name belongs to another integration."""
    entity_id = f"{PLATFORM}.{slugify(name)}"
    entry = er.async_get(hass).async_get(entity_id)
    if entry is not None:
        return entry.platform != const.DOMAIN
    state = hass.states.get(entity_id)
    return state is not None and entity_id not in _own_entity_ids(hass)


def _own_entity_ids(hass: HomeAssistant) -> set[str]:
    domain_data = hass.data.get(const.DOMAIN, {})
    own = {
        entity.entity_id
        for entity in domain_data.get("areas", {}).values()
        if entity is not None
    }
    if domain_data.get("master") is not None:
        own.add(domain_data["master"].entity_id)
    return own


def build_preview(hass: HomeAssistant, data: dict, current: dict) -> dict:
    """Summarize what would be imported, without codes."""
    areas = [
        {
            "area_id": area["area_id"],
            "name": area["name"],
            "modes": [
                mode
                for mode, config in area.get("modes", {}).items()
                if config.get("enabled")
            ],
            "sensors": len(
                [s for s in data["sensors"] if s.get("area") == area["area_id"]]
            ),
            "name_taken": entity_id_taken_by_other(hass, area["name"]),
        }
        for area in data["areas"]
    ]
    master = data["config"].get("master", {})
    return {
        "areas": areas,
        "master": {
            "enabled": bool(master.get("enabled")) and len(areas) > 1,
            "name": master.get("name", "master"),
            "name_taken": entity_id_taken_by_other(hass, master.get("name", "master")),
        },
        "sensors": len(data["sensors"]),
        "sensor_groups": len(data["sensor_groups"]),
        "users": [user.get("name", "") for user in data["users"]],
        "automations": [
            {"name": item.get("name", ""), "type": item.get("type")}
            for item in data["automations"]
        ],
        "mqtt_enabled": bool(data["config"].get("mqtt", {}).get("enabled")),
        "current": current,
    }


def build_import_data(
    data: dict, area_names: dict[str, str], master_name: str | None
) -> dict:
    """Return the data to store in Allarme, made safe to run next to Alarmo."""
    data = copy.deepcopy(data)

    areas = []
    for source_area in data["areas"]:
        area = _only_fields(AreaEntry, source_area)
        new_name = (area_names.get(area["area_id"]) or "").strip()
        if new_name:
            area["name"] = new_name
        areas.append(area)

    config = dict(data["config"])
    # MQTT off, with Allarme's own topics: Alarmo keeps answering on its topics.
    config["mqtt"] = attr.asdict(MqttConfig())
    master = dict(config.get("master", {}))
    if master_name and master_name.strip():
        master["name"] = master_name.strip()
    config["master"] = master

    automations = []
    for source in data["automations"]:
        automation = _rename_push_actions(source)
        # Notifications and actions start switched off: Alarmo is still active.
        automation["enabled"] = False
        automations.append(automation)

    return {
        "config": config,
        "areas": areas,
        "sensors": [_only_fields(SensorEntry, el) for el in data["sensors"]],
        "users": [_only_fields(UserEntry, el) for el in data["users"]],
        "automations": automations,
        "sensor_groups": [
            _only_fields(SensorGroupEntry, el) for el in data["sensor_groups"]
        ],
    }
