import { HassEntity } from 'home-assistant-js-websocket';

// States in which a sensor counts as "active" (open, detected, present…), whatever its domain.
const ACTIVE_STATES = ['on', 'open', 'opening', 'closing', 'unlocked', 'unlocking', 'home', 'detected', 'problem'];

export type SensorTone = 'neutral' | 'active' | 'warn';

export const isSensorActive = (stateObj?: HassEntity) => !!stateObj && ACTIVE_STATES.includes(stateObj.state);

export const isSensorUnavailable = (stateObj?: HassEntity) =>
  !stateObj || stateObj.state === 'unavailable' || stateObj.state === 'unknown';

// Grey at rest; blue when movement/presence is detected; orange when an opening is open or the sensor is unavailable.
export const sensorTone = (stateObj?: HassEntity): SensorTone => {
  if (isSensorUnavailable(stateObj)) return 'warn';
  if (!isSensorActive(stateObj)) return 'neutral';
  const cls: string = stateObj!.attributes.device_class || '';
  return ['motion', 'occupancy', 'presence', 'moving', 'sound', 'vibration'].includes(cls) ||
    ['person', 'device_tracker'].includes(stateObj!.entity_id.split('.')[0])
    ? 'active'
    : 'warn';
};
