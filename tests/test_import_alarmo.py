"""test_import_alarmo.py.

"Importa configurazione da Alarmo": Alarmo's file is only read, the imported
configuration is safe to run next to Alarmo.
"""

import json
from typing import Any
from pathlib import Path
from contextlib import ExitStack
from unittest.mock import MagicMock, patch

import pytest
from homeassistant.helpers import entity_registry as er

from tests.helpers import make_allarme_entry
from custom_components.allarme import const
from custom_components.allarme.importer import (
    AlarmoImportError,
    build_preview,
    async_read_alarmo,
    build_import_data,
)
from custom_components.allarme.websockets import (
    websocket_import_alarmo_apply,
    websocket_import_alarmo_preview,
)

CODE_HASH = "JDJiJDEyJGZha2VoYXNoZmFrZWhhc2hmYWtlaGFzaGZha2VoYXNoZmFrZWg="


def alarmo_storage() -> dict[str, Any]:
    """Alarmo 1.10.x storage (format 6.3) with two areas."""
    mode = {"enabled": True, "exit_time": 60, "entry_time": 30, "trigger_time": 600}
    return {
        "version": 6,
        "minor_version": 3,
        "key": "alarmo.storage",
        "data": {
            "config": {
                "code_arm_required": False,
                "code_mode_change_required": False,
                "code_disarm_required": True,
                "code_format": "number",
                "disarm_after_trigger": False,
                "ignore_blocking_sensors_after_trigger": False,
                "master": {"enabled": True, "name": "master"},
                "mqtt": {
                    "enabled": True,
                    "state_topic": "alarmo/state",
                    "state_payload": {},
                    "command_topic": "alarmo/command",
                    "command_payload": {},
                    "require_code": True,
                    "event_topic": "alarmo/event",
                },
            },
            "areas": [
                {
                    "area_id": "a1",
                    "name": "Allarme Casa",
                    "modes": {"armed_away": mode, "armed_night": mode},
                },
                {"area_id": "a2", "name": "Garage", "modes": {"armed_away": mode}},
            ],
            "sensors": [
                {
                    "entity_id": "binary_sensor.porta_ingresso",
                    "type": "door",
                    "modes": ["armed_away", "armed_night"],
                    "area": "a1",
                    "future_field": "ignored",
                },
                {
                    "entity_id": "binary_sensor.portone_garage",
                    "type": "door",
                    "modes": ["armed_away"],
                    "area": "a2",
                },
            ],
            "users": [
                {
                    "user_id": "u1",
                    "name": "Utente",
                    "enabled": True,
                    "code": CODE_HASH,
                    "can_arm": True,
                    "can_disarm": True,
                    "is_override_code": False,
                    "code_format": "number",
                    "code_length": 4,
                    "area_limit": [],
                    "is_admin": True,
                }
            ],
            "automations": [
                {
                    "automation_id": "n1",
                    "type": "notification",
                    "name": "Avviso",
                    "triggers": [{"event": "triggered", "area": "a1", "modes": []}],
                    "actions": [
                        {
                            "service": "notify.mobile_app",
                            "entity_id": None,
                            "data": {
                                "message": "Allarme!",
                                "data": {"actions": [{"action": "ALARMO_DISARM"}]},
                            },
                        }
                    ],
                    "enabled": True,
                }
            ],
            "sensor_groups": [],
        },
    }


@pytest.fixture(autouse=True)
def expected_lingering_timers():
    """Fix expected lingering timers for tests."""
    return True


@pytest.fixture
def alarmo_file(hass: Any, tmp_path: Path) -> Path:
    """Write Alarmo's storage file in a temporary config folder."""
    hass.config.config_dir = str(tmp_path)
    storage_dir = tmp_path / ".storage"
    storage_dir.mkdir()
    path = storage_dir / "alarmo.storage"
    path.write_text(json.dumps(alarmo_storage()), encoding="utf-8")
    return path


def register_alarmo_entity(hass: Any) -> None:
    """Alarmo's own area entity, which Allarme must not touch."""
    er.async_get(hass).async_get_or_create(
        "alarm_control_panel",
        "alarmo",
        "alarmo_area_a1",
        suggested_object_id="allarme_casa",
    )
    hass.states.async_set("alarm_control_panel.allarme_casa", "armed_away")


@pytest.mark.asyncio
async def test_read_is_read_only(hass: Any, alarmo_file: Path):
    """Reading does not change Alarmo's file."""
    before = alarmo_file.read_bytes()
    mtime = alarmo_file.stat().st_mtime_ns
    data = await async_read_alarmo(hass)
    assert [area["name"] for area in data["areas"]] == ["Allarme Casa", "Garage"]
    assert alarmo_file.read_bytes() == before
    assert alarmo_file.stat().st_mtime_ns == mtime


@pytest.mark.asyncio
async def test_read_missing_file(hass: Any, tmp_path: Path):
    """A missing file gives a clear reason."""
    hass.config.config_dir = str(tmp_path)
    with pytest.raises(AlarmoImportError) as err:
        await async_read_alarmo(hass)
    assert err.value.reason == "not_found"


