// Modificato per Allarme (derivato da Alarmo, Apache-2.0).
// Dettaglio di un sensore: area, tipo, gruppi e comportamento. Le modalità si scelgono nella tabella dei sensori.
import { LitElement, html, css, nothing, TemplateResult } from 'lit';
import { property, customElement, state } from 'lit/decorators.js';
import { mdiLock, mdiLockOpen } from '@mdi/js';
import { HassEntity, UnsubscribeFunc } from 'home-assistant-js-websocket';

import { AllarmeSensor, EArmModes, Dictionary, AllarmeArea, SensorGroup, HomeAssistant } from '../../types';
import { fetchSensors, saveSensor, deleteSensor, fetchAreas, fetchSensorGroups } from '../../data/websockets';
import { localize } from '../../../localize/localize';
import { Unique, Without, handleError, showErrorDialog, computeName, entityDisplayName, navigate, omit, isDefined } from '../../helpers';
import { sensorConfigByType, getSensorTypeOptions, getConfigurableSensors, binarySensorIcon } from '../../data/sensors';
import { ESensorTypes } from '../../const';
import { Option } from '../../components/allarme-select';
import { SubscribeMixin } from '../../subscribe-mixin';
import { exportPath } from '../../common/navigation';
import { fireEvent } from '../../fire_event';
import { overviewStyles } from '../overview/overview-styles';
import { pageStyles } from '../page-styles';

import '../../dialogs/error-dialog';
import '../../dialogs/manage-sensor-groups-dialog';
import '../../components/allarme-select';
import '../../components/allarme-selector';
import '../../components/allarme-duration-picker';

const MODES: EArmModes[] = [
  EArmModes.ArmedHome,
  EArmModes.ArmedAway,
  EArmModes.ArmedNight,
  EArmModes.ArmedVacation,
  EArmModes.ArmedCustom,
];
const OPENINGS = [ESensorTypes.Window, ESensorTypes.Door, ESensorTypes.Other];
const DELAYED = [ESensorTypes.Window, ESensorTypes.Door, ESensorTypes.Motion, ESensorTypes.Other];

@customElement('allarme-sensor-editor-card')
export class SensorEditorCard extends SubscribeMixin(LitElement) {
  @property() hass!: HomeAssistant;
  @property() narrow!: boolean;
  @property() item!: string;

  @state() private data?: AllarmeSensor;
  @state() private areas: Dictionary<AllarmeArea> = {};
  @state() private sensorGroups: Dictionary<SensorGroup> = {};
  @state() private sensorsList: Option[] = [];
  @state() private entityIdUnlocked = false;
  @state() private loaded = false;
  private dirty = false;

  public hassSubscribe(): Promise<UnsubscribeFunc>[] {
    this._fetchData();
    return [this.hass!.connection.subscribeMessage(() => this._fetchData(), { type: 'allarme_config_updated' })];
  }

  private async _fetchData(): Promise<void> {
    if (!this.hass) return;
    const [areas, sensorGroups, sensors] = await Promise.all([
      fetchAreas(this.hass),
      fetchSensorGroups(this.hass),
      fetchSensors(this.hass),
    ]);
    this.areas = areas;
    this.sensorGroups = sensorGroups;
    // Keep unsaved edits when another change arrives (e.g. a new sensor group).
    if (!this.dirty) {
      this.data = Object.keys(sensors).includes(this.item) ? sensors[this.item] : undefined;
      if (this.data && !this.data.area && Object.keys(areas).length == 1)
        this.data = { ...this.data, area: Object.keys(this.areas)[0] };
    }
    const list = getConfigurableSensors(this.hass, Object.keys(sensors), true);
    this.sensorsList = list.map(e => Object({ ...e, description: e.id, value: e.id }));
    if (!this.hass.states[this.item]) this.entityIdUnlocked = true;
    this.loaded = true;
  }

  private t(key: string, ...args: string[]) {
    return localize(`panels.sensor_editor.${key}`, this.hass.language, ...args);
  }

  private f(key: string, part: 'heading' | 'description') {
    return localize(`panels.sensor_editor.fields.${key}.${part}`, this.hass.language);
  }

