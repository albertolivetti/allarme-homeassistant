// Modificato per Allarme (derivato da Alarmo, Apache-2.0).
// Vista "Sensori": filtro per area e, per ogni area, una tabella sensori × modalità.
import { LitElement, html, css, nothing, PropertyValues, TemplateResult } from 'lit';
import { property, state, customElement } from 'lit/decorators.js';
import { UnsubscribeFunc } from 'home-assistant-js-websocket';
import { mdiCheck } from '@mdi/js';

import { loadHaForm } from '../../load-ha-elements';
import { fetchAreas, fetchSensors, saveSensor } from '../../data/websockets';
import { SubscribeMixin } from '../../subscribe-mixin';
import { localize } from '../../../localize/localize';
import { entityDisplayName, handleError, navigate, sortAlphabetically } from '../../helpers';
import { AllarmeArea, AllarmeSensor, Dictionary, EArmModes, HomeAssistant } from '../../types';
import { exportPath, Path } from '../../common/navigation';
import { overviewStyles } from '../overview/overview-styles';
import { sensorTone } from '../../common/sensor-state';

import './sensor-editor-card.ts';
import './add-sensors-card.ts';

const MODES: EArmModes[] = [
  EArmModes.ArmedHome,
  EArmModes.ArmedAway,
  EArmModes.ArmedNight,
  EArmModes.ArmedVacation,
  EArmModes.ArmedCustom,
];
const NO_AREA = 'no_area';
const ALL = 'all';

type Group = { id: string; name: string; area?: AllarmeArea; sensors: AllarmeSensor[] };

@customElement('allarme-view-sensors')
export class AlarmViewSensors extends SubscribeMixin(LitElement) {
  @property() hass?: HomeAssistant;
  @property() narrow!: boolean;
  @property() path!: Path;

  @state() private areas?: Dictionary<AllarmeArea>;
  @state() private sensors?: Dictionary<AllarmeSensor>;
  @state() private selectedArea = ALL;
  @state() private selectedMode?: EArmModes;

  public hassSubscribe(): Promise<UnsubscribeFunc>[] {
    this._fetchData();
    return [this.hass!.connection.subscribeMessage(() => this._fetchData(), { type: 'allarme_config_updated' })];
  }

  private async _fetchData(): Promise<void> {
    if (!this.hass) return;
    const [areas, sensors] = await Promise.all([fetchAreas(this.hass), fetchSensors(this.hass)]);
    this.areas = areas;
    this.sensors = sensors;
  }

  firstUpdated() {
    (async () => await loadHaForm())();
  }

  willUpdate(changedProps: PropertyValues) {
    if (changedProps.has('path') && this.path) {
      this.selectedArea = this.path.filter?.area ? String(this.path.filter.area) : ALL;
      this.selectedMode = this.path.filter?.mode as EArmModes | undefined;
    }
  }

  // Only the state of our own sensors matters among hass changes.
  shouldUpdate(changedProps: PropertyValues) {
    const oldHass = changedProps.get('hass') as HomeAssistant | undefined;
    if (oldHass && changedProps.size == 1 && this.sensors) {
      return Object.keys(this.sensors).some(id => oldHass.states[id] !== this.hass!.states[id]);
    }
    return true;
  }

  private t(key: string, ...args: string[]) {
    return localize(`panels.sensors_table.${key}`, this.hass!.language, ...args);
  }

  private modeName(mode: EArmModes) {
    return localize(`common.modes_short.${mode}`, this.hass!.language);
  }