@pytest.mark.asyncio
async def test_read_newer_format_is_refused(hass: Any, alarmo_file: Path):
    """A storage format newer than Allarme's is not guessed."""
    raw = alarmo_storage()
    raw["version"] = 99
    alarmo_file.write_text(json.dumps(raw), encoding="utf-8")
    with pytest.raises(AlarmoImportError) as err:
        await async_read_alarmo(hass)
    assert err.value.reason == "unsupported_version"


@pytest.mark.asyncio
async def test_preview_flags_taken_names_and_hides_codes(hass: Any, alarmo_file: Path):
    """The preview marks names used by Alarmo and never contains codes."""
    register_alarmo_entity(hass)
    data = await async_read_alarmo(hass)
    preview = build_preview(hass, data, {"areas": []})
    by_id = {area["area_id"]: area for area in preview["areas"]}
    assert by_id["a1"]["name_taken"] is True
    assert by_id["a2"]["name_taken"] is False
    assert by_id["a1"]["modes"] == ["armed_away", "armed_night"]
    assert preview["users"] == ["Utente"]
    assert CODE_HASH not in json.dumps(preview)


@pytest.mark.asyncio
async def test_import_data_is_safe_next_to_alarmo(hass: Any, alarmo_file: Path):
    """Names, automations, MQTT and push actions are adapted for Allarme."""
    data = await async_read_alarmo(hass)
    new = build_import_data(data, {"a1": "Prova Casa"}, "Prova master")
    assert [area["name"] for area in new["areas"]] == ["Prova Casa", "Garage"]
    assert new["config"]["master"]["name"] == "Prova master"
    assert new["config"]["mqtt"]["enabled"] is False
    assert new["config"]["mqtt"]["state_topic"] == "allarme/state"
    assert all(item["enabled"] is False for item in new["automations"])
    action = new["automations"][0]["actions"][0]["data"]["data"]["actions"][0]
    assert action["action"] == "ALLARME_DISARM"
    assert "future_field" not in new["sensors"][0]
    assert "is_admin" not in new["users"][0]
    assert new["users"][0]["code"] == CODE_HASH


def _setup_patches():
    """Patch the frontend parts; the real Allarme storage is used."""
    return [
        patch("custom_components.allarme.panel.async_register_panel"),
        patch("custom_components.allarme.async_register_panel"),
        patch("custom_components.allarme.async_unregister_panel"),
        patch("custom_components.allarme.card.async_register_card"),
        patch("custom_components.allarme.async_register_card"),
        patch("custom_components.allarme.async_register_websockets"),
        patch(
            "homeassistant.components.http.start_http_server_and_save_config",
            return_value=None,
        ),
        patch("homeassistant.components.http", MagicMock()),
        patch("homeassistant.components.frontend", MagicMock()),
        patch("homeassistant.components.panel_custom", MagicMock()),
    ]


@pytest.mark.asyncio
async def test_import_end_to_end(
    hass: Any, enable_custom_integrations: Any, alarmo_file: Path
):
    """Apply: Allarme gets Alarmo's areas, Alarmo's entity and file stay as they are."""
    register_alarmo_entity(hass)
    before = alarmo_file.read_bytes()
    entry = make_allarme_entry(entry_id="test_import")
    entry.add_to_hass(hass)

    with ExitStack() as stack:
        for item in _setup_patches():
            stack.enter_context(item)
        await hass.config_entries.async_setup(entry.entry_id)
        await hass.async_block_till_done()
        registry = er.async_get(hass)
        # Factory default area of a fresh Allarme
        assert hass.states.get("alarm_control_panel.allarme") is not None

        connection = MagicMock()
        websocket_import_alarmo_preview(
            hass, connection, {"id": 1, "type": "allarme/import_alarmo/preview"}
        )
        await hass.async_block_till_done(wait_background_tasks=True)
        preview = connection.send_result.call_args[0][1]
        assert preview["current"]["areas"] == ["Allarme"]

        connection = MagicMock()
        websocket_import_alarmo_apply(
            hass,
            connection,
            {
                "id": 2,
                "type": "allarme/import_alarmo/apply",
                "area_names": {"a1": "Prova Casa", "a2": "Prova Garage"},
                "master_name": "Prova master",
            },
        )
        await hass.async_block_till_done(wait_background_tasks=True)
        connection.send_error.assert_not_called()
        assert connection.send_result.call_args[0][1]["success"] is True

        store = hass.data[const.DOMAIN]["coordinator"].store
        assert [a.name for a in store.areas.values()] == ["Prova Casa", "Prova Garage"]
        assert all(not a.enabled for a in store.automations.values())

        # Old default area gone, imported areas and master created
        assert hass.states.get("alarm_control_panel.allarme") is None
        assert hass.states.get("alarm_control_panel.prova_casa") is not None
        assert hass.states.get("alarm_control_panel.prova_garage") is not None
        assert hass.states.get("alarm_control_panel.prova_master") is not None

        # Alarmo untouched
        alarmo_entry = registry.async_get("alarm_control_panel.allarme_casa")
        assert alarmo_entry.platform == "alarmo"
        assert alarmo_entry.unique_id == "alarmo_area_a1"
        assert hass.states.get("alarm_control_panel.allarme_casa").state == (
            "armed_away"
        )
        assert alarmo_file.read_bytes() == before

        await hass.config_entries.async_unload(entry.entry_id)
        await hass.async_block_till_done()
