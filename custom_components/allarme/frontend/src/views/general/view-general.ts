// Modificato per Allarme (derivato da Alarmo, Apache-2.0).
// Vista "Aree e modalità": una tabella delle modalità per ogni area e, in fondo, le opzioni generali.
import { LitElement, html, css, nothing, TemplateResult } from 'lit';
import { property, state, customElement } from 'lit/decorators.js';
import { UnsubscribeFunc } from 'home-assistant-js-websocket';

import {
  fetchConfig,
  saveConfig,
  fetchAreas,
  fetchSensors,
  fetchAutomations,
  fetchAlarmEntities,
  deleteAutomation,
  saveArea,
} from '../../data/websockets';
import { SubscribeMixin } from '../../subscribe-mixin';
import { localize } from '../../../localize/localize';
import { handleError, navigate, sortAlphabetically } from '../../helpers';
import { loadHaForm } from '../../load-ha-elements';
import {
  AllarmeConfig,
  Dictionary,
  AllarmeArea,
  AllarmeSensor,
  AllarmeAutomation,
  AllarmeModeConfig,
  EArmModes,
  HomeAssistant,
} from '../../types';
import { exportPath, Path } from '../../common/navigation';
import { overviewStyles } from '../overview/overview-styles';
import { fireEvent } from '../../fire_event';

import './mqtt-config-card.ts';
import '../../dialogs/edit-master-dialog.ts';
import '../../dialogs/confirm-delete-dialog.ts';
import '../../dialogs/create-area-dialog';
import '../../dialogs/import-alarmo-dialog';

const MODES: EArmModes[] = [
  EArmModes.ArmedHome,
  EArmModes.ArmedAway,
  EArmModes.ArmedNight,
  EArmModes.ArmedVacation,
  EArmModes.ArmedCustom,
];

// Choices for the time columns, in seconds. 0 = no delay (exit/entry) or no limit (siren).
const DELAY_CHOICES = [0, 5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 300];
const SIREN_CHOICES = [0, 30, 60, 120, 180, 300, 600, 900, 1200, 1800, 3600];

type TimeField = 'exit_time' | 'entry_time' | 'trigger_time';
type GeneralOption =
  | 'disarm_after_trigger'
  | 'ignore_blocking_sensors_after_trigger'
  | 'code_arm_required'
  | 'code_mode_change_required'
  | 'code_disarm_required';

@customElement('allarme-view-general')
export class AlarmViewGeneral extends SubscribeMixin(LitElement) {
  hass?: HomeAssistant;
  @property() narrow!: boolean;
  @property() path!: Path;

  @state() private config?: AllarmeConfig;
  @state() private areas: Dictionary<AllarmeArea> = {};
  @state() private sensors: Dictionary<AllarmeSensor> = {};
  @state() private automations: Dictionary<AllarmeAutomation> = {};
  @state() private entities: Dictionary<string> = {};

  public hassSubscribe(): Promise<UnsubscribeFunc>[] {
    this._fetchData();
    return [this.hass!.connection.subscribeMessage(() => this._fetchData(), { type: 'allarme_config_updated' })];
  }

  private async _fetchData(): Promise<void> {
    if (!this.hass) return;
    const [config, areas, sensors, automations, entities] = await Promise.all([
      fetchConfig(this.hass),
      fetchAreas(this.hass),
      fetchSensors(this.hass),
      fetchAutomations(this.hass),
      fetchAlarmEntities(this.hass),
    ]);
    const map: Dictionary<string> = {};
    entities.forEach(e => (map[String(e.area_id)] = e.entity_id));
    this.config = config;
    this.areas = areas;
    this.sensors = sensors;
    this.automations = automations;
    this.entities = map;
  }

  firstUpdated() {
    (async () => await loadHaForm())();
  }

  private t(key: string, ...args: string[]) {
    return localize(`panels.areas.${key}`, this.hass!.language, ...args);
  }