  render() {
    if (!this.hass) return nothing;
    if (this.path.params.edit) {
      return html`
        <allarme-sensor-editor-card
            .hass=${this.hass}
            .narrow=${this.narrow}
            .item=${this.path.params.edit}
          ></allarme-sensor-editor-card>
      `;
    }
    if (this.path.subpage == 'add') {
      return html`
        <allarme-add-sensors-card
          .hass=${this.hass}
          .narrow=${this.narrow}
          .area=${this.path.filter?.area}
        ></allarme-add-sensors-card>
      `;
    }
    if (!this.areas || !this.sensors) {
      return html`<div class="muted">${localize('panels.overview.loading', this.hass.language)}</div>`;
    }

    const groups = this.groups();
    const visible = groups.filter(g => this.selectedArea == ALL || g.id == this.selectedArea);
    const total = Object.keys(this.sensors).length;

    return html`
      <div class="page">
        <div class="page-head">
          <div class="grow">
            <h1>${localize('menu.sensors', this.hass.language)}</h1>
            <p class="muted">${this.t('description')}</p>
          </div>
          <button class="btn primary" @click=${this.addClick}>${this.t('add')}</button>
        </div>

        <div class="chips" role="group" aria-label=${this.t('filter_area')}>
          ${this.chip(ALL, this.t('all_areas', 'count', String(total)))}
          ${groups.map(g => this.chip(g.id, `${g.name} · ${g.sensors.length}`))}
          ${this.selectedMode
        ? html`<button class="chip mode" @click=${() => this.setFilter(this.selectedArea, undefined)}>
                ${this.t('only_mode', 'mode', this.modeName(this.selectedMode))}
                <span aria-hidden="true">✕</span>
              </button>`
        : nothing}
        </div>

        ${visible.length
        ? visible.map(g => this.renderGroup(g))
        : html`<div class="card muted">${localize('panels.sensors.cards.sensors.table.no_items', this.hass.language)}</div>`}

        <p class="small muted">${this.t('legend')}</p>
      </div>
    `;
  }

  private chip(id: string, label: string) {
    const sel = this.selectedArea == id;
    return html`
      <button class="chip ${sel ? 'sel' : ''}" aria-pressed=${sel ? 'true' : 'false'} @click=${() => this.setFilter(id, this.selectedMode)}>
        ${label}
      </button>
    `;
  }

  private setFilter(area: string, mode?: EArmModes) {
    const filter: Dictionary<string> = {};
    if (area != ALL) filter.area = area;
    if (mode) filter.mode = mode;
    const url = Object.keys(filter).length ? exportPath('sensors', { filter }) : exportPath('sensors');
    navigate(this, url, true);
  }

  private groups(): Group[] {
    const areas = Object.values(this.areas!).sort(sortAlphabetically);
    const sensors = Object.values(this.sensors!);
    const byName = (a: AllarmeSensor, b: AllarmeSensor) =>
      this.sensorName(a).localeCompare(this.sensorName(b), this.hass!.language);
    const groups: Group[] = areas.map(area => ({
      id: String(area.area_id),
      name: area.name,
      area,
      sensors: sensors.filter(s => s.area == area.area_id).sort(byName),
    }));
    const orphans = sensors.filter(s => !s.area || !this.areas![s.area]).sort(byName);
    if (orphans.length) groups.unshift({ id: NO_AREA, name: this.t('no_area'), sensors: orphans });
    return groups;
  }

  private sensorName(sensor: AllarmeSensor) {
    return entityDisplayName(this.hass!, sensor.entity_id);
  }

