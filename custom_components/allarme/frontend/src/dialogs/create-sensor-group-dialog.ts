// Modificato per Allarme (derivato da Alarmo, Apache-2.0).
// Nuovo / Modifica gruppo di sensori: nome, sensori, quanti devono scattare e in quanto tempo.
import { LitElement, html, css, nothing, CSSResultGroup } from 'lit';
import { property, customElement, state } from 'lit/decorators.js';
import { mdiClose, mdiHelpCircleOutline } from '@mdi/js';
import { fetchSensors, fetchSensorGroups, saveSensorGroup, deleteSensorGroup } from '../data/websockets';
import { Dictionary, AllarmeSensor, SensorGroup, HomeAssistant } from '../types';
import { localize } from '../../localize/localize';
import { UnsubscribeFunc } from 'home-assistant-js-websocket';
import { SubscribeMixin } from '../subscribe-mixin';
import { computeName, handleError, prettyPrint, showErrorDialog } from '../helpers';
import { ESensorIcons, ESensorTypes } from '../const';
import { fireEvent } from '../fire_event';
import { allarmeDialogStyles } from './dialog-styles';

import '../components/allarme-duration-picker';
import './confirm-delete-dialog';

@customElement('allarme-create-sensor-group-dialog')
export class CreateSensorGroupDialog extends SubscribeMixin(LitElement) {
  @property({ attribute: false })
  public hass!: HomeAssistant;

  @state()
  private _params?: any;

  @state()
  sensorGroups: Dictionary<SensorGroup> = {};

  @state()
  sensors: Dictionary<AllarmeSensor> = {};

  @state()
  data!: SensorGroup;

  public hassSubscribe(): Promise<UnsubscribeFunc>[] {
    this._fetchData();
    return [this.hass!.connection.subscribeMessage(() => this._fetchData(), { type: 'allarme_config_updated' })];
  }

  private async _fetchData(): Promise<void> {
    if (!this.hass) return;
    this.sensorGroups = await fetchSensorGroups(this.hass);
    this.sensors = await fetchSensors(this.hass);
  }

  public async showDialog(params: any): Promise<void> {
    await this._fetchData();
    this._params = params;
    if (params.group_id && Object.keys(this.sensorGroups).includes(params.group_id)) {
      this.data = { ...this.sensorGroups[params.group_id] };
    } else {
      this.data = {
        name: '',
        entities: [],
        timeout: 600,
        event_count: 2,
      };
    }
    await this.updateComplete;
  }

  public async closeDialog() {
    this._params = undefined;
  }

  private t(key: string, ...args: string[]) {
    return localize(`panels.dialogs.${key}`, this.hass.language, ...args);
  }