  render() {
    if (!this.hass) return nothing;

    if (this.path.subpage == 'mqtt_configuration') {
      return html`
        <div class="narrow-page">
          <allarme-mqtt-config-card .hass=${this.hass} .narrow=${this.narrow}></allarme-mqtt-config-card>
        </div>
      `;
    }
    if (!this.config) return html`<div class="muted">${localize('panels.overview.loading', this.hass.language)}</div>`;

    const areas = Object.values(this.areas).sort(sortAlphabetically);

    return html`
      <div class="page">
        <div class="page-head">
          <div class="grow">
            <h1>${localize('menu.general', this.hass.language)}</h1>
            <p class="muted">${this.t('description')}</p>
          </div>
          <button class="btn primary" @click=${this.addAreaClick}>${this.t('add_area')}</button>
        </div>

        ${areas.length
        ? areas.map(area => this.renderArea(area))
        : html`<div class="card muted">${this.t('no_areas')}</div>`}
        ${this.renderGeneralOptions(areas.length)}
      </div>
    `;
  }

  private renderArea(area: AllarmeArea): TemplateResult {
    const sensors = Object.values(this.sensors).filter(e => e.area == area.area_id);
    const entity = this.entities[String(area.area_id)];
    return html`
      <section class="card table-card">
        <div class="area-top">
          <div class="grow">
            <h2>${this.t('area', 'name', area.name)}</h2>
            <div class="small muted">
              ${entity ? html`${entity} · ` : nothing}${this.t('sensors_count', 'count', String(sensors.length))}
            </div>
          </div>
          <div class="actions">
            <a class="btn outline as-link" href=${exportPath('sensors', { filter: { area: area.area_id } })}>
              ${this.t('area_sensors')}
            </a>
            <button class="btn outline" @click=${(ev: Event) => this.editAreaClick(ev, area.area_id)}>
              ${this.t('edit_area')}
            </button>
          </div>
        </div>
        <div class="scroll">
          <table>
            <thead>
              <tr>
                <th class="first">${this.t('columns.mode')}</th>
                <th>${this.t('columns.enabled')}</th>
                <th>${this.t('columns.exit_time')}</th>
                <th>${this.t('columns.entry_time')}</th>
                <th>${this.t('columns.trigger_time')}</th>
                <th class="last">${this.t('columns.sensors')}</th>
              </tr>
            </thead>
            <tbody>
              ${MODES.map(mode => this.renderModeRow(area, mode, sensors))}
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  private renderModeRow(area: AllarmeArea, mode: EArmModes, sensors: AllarmeSensor[]): TemplateResult {
    const config = area.modes[mode];
    const on = !!config?.enabled;
    const label = this.hass!.localize(`component.alarm_control_panel.entity_component._.state.${mode}`) || mode;
    const used = sensors.filter(e => e.enabled !== false && (e.modes.includes(mode) || e.always_on)).length;
    return html`
      <tr class=${on ? '' : 'off'}>
        <td class="first">
          <div class="mode-label">${label}</div>
          <div class="small muted">${this.t(`modes.${mode}`)}</div>
        </td>
        <td class="sw">
          <ha-switch
            .checked=${on}
            aria-label=${this.t('mode_toggle', 'mode', label, 'area', area.name)}
            @change=${(ev: Event) => this.saveMode(ev, area, mode, { enabled: (ev.target as HTMLInputElement).checked })}
          ></ha-switch>
        </td>
        <td class="time" data-label=${this.t('columns.exit_time')}>${this.renderTime(area, mode, 'exit_time', DELAY_CHOICES, label)}</td>
        <td class="time" data-label=${this.t('columns.entry_time')}>${this.renderTime(area, mode, 'entry_time', DELAY_CHOICES, label)}</td>
        <td class="time" data-label=${this.t('columns.trigger_time')}>${this.renderTime(area, mode, 'trigger_time', SIREN_CHOICES, label)}</td>
        <td class="last">
          ${on
        ? html`<a class="link" href=${exportPath('sensors', { filter: { area: area.area_id, mode: mode } })}>
                ${this.t('sensors_used', 'used', String(used), 'total', String(sensors.length))}
              </a>`
        : html`<span class="muted">${this.t('mode_off')}</span>`}
        </td>
      </tr>
    `;
  }

  private renderTime(area: AllarmeArea, mode: EArmModes, field: TimeField, choices: number[], label: string) {
    const config = area.modes[mode];
    const value = Number(config?.[field] || 0);
    const list = choices.includes(value) ? choices : [...choices, value].sort((a, b) => a - b);
    return html`
      <select
        class="time"
        ?disabled=${!config?.enabled}
        aria-label=${`${this.t(`columns.${field}`)} – ${label}, ${area.name}`}
        @change=${(ev: Event) => this.saveMode(ev, area, mode, { [field]: Number((ev.target as HTMLSelectElement).value) })}
      >
        ${list.map(
          s => html`<option value=${s} ?selected=${s === value}>${this.formatTime(s, field)}</option>`
        )}
      </select>
    `;
  }

  private formatTime(seconds: number, field: TimeField): string {
    if (!seconds) return field == 'trigger_time' ? this.t('time.unlimited') : this.t('time.none');
    if (seconds < 60) return this.t('time.seconds', 'n', String(seconds));
    if (seconds % 60) return this.t('time.min_sec', 'm', String(Math.floor(seconds / 60)), 's', String(seconds % 60));
    return this.t('time.minutes', 'n', String(seconds / 60));
  }

  private renderGeneralOptions(areaCount: number): TemplateResult {
    const c = this.config!;
    const row = (key: GeneralOption, checked: boolean, nested = false) => html`
      <div class="option ${nested ? 'nested' : ''}">
        <div class="grow">
          <div class="option-title">${this.t(`options.${key}.heading`)}</div>
          <div class="small muted">${this.t(`options.${key}.description`)}</div>
        </div>
        <ha-switch
          .checked=${checked}
          aria-label=${this.t(`options.${key}.heading`)}
          @change=${(ev: Event) => this.saveOption({ [key]: (ev.target as HTMLInputElement).checked })}
        ></ha-switch>
      </div>
    `;
    return html`
      <section class="card">
        <h2>${this.t('options.title')}</h2>
        <p class="small muted">${this.t('options.description')}</p>

        ${row('code_arm_required', c.code_arm_required)}
        ${row('code_mode_change_required', c.code_mode_change_required)}
        ${row('code_disarm_required', c.code_disarm_required)}
        ${row('disarm_after_trigger', c.disarm_after_trigger)}
        ${c.disarm_after_trigger === false
        ? row('ignore_blocking_sensors_after_trigger', c.ignore_blocking_sensors_after_trigger, true)
        : nothing}
        ${areaCount >= 2
        ? html`
              <div class="option">
                <div class="grow">
                  <div class="option-title">${this.t('options.master.heading')}</div>
                  <div class="small muted">${this.t('options.master.description')}</div>
                </div>
                ${c.master?.enabled
            ? html`<button class="btn outline" @click=${this.setupMasterClick}>${this.t('options.configure')}</button>`
            : nothing}
                <ha-switch
                  .checked=${!!c.master?.enabled}
                  aria-label=${this.t('options.master.heading')}
                  @change=${this.toggleEnableMaster}
                ></ha-switch>
              </div>
            `
        : nothing}
        <div class="option">
          <div class="grow">
            <div class="option-title">${this.t('options.mqtt.heading')}</div>
            <div class="small muted">${this.t('options.mqtt.description')}</div>
          </div>
          ${c.mqtt?.enabled
        ? html`<button
                class="btn outline"
                @click=${() => navigate(this, exportPath('general', 'mqtt_configuration'), true)}
              >
                ${this.t('options.configure')}
              </button>`
        : nothing}
          <ha-switch
            .checked=${!!c.mqtt?.enabled}
            aria-label=${this.t('options.mqtt.heading')}
            @change=${(ev: Event) =>
        this.saveOption({ mqtt: { ...c.mqtt, enabled: (ev.target as HTMLInputElement).checked } })}
          ></ha-switch>
        </div>
        ${(this.hass as any).user?.is_admin
        ? html`
              <div class="option">
                <div class="grow">
                  <div class="option-title">${localize('panels.general.cards.import_alarmo.title', this.hass!.language)}</div>
                  <div class="small muted">
                    ${localize('panels.general.cards.import_alarmo.description', this.hass!.language)}
                  </div>
                </div>
                <button class="btn outline" @click=${this.importAlarmoClick}>
                  ${localize('panels.general.cards.import_alarmo.action', this.hass!.language)}
                </button>
              </div>
            `
        : nothing}
      </section>
    `;
  }

  private saveMode(ev: Event, area: AllarmeArea, mode: EArmModes, update: Partial<AllarmeModeConfig>) {
    const defaults: AllarmeModeConfig = { enabled: false, exit_time: 0, entry_time: 0, trigger_time: 0 };
    const modes = { ...area.modes, [mode]: { ...(area.modes[mode] || defaults), ...update } };
    // Optimistic update; the config_updated event brings the saved state back.
    this.areas = { ...this.areas, [area.area_id]: { ...area, modes } };
    saveArea(this.hass!, { area_id: area.area_id, modes })
      .catch(e => {
        handleError(e, ev.target as HTMLElement);
        this._fetchData();
      })
      .then();
  }

  private saveOption(changes: Partial<AllarmeConfig>) {
    if (!this.hass || !this.config) return;
    this.config = { ...this.config, ...changes };
    saveConfig(this.hass, changes)
      .catch(e => {
        handleError(e, this.shadowRoot!.querySelector('.card') as HTMLElement);
        this._fetchData();
      })
      .then();
  }

  private addAreaClick(ev: Event) {
    fireEvent(ev.target as HTMLElement, 'show-dialog', {
      dialogTag: 'allarme-create-area-dialog',
      dialogImport: () => import('../../dialogs/create-area-dialog'),
      dialogParams: {},
    });
  }

  private editAreaClick(ev: Event, area_id: string) {
    fireEvent(ev.target as HTMLElement, 'show-dialog', {
      dialogTag: 'allarme-create-area-dialog',
      dialogImport: () => import('../../dialogs/create-area-dialog'),
      dialogParams: { area_id: area_id },
    });
  }

  private importAlarmoClick(ev: Event) {
    fireEvent(ev.target as HTMLElement, 'show-dialog', {
      dialogTag: 'allarme-import-alarmo-dialog',
      dialogImport: () => import('../../dialogs/import-alarmo-dialog'),
      dialogParams: {},
    });
  }

  private setupMasterClick(ev: Event) {
    fireEvent(ev.target as HTMLElement, 'show-dialog', {
      dialogTag: 'allarme-edit-master-dialog',
      dialogImport: () => import('../../dialogs/edit-master-dialog'),
      dialogParams: {},
    });
  }

  private async toggleEnableMaster(ev: Event) {
    const target = ev.target as HTMLInputElement;
    let enabled = target.checked;
    if (!enabled) {
      const automations = Object.values(this.automations).filter(e => e.triggers.some(e => !e.area));
      if (automations.length) {
        const result = await new Promise(resolve => {
          fireEvent(target, 'show-dialog', {
            dialogTag: 'allarme-confirm-delete-dialog',
            dialogImport: () => import('../../dialogs/confirm-delete-dialog'),
            dialogParams: {
              title: localize('panels.general.dialogs.disable_master.title', this.hass!.language),
              description: localize(
                'panels.general.dialogs.disable_master.description',
                this.hass!.language,
                'automations',
                String(automations.length)
              ),
              confirmText: localize('panels.dialogs.disable', this.hass!.language),
              cancel: () => resolve(false),
              confirm: () => resolve(true),
            },
          });
        });
        if (!result) {
          enabled = true;
          target.checked = true;
        } else {
          automations.forEach(e => {
            deleteAutomation(this.hass!, e.automation_id!).catch(e => handleError(e, ev));
          });
        }
      }
    }
    this.saveOption({ master: { ...this.config!.master, enabled: enabled } });
  }

  static styles = [
    overviewStyles,
    css`
      .page {
        display: flex;
        flex-direction: column;
        gap: 20px;
      }
      .narrow-page {
        max-width: 720px;
      }
      .page-head {
        display: flex;
        align-items: flex-end;
        gap: 16px;
        flex-wrap: wrap;
      }
      h1 {
        margin: 0;
        font-size: 26px;
        font-weight: 700;
      }
      .page-head p {
        margin: 6px 0 0;
        font-size: 15px;
      }
      .btn.primary {
        background: var(--primary-color);
        color: var(--text-primary-color, #fff);
      }
      .as-link {
        display: inline-flex;
        align-items: center;
        text-decoration: none;
        box-sizing: border-box;
      }
      .table-card {
        padding: 0;
        overflow: hidden;
      }
      .area-top {
        display: flex;
        align-items: center;
        gap: 16px;
        flex-wrap: wrap;
        padding: 18px 20px 10px;
      }
      .area-top h2 {
        margin: 0;
      }
      .area-top > .grow {
        flex: 1 1 220px;
      }
      .scroll {
        overflow-x: auto;
      }
      table {
        width: 100%;
        min-width: 760px;
        border-collapse: collapse;
        font-size: 14px;
      }
      th {
        text-align: left;
        color: var(--secondary-text-color);
        font-size: 12px;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        padding: 10px;
      }
      td {
        padding: 8px 10px;
        border-top: 1px solid var(--divider-color);
        vertical-align: middle;
      }
      .first {
        padding-left: 20px;
      }
      .last {
        padding-right: 20px;
      }
      .mode-label {
        font-weight: 600;
      }
      @media (max-width: 700px) {
        table {
          min-width: 0;
        }
        thead {
          display: none;
        }
        tr {
          display: grid;
          grid-template-columns: 1fr auto;
          gap: 8px 12px;
          padding: 14px 16px;
          border-top: 1px solid var(--divider-color);
        }
        td,
        td.first,
        td.last {
          display: block;
          padding: 0;
          border: none;
        }
        td.sw {
          grid-column: 2;
          grid-row: 1;
          align-self: center;
        }
        td.time,
        td.last {
          grid-column: 1 / -1;
        }
        td.time {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
        }
        td.time::before {
          content: attr(data-label);
          color: var(--secondary-text-color);
          font-size: 14px;
        }
        tr.off td.time {
          display: none;
        }
        td.last a.link,
        td.last span {
          display: inline-flex;
          align-items: center;
          min-height: 44px;
        }
      }
      tr.off .mode-label,
      tr.off .first .muted {
        opacity: 0.6;
      }
      select.time {
        min-height: 44px;
        min-width: 96px;
        padding: 0 10px;
        border-radius: 8px;
        border: 1px solid var(--divider-color);
        background: var(--secondary-background-color);
        color: var(--primary-text-color);
        font: inherit;
        cursor: pointer;
      }
      select.time:disabled {
        opacity: 0.45;
        cursor: default;
      }
      select.time:focus-visible {
        outline: 2px solid var(--primary-color);
        outline-offset: 2px;
      }
      .option {
        display: flex;
        align-items: center;
        gap: 16px;
        padding: 14px 0;
        border-top: 1px solid var(--divider-color);
        min-height: 44px;
      }
      .option.nested {
        padding-left: 24px;
      }
      .option-title {
        font-size: 15px;
        font-weight: 600;
      }
      .card > p {
        margin: 0 0 8px;
      }
    `,
  ];
}