  render() {
    if (!this.loaded) return html`<div class="muted">${localize('panels.overview.loading', this.hass.language)}</div>`;
    if (!this.data) {
      return html`
        <div class="page">
          ${this.renderBack()}
          <div class="card muted">${this.t('not_found')}</div>
        </div>
      `;
    }
    const d = this.data;
    const stateObj = this.hass.states[d.entity_id] as HassEntity | undefined;
    const name = stateObj ? entityDisplayName(this.hass, d.entity_id) : d.entity_id;

    return html`
      <div class="page">
        ${this.renderBack()}
        <div class="page-head">
          <div class="grow">
            <h1>${name}</h1>
            <p class="muted">${d.entity_id}${stateObj ? html` · ${this.formatState(stateObj)}` : nothing}</p>
          </div>
        </div>

        <section class="card">
          <h2>${this.t('where_title')}</h2>
          <div class="list">
            ${Object.keys(this.areas).length > 1
        ? this.option(
          'area',
          html`<allarme-select
                  .hass=${this.hass}
                  .items=${Object.values(this.areas).map(e => Object({ value: e.area_id, name: e.name }))}
                  value=${d.area}
                  label=${this.f('area', 'heading')}
                  @value-changed=${(ev: Event) => this.update_({ area: (ev.target as HTMLInputElement).value })}
                  ?invalid=${!d.area}
                ></allarme-select>`,
          { wide: true }
        )
        : nothing}
            ${this.option(
          'device_type',
          html`<allarme-select
                .hass=${this.hass}
                .items=${getSensorTypeOptions(this.hass)}
                label=${this.f('device_type', 'heading')}
                clearable=${true}
                icons=${true}
                value=${d.type}
                @value-changed=${(ev: Event) =>
              this.setType(((ev.target as HTMLInputElement).value || ESensorTypes.Other) as ESensorTypes)}
              ></allarme-select>`,
          { wide: true }
        )}
            ${this.renderModesSummary()}
            ${this.option(
          'group',
          html`
                <div class="stack">
                  <allarme-selector
                    .hass=${this.hass}
                    .items=${Object.keys(this.sensorGroups).map(e => Object({ value: e, name: this.sensorGroups[e].name }))}
                    label=${this.f('group', 'heading')}
                    .value=${d.groups || []}
                    @value-changed=${(ev: CustomEvent) => {
              ev.stopPropagation();
              this.update_({ groups: ev.detail.value as string[] });
            }}
                  ></allarme-selector>
                  <button class="btn outline" @click=${this.manageGroupsClick}>${this.t('manage_groups')}</button>
                </div>
              `,
          { wide: true }
        )}
          </div>
        </section>

        <section class="card">
          <h2>${this.t('behavior_title')}</h2>
          <p class="small muted">${this.t('behavior_description')}</p>
          <div class="list">${this.renderBehavior()}</div>
        </section>

        <section class="card">
          <h2>${this.t('entity_title')}</h2>
          <div class="list">${this.renderEntity()}</div>
        </section>

        <div class="footer">
          <button class="btn primary" @click=${this.saveClick}>${this.hass.localize('ui.common.save')}</button>
          <button class="btn outline" @click=${this.cancelClick}>${this.hass.localize('ui.common.cancel')}</button>
          <span class="grow"></span>
          <button class="btn danger" @click=${this.deleteClick}>${this.t('remove')}</button>
        </div>
      </div>
    `;
  }

  private renderBack() {
    const url = this.backUrl();
    return html`
      <a class="back" href=${url} @click=${(ev: Event) => { ev.preventDefault(); this.cancelClick(); }}>
        <ha-icon icon="mdi:arrow-left"></ha-icon>${localize('menu.sensors', this.hass.language)}
      </a>
    `;
  }

  private option(key: string, control: TemplateResult, opts: { nested?: boolean; wide?: boolean } = {}) {
    return html`
      <div class="opt ${opts.nested ? 'nested' : ''} ${opts.wide ? 'wide' : ''}">
        <div class="grow">
          <div class="opt-title">${this.f(key, 'heading')}</div>
          <div class="small muted">${this.f(key, 'description')}</div>
        </div>
        <div class="control">${control}</div>
      </div>
    `;
  }

