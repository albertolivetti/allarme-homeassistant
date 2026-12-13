"""test_coexistence_with_alarmo.py.

Allarme runs next to Alarmo: an Allarme area with the same name as an Alarmo
area must never take over, rename or clear the Alarmo entity.
"""

from typing import Any

import pytest
from homeassistant.helpers import entity_registry as er

from tests.helpers import (
    cleanup_timers,
    setup_allarme_entry,
    patch_allarme_integration_dependencies,
)
from tests.factories import AreaFactory

ALARMO_ENTITY = "alarm_control_panel.allarme_casa"
ALARMO_UNIQUE_ID = "alarmo_area_casa"


@pytest.fixture(autouse=True)
def expected_lingering_timers():
    """Fix expected lingering timers for tests."""
    return True


@pytest.mark.asyncio
async def test_same_name_area_leaves_alarmo_entity_untouched(
    hass: Any, enable_custom_integrations: Any
):
    """An Allarme area named like an Alarmo area gets its own entity_id."""
    registry = er.async_get(hass)
    alarmo_entry = registry.async_get_or_create(
        "alarm_control_panel",
        "alarmo",
        ALARMO_UNIQUE_ID,
        suggested_object_id="allarme_casa",
    )
    assert alarmo_entry.entity_id == ALARMO_ENTITY
    hass.states.async_set(ALARMO_ENTITY, "armed_away")

    area = AreaFactory.create_area(area_id="area_1", name="Allarme Casa")
    storage, entry = setup_allarme_entry(
        hass, areas=[area], sensors=[], entry_id="test_coexistence"
    )
    with patch_allarme_integration_dependencies(storage):
        await hass.config_entries.async_setup(entry.entry_id)
        await hass.async_block_till_done()

        # The Alarmo entity is unchanged: same unique_id, platform and state.
        alarmo_after = registry.async_get(ALARMO_ENTITY)
        assert alarmo_after is not None
        assert alarmo_after.platform == "alarmo"
        assert alarmo_after.unique_id == ALARMO_UNIQUE_ID
        assert hass.states.get(ALARMO_ENTITY).state == "armed_away"

        # Allarme got its own entity under a free entity_id.
        allarme_id = registry.async_get_entity_id(
            "alarm_control_panel", "allarme", "allarme_area_area_1"
        )
        assert allarme_id is not None
        assert allarme_id != ALARMO_ENTITY
        assert hass.states.get(allarme_id) is not None

        await cleanup_timers(hass)
