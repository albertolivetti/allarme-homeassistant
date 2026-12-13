// Modificato per Allarme (derivato da Alarmo, Apache-2.0).
// Elenco dei gruppi di sensori, con accesso a modifica e creazione.
import { LitElement, html, css, CSSResultGroup } from 'lit';
import { property, customElement, state } from 'lit/decorators.js';
import { mdiClose, mdiChevronRight, mdiFolderOutline } from '@mdi/js';
import { fetchSensors, fetchSensorGroups } from '../data/websockets';
import { Dictionary, AllarmeSensor, SensorGroup, HomeAssistant } from '../types';
import { UnsubscribeFunc } from 'home-assistant-js-websocket';
import { SubscribeMixin } from '../subscribe-mixin';
import { localize } from '../../localize/localize';
import { fireEvent } from '../fire_event';
import { computeName, prettyPrint } from '../helpers';
import { allarmeDialogStyles } from './dialog-styles';

import './create-sensor-group-dialog';

@customElement('allarme-manage-sensor-groups-dialog')
export class ManageSensorGroupsDialog extends SubscribeMixin(LitElement) {
  @property({ attribute: false })
  public hass!: HomeAssistant;

  @state()
  private _params?: any;

  @state()
  sensorGroups: Dictionary<SensorGroup> = {};

  @state()
  sensors: Dictionary<AllarmeSensor> = {};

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
    const groups = Object.values(this.sensorGroups).sort((a, b) => a.name.localeCompare(b.name));
    return html`
      <ha-dialog open @closed=${this.closeDialog}>
        <ha-dialog-header slot="header">
          <ha-icon-button
            slot="navigationIcon"
            data-dialog="close"
            .label=${this.hass.localize('ui.common.close')}
            .path=${mdiClose}
          ></ha-icon-button>
          <div slot="title">${this.t('groups_title')}</div>
        </ha-dialog-header>
        <div class="body">
          <p class="text muted">${this.t('groups_description')}</p>
          <div class="items">
            ${groups.length
        ? groups.map(e => this.renderGroup(e))
        : html`<div class="empty">${this.t('groups_empty')}</div>`}
          </div>
        </div>
        <ha-dialog-footer slot="footer">
          <div class="actions" slot="primaryAction">
            <span class="grow"></span>
            <button class="btn" @click=${this.closeDialog}>${this.hass.localize('ui.common.close')}</button>
            <button class="btn primary" @click=${this.createGroupClick}>${this.t('group_new')}</button>
          </div>
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  private renderGroup(item: SensorGroup) {
    const names = item.entities
      .map(e => (this.hass.states[e] ? prettyPrint(computeName(this.hass.states[e])) : e))
      .join(', ');
    return html`
      <button class="item" @click=${(ev: Event) => this.editGroupClick(ev, item.group_id!)}>
        <span class="icon"><ha-svg-icon .path=${mdiFolderOutline}></ha-svg-icon></span>
        <span class="grow text-col">
          <span class="name">${item.name}</span>
          <span class="sub">
            ${this.t('group_summary', '{count}', String(Math.min(item.event_count, item.entities.length)), '{total}', String(item.entities.length))}
            · ${names}
          </span>
        </span>
        <ha-svg-icon class="chev" .path=${mdiChevronRight}></ha-svg-icon>
      </button>
    `;
  }

  private createGroupClick(ev: Event) {
    fireEvent(ev.target as HTMLElement, 'show-dialog', {
      dialogTag: 'allarme-create-sensor-group-dialog',
      dialogImport: () => import('./create-sensor-group-dialog'),
      dialogParams: {},
    });
  }

  private editGroupClick(ev: Event, group_id: string) {
    fireEvent(ev.target as HTMLElement, 'show-dialog', {
      dialogTag: 'allarme-create-sensor-group-dialog',
      dialogImport: () => import('./create-sensor-group-dialog'),
      dialogParams: { group_id: group_id },
    });
  }

  static get styles(): CSSResultGroup {
    return [
      allarmeDialogStyles,
      css`
        .muted {
          color: var(--secondary-text-color);
        }
        .items {
          display: flex;
          flex-direction: column;
        }
        .item {
          display: flex;
          align-items: center;
          gap: 14px;
          min-height: 56px;
          padding: 8px 4px;
          border: none;
          border-top: 1px solid var(--divider-color);
          background: none;
          color: var(--primary-text-color);
          font: inherit;
          text-align: left;
          cursor: pointer;
        }
        .item:hover .name {
          color: var(--primary-color);
        }
        .icon {
          width: 40px;
          height: 40px;
          border-radius: 12px;
          display: flex;
          align-items: center;
          justify-content: center;
          flex: none;
          background: var(--secondary-background-color);
          color: var(--secondary-text-color);
        }
        .text-col {
          display: flex;
          flex-direction: column;
          min-width: 0;
        }
        .name {
          font-size: 15px;
          font-weight: 600;
        }
        .sub {
          font-size: 13px;
          color: var(--secondary-text-color);
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .chev {
          color: var(--secondary-text-color);
          flex: none;
        }
        .empty {
          padding: 14px 0;
          border-top: 1px solid var(--divider-color);
          color: var(--secondary-text-color);
        }
      `,
    ];
  }
}
