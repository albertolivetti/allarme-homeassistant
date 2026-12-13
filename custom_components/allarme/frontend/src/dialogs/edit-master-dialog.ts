// Modificato per Allarme (derivato da Alarmo, Apache-2.0).
import { LitElement, html, CSSResultGroup } from 'lit';
import { property, customElement, state } from 'lit/decorators.js';
import { mdiClose } from '@mdi/js';
import { localize } from '../../localize/localize';
import { fetchConfig, saveConfig } from '../data/websockets';
import { HomeAssistant } from '../types';
import { handleError } from '../helpers';
import { allarmeDialogStyles } from './dialog-styles';

@customElement('allarme-edit-master-dialog')
export class EditMasterDialog extends LitElement {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @state() private _params?: any;
  @state() private name = '';

  public async showDialog(params: any): Promise<void> {
    this._params = params;
    const config = await fetchConfig(this.hass);
    this.name = config.master['name'] || '';
    await this.updateComplete;
  }

  public async closeDialog() {
    this._params = undefined;
  }

  private t(key: string) {
    return localize(`panels.dialogs.${key}`, this.hass.language);
  }

  render() {
    if (!this._params) return html``;
    return html`
      <ha-dialog open @closed=${this.closeDialog}>
        <ha-dialog-header slot="header">
          <ha-icon-button
            slot="navigationIcon"
            data-dialog="close"
            .label=${this.hass.localize('ui.common.close')}
            .path=${mdiClose}
          ></ha-icon-button>
          <div slot="title">${this.t('master_title')}</div>
        </ha-dialog-header>
        <div class="body">
          <p class="text">${this.t('master_description')}</p>
          <div class="field">
            <ha-input
              label=${this.hass.localize('ui.common.name')}
              .value=${this.name}
              autocomplete="off"
              @input=${(ev: Event) => (this.name = (ev.target as HTMLInputElement).value)}
            ></ha-input>
            <span class="hint">${this.t('name_entity_note')}</span>
          </div>
        </div>
        <ha-dialog-footer slot="footer">
          <div class="actions" slot="primaryAction">
            <span class="grow"></span>
            <button class="btn" @click=${this.closeDialog}>${this.hass.localize('ui.common.cancel')}</button>
            <button class="btn primary" ?disabled=${!this.name.trim().length} @click=${this.saveClick}>
              ${this.hass.localize('ui.common.save')}
            </button>
          </div>
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  private saveClick(ev: Event) {
    const name = this.name.trim();
    if (!name.length) return;
    saveConfig(this.hass, { master: { enabled: true, name: name } })
      .then(() => this.closeDialog())
      .catch(e => handleError(e, ev));
  }

  static get styles(): CSSResultGroup {
    return allarmeDialogStyles;
  }
}
