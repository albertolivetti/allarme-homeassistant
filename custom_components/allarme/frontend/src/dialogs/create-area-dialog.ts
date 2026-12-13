// Modificato per Allarme (derivato da Alarmo, Apache-2.0).
// Nuova area / Rinomina o elimina area.
import { LitElement, html, nothing, CSSResultGroup } from 'lit';
import { property, customElement, state } from 'lit/decorators.js';
import { mdiClose } from '@mdi/js';
import { saveArea, deleteArea, fetchAreas, fetchSensors, fetchAutomations } from '../data/websockets';
import { AllarmeArea, Dictionary, AllarmeSensor, AllarmeAutomation, HomeAssistant } from '../types';
import { localize } from '../../localize/localize';
import { UnsubscribeFunc } from 'home-assistant-js-websocket';
import { SubscribeMixin } from '../subscribe-mixin';
import { handleError, sortAlphabetically } from '../helpers';
import { fireEvent } from '../fire_event';
import { allarmeDialogStyles } from './dialog-styles';

import './confirm-delete-dialog';

@customElement('allarme-create-area-dialog')
export class CreateAreaDialog extends SubscribeMixin(LitElement) {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @state() private _params?: any;
  @state() areas: Dictionary<AllarmeArea> = {};
  @state() sensors: Dictionary<AllarmeSensor> = {};
  @state() automations: Dictionary<AllarmeAutomation> = {};

  @state() name = '';
  @state() area_id?: string;
  @state() selectedArea = '';

  public hassSubscribe(): Promise<UnsubscribeFunc>[] {
    this._fetchData();
    return [this.hass!.connection.subscribeMessage(() => this._fetchData(), { type: 'allarme_config_updated' })];
  }

  private async _fetchData(): Promise<void> {
    if (!this.hass) return;
    this.areas = await fetchAreas(this.hass);
    this.sensors = await fetchSensors(this.hass);
    this.automations = await fetchAutomations(this.hass);
  }

  public async showDialog(params: any): Promise<void> {
    await this._fetchData();
    this._params = params;
    this.selectedArea = '';
    if (params.area_id) {
      this.area_id = params.area_id;
      this.name = this.areas![this.area_id!].name;
    }
    await this.updateComplete;
  }

  public async closeDialog() {
    this._params = undefined;
    this.area_id = undefined;
    this.name = '';
    this.selectedArea = '';
  }

  private t(key: string, ...args: string[]) {
    return localize(`panels.dialogs.${key}`, this.hass.language, ...args);
  }

  render() {
    if (!this._params) return html``;
    const editing = !!this.area_id;
    const onlyArea = Object.keys(this.areas).length <= 1;
    const areas = Object.values(this.areas).sort(sortAlphabetically);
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
            ${editing ? this.t('area_edit_title', '{area}', this.areas[this.area_id!].name) : this.t('area_new_title')}
          </div>
        </ha-dialog-header>
        <div class="body">
          <div class="field">
            <ha-input
              label=${this.hass.localize('ui.common.name')}
              .value=${this.name}
              autocomplete="off"
              @input=${(ev: Event) => (this.name = (ev.target as HTMLInputElement).value)}
            ></ha-input>
            <span class="hint">${editing ? this.t('name_entity_note') : this.t('area_new_hint')}</span>
          </div>
          ${!editing && areas.length
        ? html`
                <div class="field">
                  <label class="label" for="copy">${this.t('copy_from')}</label>
                  <select
                    id="copy"
                    class="select"
                    .value=${this.selectedArea}
                    @change=${(ev: Event) => (this.selectedArea = (ev.target as HTMLSelectElement).value)}
                  >
                    <option value="" ?selected=${!this.selectedArea}>${this.t('copy_none')}</option>
                    ${areas.map(
          a => html`<option value=${a.area_id} ?selected=${this.selectedArea == a.area_id}>${a.name}</option>`
        )}
                  </select>
                  <span class="hint">${this.t('copy_from_hint')}</span>
                </div>
              `
        : nothing}
          ${editing && onlyArea ? html`<span class="hint">${this.t('area_last')}</span>` : nothing}
        </div>
        <ha-dialog-footer slot="footer">
          <div class="actions" slot="primaryAction">
            ${editing
        ? html`<button class="btn danger" ?disabled=${onlyArea} @click=${this.deleteClick}>
                  ${this.t('area_delete')}
                </button>`
        : nothing}
            <span class="grow"></span>
            <button class="btn" @click=${this.closeDialog}>${this.hass.localize('ui.common.cancel')}</button>
            <button class="btn primary" ?disabled=${!this.name.trim().length} @click=${this.saveClick}>
              ${editing ? this.hass.localize('ui.common.save') : this.t('area_create')}
            </button>
          </div>
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  private saveClick(ev: Event) {
    const name = this.name.trim();
    if (!name.length) return;

    let data: Partial<AllarmeArea> = {
      name: name,
    };
    if (this.area_id) data = { ...data, area_id: this.area_id };
    else if (this.selectedArea) data = { ...data, modes: { ...this.areas[this.selectedArea].modes } };

    saveArea(this.hass, data)
      .catch(e => handleError(e, ev))
      .then(() => {
        this.closeDialog();
      });
  }

  private async deleteClick(ev: Event) {
    if (!this.area_id) return;
    const sensors = Object.values(this.sensors).filter(e => e.area == this.area_id).length;
    const automations = Object.values(this.automations).filter(e => e.triggers?.map(e => e.area).includes(this.area_id))
      .length;
    const name = this.areas[this.area_id]?.name || '';
    const result = await new Promise<boolean>(resolve => {
      fireEvent(ev.target as HTMLElement, 'show-dialog', {
        dialogTag: 'allarme-confirm-delete-dialog',
        dialogImport: () => import('./confirm-delete-dialog'),
        dialogParams: {
          title: this.t('area_delete_title', '{area}', name),
          description:
            sensors || automations
              ? this.t('area_delete_contents', '{sensors}', String(sensors), '{automations}', String(automations))
              : this.t('area_delete_empty'),
          cancel: () => resolve(false),
          confirm: () => resolve(true),
        },
      });
    });

    if (result) {
      deleteArea(this.hass, this.area_id)
        .catch(e => handleError(e, ev))
        .then(() => {
          this.closeDialog();
        });
    }
  }

  static get styles(): CSSResultGroup {
    return allarmeDialogStyles;
  }
}