  render() {
    if (!this._params) return html``;
    const editing = !!this.data.group_id;
    const count = this.data.entities.length;
    const eventCount = Math.min(this.data.event_count, Math.max(count, 2));
    return html`
      <ha-dialog open @closed=${this.closeDialog}>
        <ha-dialog-header slot="header">
          <ha-icon-button
            slot="navigationIcon"
            data-dialog="close"
            .label=${this.hass.localize('ui.common.close')}
            .path=${mdiClose}
          ></ha-icon-button>
          <div slot="title">
            ${editing
        ? this.t('group_edit_title', '{name}', this.sensorGroups[this.data.group_id!]?.name || '')
        : this.t('group_new_title')}
          </div>
        </ha-dialog-header>
        <div class="body">
          <p class="text muted">${this.t('groups_description')}</p>

          <div class="field">
            <ha-input
              label=${this.hass.localize('ui.common.name')}
              .value=${this.data.name}
              autocomplete="off"
              @input=${(ev: Event) => (this.data = { ...this.data, name: String((ev.target as HTMLInputElement).value) })}
            ></ha-input>
          </div>

          <div class="field">
            <span class="label">${this.t('group_sensors')}</span>
            <span class="hint">${this.t('group_sensors_hint', '{count}', String(count))}</span>
            ${this.renderSensorOptions()}
          </div>

          ${count > 2
        ? html`
                <div class="field">
                  <span class="label">${this.t('group_event_count')}</span>
                  <span class="hint">${this.t('group_event_count_hint')}</span>
                  <div class="seg" role="group" aria-label=${this.t('group_event_count')}>
                    ${Array.from({ length: count - 1 }, (_, i) => i + 2).map(
          n => html`<button
                          class=${n == eventCount ? 'sel' : ''}
                          aria-pressed=${n == eventCount ? 'true' : 'false'}
                          @click=${() => (this.data = { ...this.data, event_count: n })}
                        >
                          ${n}
                        </button>`
        )}
                  </div>
                </div>
              `
        : nothing}

          <div class="field">
            <span class="label">${this.t('group_timeout')}</span>
            <span class="hint">${this.t('group_timeout_hint')}</span>
            <allarme-duration-picker
              .hass=${this.hass}
              min="10"
              max="900"
              .value=${this.data.timeout}
              ?required=${true}
              @value-changed=${(ev: CustomEvent) => (this.data = { ...this.data, timeout: ev.detail.value })}
            ></allarme-duration-picker>
          </div>
        </div>
        <ha-dialog-footer slot="footer">
          <div class="actions" slot="primaryAction">
            ${editing
        ? html`<button class="btn danger" @click=${this.deleteClick}>${this.t('group_delete')}</button>`
        : nothing}
            <span class="grow"></span>
            <button class="btn" @click=${this.closeDialog}>${this.hass.localize('ui.common.cancel')}</button>
            <button class="btn primary" @click=${this.saveClick}>${this.hass.localize('ui.common.save')}</button>
          </div>
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  private renderSensorOptions() {
    // A sensor may belong to any number of groups at once: every sensor is selectable.
    const sensors = Object.keys(this.sensors)
      .map(e => {
        const stateObj = this.hass!.states[e];
        const type = Object.entries(ESensorTypes).find(([, v]) => v == this.sensors[e].type)?.[0];
        return {
          value: e,
          name: stateObj ? prettyPrint(computeName(stateObj)) : e,
          icon: type ? ESensorIcons[type] : mdiHelpCircleOutline,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));

    if (!sensors.length) return html`<span class="hint">${this.t('group_no_sensors')}</span>`;

    return html`
      <div class="chips">
        ${sensors.map(s => {
      const on = this.data.entities.includes(s.value);
      return html`<button
            class="chip ${on ? 'sel' : ''}"
            aria-pressed=${on ? 'true' : 'false'}
            @click=${() => this.toggleSensor(s.value, !on)}
          >
            <ha-svg-icon .path=${s.icon}></ha-svg-icon>${s.name}
          </button>`;
    })}
      </div>
    `;
  }

  private toggleSensor(entity: string, on: boolean) {
    const entities = on ? [...this.data.entities, entity] : this.data.entities.filter(e => e != entity);
    this.data = { ...this.data, entities };
  }

  private saveClick(ev: Event) {
    const name = this.data.name.trim();
    if (!name.length)
      showErrorDialog(ev, localize('panels.sensors.dialogs.create_group.errors.invalid_name', this.hass.language));
    else if (
      (!this.data.group_id || name != this.sensorGroups[this.data.group_id].name) &&
      Object.values(this.sensorGroups).find(
        e => e.group_id != this.data.group_id && e.name.toLowerCase() == name.toLowerCase()
      )
    )
      showErrorDialog(ev, localize('panels.sensors.dialogs.create_group.errors.invalid_name', this.hass.language));
    else if (this.data.entities.length < 2)
      showErrorDialog(
        ev,
        localize('panels.sensors.dialogs.create_group.errors.insufficient_sensors', this.hass.language)
      );
    else {
      let data = { ...this.data, name };
      if (data.event_count > data.entities.length) data = { ...data, event_count: data.entities.length };
      saveSensorGroup(this.hass, data)
        .catch(e => handleError(e, ev))
        .then(() => {
          this.closeDialog();
        });
    }
  }

  private deleteClick(ev: Event) {
    if (!this.data.group_id) return;
    const groupId = this.data.group_id;
    fireEvent(ev.target as HTMLElement, 'show-dialog', {
      dialogTag: 'allarme-confirm-delete-dialog',
      dialogImport: () => import('./confirm-delete-dialog'),
      dialogParams: {
        title: this.t('group_delete_title'),
        description: this.t('group_delete_text', '{name}', this.data.name),
        cancel: () => {},
        confirm: () => {
          deleteSensorGroup(this.hass, groupId)
            .catch(e => handleError(e, ev))
            .then(() => {
              this.closeDialog();
            });
        },
      },
    });
  }

  static get styles(): CSSResultGroup {
    return [
      allarmeDialogStyles,
      css`
        .muted {
          color: var(--secondary-text-color);
        }
        allarme-duration-picker {
          display: block;
          max-width: 300px;
        }
      `,
    ];
  }
}