  private renderGroup(group: Group): TemplateResult {
    const areaModes = group.area ? MODES.filter(m => group.area!.modes[m]?.enabled) : [];
    // Columns: modes enabled in any area, so tables line up; "n.d." where this area lacks the mode.
    const columns = MODES.filter(m => Object.values(this.areas!).some(a => a.modes[m]?.enabled));
    let sensors = group.sensors;
    if (this.selectedMode) sensors = sensors.filter(s => s.always_on || s.modes.includes(this.selectedMode!));

    return html`
      <section class="card table-card">
        <div class="area-top">
          <h2 class="grow">${group.area ? localize('panels.areas.area', this.hass!.language, 'name', group.name) : group.name}</h2>
          <span class="small muted">
            ${group.area
        ? this.t('summary', 'count', String(group.sensors.length), 'modes', areaModes.map(m => this.modeName(m)).join(', ') || '—')
        : this.t('no_area_hint')}
          </span>
        </div>
        <div class="scroll">
          <table>
            <thead>
              <tr>
                <th class="first">${this.t('columns.sensor')}</th>
                <th class="col-state">${this.t('columns.state')}</th>
                ${columns.map(m => html`<th class="center ${m == this.selectedMode ? 'hl' : ''}">${this.modeName(m)}</th>`)}
                <th class="col-behavior">${this.t('columns.behavior')}</th>
                <th class="last center">${this.t('columns.enabled')}</th>
              </tr>
            </thead>
            <tbody>
              ${sensors.length
        ? sensors.map(s => this.renderRow(s, columns, areaModes))
        : html`<tr><td class="first muted" colspan=${columns.length + 4}>${this.t('none_in_mode')}</td></tr>`}
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  private renderRow(sensor: AllarmeSensor, columns: EArmModes[], areaModes: EArmModes[]): TemplateResult {
    const name = this.sensorName(sensor);
    const off = !sensor.enabled;
    const editUrl = exportPath('sensors', { params: { edit: sensor.entity_id } });
    return html`
      <tr class=${off ? 'off' : ''}>
        <td class="first">
          <a class="name" href=${editUrl} @click=${(ev: Event) => this.openEditor(ev, sensor.entity_id)}>${name}</a>
          <div class="small muted wide-only">
            ${localize(`panels.sensors.cards.editor.fields.device_type.choose.${sensor.type}.name`, this.hass!.language)}
            · ${sensor.entity_id}
          </div>
          <div class="narrow-only">
            ${this.renderState(sensor)}
            <div class="small muted">${this.behavior(sensor)}</div>
          </div>
        </td>
        <td class="col-state">${this.renderState(sensor)}</td>
        ${columns.map(mode => html`<td class="center">${this.renderCell(sensor, mode, areaModes, name)}</td>`)}
        <td class="behavior col-behavior">${this.behavior(sensor)}</td>
        <td class="last center">
          <ha-switch
            .checked=${sensor.enabled}
            aria-label=${this.t('enabled_label', 'name', name)}
            @change=${(ev: Event) => this.save(ev, { entity_id: sensor.entity_id, enabled: (ev.target as HTMLInputElement).checked })}
          ></ha-switch>
        </td>
      </tr>
    `;
  }

  private renderCell(sensor: AllarmeSensor, mode: EArmModes, areaModes: EArmModes[], name: string) {
    if (!areaModes.includes(mode)) {
      return html`<span class="small muted" title=${this.t('na_title')}>${this.t('na')}</span>`;
    }
    const on = sensor.always_on || sensor.modes.includes(mode);
    return html`
      <button
        class="cell ${on ? 'on' : ''}"
        aria-pressed=${on ? 'true' : 'false'}
        aria-label=${this.t('cell_label', 'name', name, 'mode', this.modeName(mode))}
        title=${sensor.always_on ? this.t('always_on') : ''}
        ?disabled=${sensor.always_on || !sensor.enabled}
        @click=${(ev: Event) => this.toggleMode(ev, sensor, mode)}
      >
        ${on ? html`<ha-svg-icon .path=${mdiCheck}></ha-svg-icon>` : nothing}
      </button>
    `;
  }

  private renderState(sensor: AllarmeSensor) {
    const stateObj = this.hass!.states[sensor.entity_id];
    if (!stateObj) return html`<span class="pill warn">${this.hass!.localize('state_badge.default.entity_not_found') || '?'}</span>`;
    const formatted = (this.hass as any).formatEntityState ? (this.hass as any).formatEntityState(stateObj) : stateObj.state;
    return html`<span class="pill ${sensorTone(stateObj)}">${formatted}</span>`;
  }

  private behavior(sensor: AllarmeSensor): string {
    if (!sensor.enabled) return this.t('behavior.disabled');
    if (sensor.always_on) return this.t('behavior.always_on');
    const parts: string[] = [];
    if (sensor.use_entry_delay) {
      parts.push(
        sensor.entry_delay != null
          ? this.t('behavior.entry_delay_s', 'n', String(sensor.entry_delay))
          : this.t('behavior.entry_delay')
      );
    } else parts.push(this.t('behavior.immediate'));
    if (sensor.auto_bypass) parts.push(this.t('behavior.auto_bypass'));
    if (sensor.allow_open) parts.push(this.t('behavior.allow_open'));
    if (sensor.arm_on_close) parts.push(this.t('behavior.arm_on_close'));
    if (sensor.trigger_unavailable) parts.push(this.t('behavior.trigger_unavailable'));
    return parts.join(' · ');
  }

  private toggleMode(ev: Event, sensor: AllarmeSensor, mode: EArmModes) {
    const modes = sensor.modes.includes(mode) ? sensor.modes.filter(m => m != mode) : [...sensor.modes, mode];
    this.save(ev, { entity_id: sensor.entity_id, modes });
  }

  private save(ev: Event, data: Partial<AllarmeSensor> & { entity_id: string }) {
    // Optimistic update; allarme_config_updated brings back the saved state.
    this.sensors = { ...this.sensors!, [data.entity_id]: { ...this.sensors![data.entity_id], ...data } };
    saveSensor(this.hass!, data)
      .catch(e => {
        handleError(e, ev.target as HTMLElement);
        this._fetchData();
      })
      .then();
  }

  private openEditor(ev: Event, entity_id: string) {
    ev.preventDefault();
    navigate(this, exportPath('sensors', { params: { edit: entity_id } }), true);
  }

  private addClick() {
    const area = this.selectedArea != ALL && this.selectedArea != NO_AREA ? this.selectedArea : undefined;
    navigate(this, area ? exportPath('sensors', 'add', { filter: { area } }) : exportPath('sensors', 'add'), true);
  }

  static styles = [
    overviewStyles,
    css`
      .page {
        display: flex;
        flex-direction: column;
        gap: 16px;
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
      .chips {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
      }
      .chip {
        min-height: 44px;
        padding: 0 16px;
        border-radius: 999px;
        border: 1px solid var(--divider-color);
        background: var(--card-background-color);
        color: var(--primary-text-color);
        font-size: 14px;
        font-weight: 600;
      }
      .chip.sel {
        background: var(--primary-text-color);
        color: var(--card-background-color);
        border-color: var(--primary-text-color);
      }
      .chip.mode {
        border-color: var(--primary-color);
        color: var(--primary-color);
        display: inline-flex;
        align-items: center;
        gap: 8px;
      }
      .table-card {
        padding: 0;
        overflow: hidden;
      }
      .area-top {
        display: flex;
        align-items: center;
        gap: 12px;
        flex-wrap: wrap;
        padding: 16px 18px 8px;
      }
      .area-top h2 {
        margin: 0;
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
        white-space: nowrap;
      }
      th.hl {
        color: var(--primary-color);
      }
      td {
        padding: 6px 10px;
        border-top: 1px solid var(--divider-color);
        vertical-align: middle;
      }
      .center {
        text-align: center;
      }
      .first {
        padding-left: 18px;
      }
      .last {
        padding-right: 18px;
      }
      a.name {
        font-weight: 600;
        color: var(--primary-text-color);
        text-decoration: none;
        display: inline-block;
        padding: 4px 0;
      }
      a.name:hover {
        color: var(--primary-color);
        text-decoration: underline;
      }
      tr.off a.name,
      tr.off .behavior {
        opacity: 0.6;
      }
      .behavior {
        color: var(--secondary-text-color);
        font-size: 13px;
      }
      .cell {
        width: 44px;
        height: 44px;
        border-radius: 12px;
        border: 1px solid var(--divider-color);
        background: var(--card-background-color);
        color: var(--text-primary-color, #fff);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        padding: 0;
      }
      .narrow-only {
        display: none;
      }
      @media (max-width: 700px) {
        table {
          min-width: 0;
        }
        .col-state,
        .col-behavior,
        .wide-only {
          display: none;
        }
        .narrow-only {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          gap: 4px;
          padding-bottom: 4px;
        }
        th.first,
        td.first {
          position: sticky;
          left: 0;
          z-index: 1;
          background: var(--card-background-color);
          min-width: 140px;
          max-width: 46vw;
          padding-left: 14px;
          box-shadow: 1px 0 0 var(--divider-color);
        }
        th {
          white-space: normal;
          font-size: 11px;
          letter-spacing: 0;
          padding: 8px 4px;
        }
        td {
          padding: 6px 4px;
        }
        .last {
          padding-right: 12px;
        }
        .area-top {
          padding: 14px 14px 8px;
        }
      }
      .cell.on {
        background: var(--primary-color);
        border-color: var(--primary-color);
      }
      .cell:hover:not(:disabled) {
        border-color: var(--primary-color);
      }
    `,
  ];
}
