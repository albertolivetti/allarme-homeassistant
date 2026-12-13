// Modificato per Allarme (derivato da Alarmo, Apache-2.0).
import {
  AllarmeConfig,
  AllarmeModeConfig,
  AllarmeSensor,
  Dictionary,
  AllarmeUser,
  EArmModes,
  AllarmeAutomation,
  AllarmeArea,
  SensorGroup,
  HomeAssistant,
} from '../types';

export const fetchConfig = (hass: HomeAssistant): Promise<AllarmeConfig> =>
  hass.callWS({
    type: 'allarme/config',
  });

export const fetchSensors = (hass: HomeAssistant): Promise<Dictionary<AllarmeSensor>> =>
  hass.callWS({
    type: 'allarme/sensors',
  });

export const fetchUsers = (hass: HomeAssistant): Promise<Dictionary<AllarmeUser>> =>
  hass.callWS({
    type: 'allarme/users',
  });

export const fetchAutomations = (hass: HomeAssistant): Promise<Dictionary<AllarmeAutomation>> =>
  hass.callWS({
    type: 'allarme/automations',
  });

export const fetchSensorGroups = (hass: HomeAssistant): Promise<Dictionary<SensorGroup>> =>
  hass.callWS({
    type: 'allarme/sensor_groups',
  });

export const saveConfig = (hass: HomeAssistant, config: Partial<AllarmeConfig>): Promise<boolean> => {
  return hass.callApi('POST', 'allarme/config', config);
};

export const saveModeConfig = (
  hass: HomeAssistant,
  config: Partial<AllarmeModeConfig> & { mode: EArmModes }
): Promise<boolean> => {
  return hass.callApi('POST', 'allarme/mode', config);
};

export const saveSensor = (
  hass: HomeAssistant,
  config: Partial<AllarmeSensor> & { entity_id: string }
): Promise<boolean> => {
  return hass.callApi('POST', 'allarme/sensors', config);
};

export const deleteSensor = (hass: HomeAssistant, entity_id: string): Promise<boolean> => {
  return hass.callApi('POST', 'allarme/sensors', {
    entity_id: entity_id,
    remove: true,
  });
};

type saveUserResult = { success: boolean, error?: string };
export const saveUser = (hass: HomeAssistant, config: Partial<AllarmeUser>): Promise<saveUserResult> => {
  return hass.callApi('POST', 'allarme/users', config);
};

export const deleteUser = (hass: HomeAssistant, user_id: string): Promise<boolean> => {
  return hass.callApi('POST', 'allarme/users', {
    user_id: user_id,
    remove: true,
  });
};

export const saveAutomation = (hass: HomeAssistant, config: Partial<AllarmeAutomation>): Promise<boolean> => {
  return hass.callApi('POST', 'allarme/automations', config);
};

export const deleteAutomation = (hass: HomeAssistant, automation_id: string): Promise<boolean> => {
  return hass.callApi('POST', 'allarme/automations', {
    automation_id: automation_id,
    remove: true,
  });
};

export const fetchAreas = (hass: HomeAssistant): Promise<Dictionary<AllarmeArea>> =>
  hass.callWS({
    type: 'allarme/areas',
  });

export const saveArea = (hass: HomeAssistant, config: Partial<AllarmeArea>): Promise<boolean> => {
  return hass.callApi('POST', 'allarme/area', config);
};

export const deleteArea = (hass: HomeAssistant, area_id: string): Promise<boolean> => {
  return hass.callApi('POST', 'allarme/area', {
    area_id: area_id,
    remove: true,
  });
};

export const saveSensorGroup = (hass: HomeAssistant, config: Partial<SensorGroup>): Promise<boolean> => {
  return hass.callApi('POST', 'allarme/sensor_groups', config);
};

export const deleteSensorGroup = (hass: HomeAssistant, group_id: string): Promise<boolean> => {
  return hass.callApi('POST', 'allarme/sensor_groups', {
    group_id: group_id,
    remove: true,
  });
};

export interface AlarmoImportPreview {
  areas: { area_id: string; name: string; modes: string[]; sensors: number; name_taken: boolean }[];
  master: { enabled: boolean; name: string; name_taken: boolean };
  sensors: number;
  sensor_groups: number;
  users: string[];
  automations: { name: string; type: string }[];
  mqtt_enabled: boolean;
  current: { areas: string[]; sensors: number; users: number; automations: number };
}

export const fetchAlarmoImportPreview = (hass: HomeAssistant): Promise<AlarmoImportPreview> =>
  hass.callWS({
    type: 'allarme/import_alarmo/preview',
  });

export const applyAlarmoImport = (
  hass: HomeAssistant,
  area_names: Record<string, string>,
  master_name?: string
): Promise<{ success: boolean; areas: number }> =>
  hass.callWS({
    type: 'allarme/import_alarmo/apply',
    area_names,
    ...(master_name ? { master_name } : {}),
  });

export const fetchAlarmEntities = (hass: HomeAssistant): Promise<{ entity_id: string; area_id: string | number }[]> =>
  hass.callWS({
    type: 'allarme/entities',
  });