  private toggle(key: keyof AllarmeSensor, checked: boolean, disabled = false, nested = false) {
    return this.option(
      key,
      html`<ha-switch
        .checked=${checked}
        ?disabled=${disabled}
        aria-label=${this.f(key, 'heading')}
        @change=${(ev: Event) => this._SetData({ [key]: (ev.target as HTMLInputElement).checked })}
      ></ha-switch>`,
      { nested }
    );
  }

  private renderModesSummary() {
    const d = this.data!;
    const area = d.area ? this.areas[d.area] : undefined;
    const modes = MODES.filter(m => area?.modes[m]?.enabled && (d.always_on || d.modes.includes(m)));
    const url = d.area ? exportPath('sensors', { filter: { area: d.area } }) : exportPath('sensors');
    return html`
      <div class="opt">
        <div class="grow">
          <div class="opt-title">${this.t('modes_title')}</div>
          <div class="small muted">
            ${modes.length ? modes.map(m => localize(`common.modes_short.${m}`, this.hass.language)).join(', ') : this.t('modes_none')}
            · ${this.t('modes_hint')}
          </div>
        </div>
        <a class="btn outline as-link" href=${url} @click=${(ev: Event) => { ev.preventDefault(); this.leave(url); }}>
          ${this.t('modes_open')}
        </a>
      </div>
    `;
  }

  private renderBehavior() {
    const d = this.data!;
    const type = d.type;
    const is = (list: ESensorTypes[]) => !type || list.includes(type);
    const out: TemplateResult[] = [];

    if (is([ESensorTypes.Environmental, ESensorTypes.Tamper, ESensorTypes.Other])) {
      out.push(this.toggle('always_on', d.always_on));
    }
    if (is(DELAYED)) {
      out.push(this.toggle('use_exit_delay', d.use_exit_delay, d.always_on));
      if (type == ESensorTypes.Motion && d.use_exit_delay) {
        out.push(this.toggle('allow_open', d.allow_open, d.always_on || d.arm_on_close, true));
      }
      out.push(this.toggle('use_entry_delay', d.use_entry_delay, d.always_on));
      if (d.use_entry_delay) {
        out.push(
          this.option(
            'entry_delay',
            html`<allarme-duration-picker
              .hass=${this.hass}
              max="900"
              placeholder="-"
              ?disabled=${!isDefined(d.entry_delay)}
              value=${d.entry_delay}
              @value-changed=${(ev: CustomEvent) => this._SetData({ entry_delay: ev.detail.value })}
            ></allarme-duration-picker>`,
            { nested: true, wide: true }
          )
        );
      }
      out.push(
        this.option(
          'delay_on',
          html`<allarme-duration-picker
            .hass=${this.hass}
            max="300"
            step="5"
            placeholder="-"
            ?disabled=${!isDefined(d.delay_on)}
            value=${d.delay_on}
            @value-changed=${(ev: CustomEvent) => this._SetData({ delay_on: ev.detail.value })}
          ></allarme-duration-picker>`,
          { wide: true }
        )
      );
    }
    if (is([ESensorTypes.Door, ESensorTypes.Other])) {
      out.push(this.toggle('arm_on_close', d.arm_on_close, d.always_on));
    }
    if (is(OPENINGS)) {
      out.push(this.toggle('auto_bypass', d.auto_bypass, d.always_on));
      if (d.auto_bypass) out.push(this.renderBypassModes());
      out.push(this.toggle('allow_open', d.allow_open, d.always_on || d.arm_on_close));
    }
    out.push(this.toggle('trigger_unavailable', d.trigger_unavailable));
    return out;
  }

  private renderBypassModes() {
    const d = this.data!;
    const modes = this.modesByArea(d.area).filter(m => d.modes.includes(m));
    return this.option(
      'auto_bypass_modes',
      html`<div class="chips">
        ${modes.length
          ? modes.map(m => {
            const on = d.auto_bypass_modes.includes(m);
            return html`<button class="chip ${on ? 'sel' : ''}" aria-pressed=${on ? 'true' : 'false'} @click=${() => this.setBypassMode(m)}>
                ${localize(`common.modes_short.${m}`, this.hass.language)}
              </button>`;
          })
          : html`<span class="small muted">${this.t('modes_none')}</span>`}
      </div>`,
      { nested: true, wide: true }
    );
  }

  private renderEntity() {
    const d = this.data!;
    let list = [...this.sensorsList];
    if (!list.find(e => e.value == d.entity_id)) {
      list = [
        <Option>{
          value: d.entity_id,
          description: d.entity_id,
          name: entityDisplayName(this.hass, this.item!),
          icon: binarySensorIcon(this.hass.states[this.item]),
        },
        ...list,
      ];
    }
    return this.option(
      'entity',
      html`<div class="entity">
        <allarme-select
          .hass=${this.hass}
          .items=${list}
          .value=${d.new_entity_id || d.entity_id}
          label=${this.f('entity', 'heading')}
          @value-changed=${(ev: Event) => this.update_({ new_entity_id: (ev.target as HTMLInputElement).value })}
          ?disabled=${!this.entityIdUnlocked}
          ?icons=${true}
          ?invalid=${this.hass.states[d.new_entity_id || d.entity_id] === undefined}
        ></allarme-select>
        <ha-icon-button
          .path=${this.entityIdUnlocked ? mdiLockOpen : mdiLock}
          .label=${this.t(this.entityIdUnlocked ? 'lock' : 'unlock')}
          @click=${() => (this.entityIdUnlocked = !this.entityIdUnlocked)}
        ></ha-icon-button>
      </div>`,
      { wide: true }
    );
  }

  private formatState(stateObj: HassEntity) {
    const h = this.hass as any;
    return h.formatEntityState ? h.formatEntityState(stateObj) : stateObj.state;
  }

  private modesByArea(area_id?: string): EArmModes[] {
    const modesOf = (a: AllarmeArea) => MODES.filter(m => a.modes[m]?.enabled);
    if (area_id && this.areas[area_id]) return modesOf(this.areas[area_id]);
    const all = Object.values(this.areas).map(modesOf);
    return all.length ? all.reduce((a, b) => a.filter(i => b.includes(i))) : [];
  }

  private update_(changes: Partial<AllarmeSensor>) {
    if (!this.data) return;
    this.dirty = true;
    this.data = { ...this.data, ...changes };
  }

  private _SetData(data: Partial<AllarmeSensor>) {
    if (!this.data) return;
    this.dirty = true;
    for (const [key, val] of Object.entries(data)) {
      switch (key) {
        case 'always_on':
          this.data = { ...this.data, always_on: val == true };
          if (val)
            this.data = {
              ...this.data,
              arm_on_close: false,
              use_exit_delay: false,
              use_entry_delay: false,
              allow_open: false,
              auto_bypass: false,
            };
          break;
        case 'use_entry_delay':
          this.data = { ...this.data, use_entry_delay: val == true };
          break;
        case 'use_exit_delay':
          this.data = { ...this.data, use_exit_delay: val == true };
          if (this.data.type === ESensorTypes.Motion && !val) this.data = { ...this.data, allow_open: false };
          break;
        case 'arm_on_close':
          this.data = { ...this.data, arm_on_close: val == true };
          if (val) this.data = { ...this.data, always_on: false, allow_open: false };
          break;
        case 'allow_open':
          this.data = { ...this.data, allow_open: val == true };
          if (val) this.data = { ...this.data, arm_on_close: false, always_on: false };
          break;
        case 'auto_bypass':
          this.data = { ...this.data, auto_bypass: val == true };
          if (val) this.data = { ...this.data, always_on: false };
          break;
        case 'trigger_unavailable':
          this.data = { ...this.data, trigger_unavailable: val == true };
          break;
        case 'entry_delay':
          this.data = { ...this.data, entry_delay: val as number | null };
          break;
        case 'delay_on':
          this.data = { ...this.data, delay_on: val as number | null };
          break;
      }
    }
  }

  private setBypassMode(mode: EArmModes) {
    if (!this.data) return;
    this.update_({
      auto_bypass_modes: this.data.auto_bypass_modes.includes(mode)
        ? Without(this.data.auto_bypass_modes, mode)
        : Unique(this.data.auto_bypass_modes.concat([mode])),
    });
  }

  // The type brings its default behavior; the modes stay as chosen in the sensors table.
  private setType(type: ESensorTypes) {
    if (!this.data) return;
    const settings = type != ESensorTypes.Other ? sensorConfigByType(this.modesByArea(this.data.area))[type] : {};
    this.update_({ ...omit(settings, 'modes'), type: type });
  }

  private deleteClick(ev: Event) {
    deleteSensor(this.hass, this.item)
      .catch(e => handleError(e, ev))
      .then(() => this.leave(exportPath('sensors')));
  }

  private saveClick(ev: Event) {
    if (!this.data) return;
    const errors: string[] = [];

    if (this.data.new_entity_id && this.data.new_entity_id == this.data.entity_id) this.data = omit(this.data, 'new_entity_id');

    this.data = {
      ...this.data,
      auto_bypass_modes: this.data.auto_bypass_modes.filter(e => this.data!.modes.includes(e)),
    };

    if (!this.data.area) errors.push(localize('panels.sensors.cards.editor.errors.no_area', this.hass.language));
    if (this.data.auto_bypass && !this.data.auto_bypass_modes.length)
      errors.push(localize('panels.sensors.cards.editor.errors.no_auto_bypass_modes', this.hass.language));
    if (errors.length) {
      showErrorDialog(
        ev,
        html`
          ${localize('panels.sensors.cards.editor.errors.description', this.hass.language)}
          <ul>
            ${errors.map(e => html`<li>${e}</li>`)}
          </ul>
        `
      );
    } else {
      saveSensor(this.hass, { ...this.data })
        .catch(e => handleError(e, ev))
        .then(() => this.leave(this.backUrl()));
    }
  }

  private backUrl() {
    return this.data?.area ? exportPath('sensors', { filter: { area: this.data.area } }) : exportPath('sensors');
  }

  private cancelClick() {
    this.leave(this.backUrl());
  }

  private leave(url: string) {
    this.dirty = false;
    navigate(this, url, true);
  }

  private manageGroupsClick(ev: Event) {
    fireEvent(ev.target as HTMLElement, 'show-dialog', {
      dialogTag: 'allarme-manage-sensor-groups-dialog',
      dialogImport: () => import('../../dialogs/manage-sensor-groups-dialog'),
      dialogParams: {},
    });
  }

  static styles = [
    overviewStyles,
    pageStyles,
    css`
      .page {
        max-width: 760px;
      }
      .back {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-height: 44px;
        color: var(--primary-color);
        font-weight: 600;
        text-decoration: none;
        align-self: flex-start;
      }
      .card > h2 {
        margin: 0;
      }
      .card > p {
        margin: 4px 0 0;
      }
      .opt {
        display: flex;
        align-items: center;
        gap: 16px;
        padding: 14px 0;
        border-top: 1px solid var(--divider-color);
        min-height: 44px;
      }
      .list > .opt:first-child {
        border-top: none;
      }
      .opt.nested {
        padding-left: 24px;
      }
      .opt-title {
        font-size: 15px;
        font-weight: 600;
      }
      .opt.wide .control {
        flex: 0 1 300px;
        min-width: 0;
      }
      .stack {
        display: flex;
        flex-direction: column;
        gap: 8px;
        align-items: stretch;
      }
      .entity {
        display: flex;
        align-items: center;
        gap: 4px;
      }
      .entity allarme-select {
        flex: 1;
        min-width: 0;
      }
      .as-link {
        display: inline-flex;
        align-items: center;
        text-decoration: none;
        box-sizing: border-box;
        white-space: nowrap;
      }
      .footer {
        display: flex;
        gap: 10px;
        flex-wrap: wrap;
        align-items: center;
      }
      .btn.danger {
        background: transparent;
        border: 1px solid var(--error-color, #b3261e);
        color: var(--error-color, #b3261e);
      }
      @media (max-width: 600px) {
        .opt.wide {
          flex-direction: column;
          align-items: stretch;
        }
        .opt.wide .control {
          flex: 1 1 auto;
        }
      }
    `,
  ];
}
