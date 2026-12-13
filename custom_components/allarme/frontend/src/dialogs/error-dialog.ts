// Modificato per Allarme (derivato da Alarmo, Apache-2.0).
import { LitElement, html, CSSResultGroup } from 'lit';
import { property, customElement, state } from 'lit/decorators.js';
import { mdiClose } from '@mdi/js';
import { HomeAssistant } from '../types';
import { allarmeDialogStyles } from './dialog-styles';

@customElement('allarme-error-dialog')
export class ErrorDialog extends LitElement {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @state() private _params?: any;

  public async showDialog(params: any): Promise<void> {
    this._params = params;
    await this.updateComplete;
  }

  public async closeDialog() {
    this._params = undefined;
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
          <div slot="title">${this.hass.localize('state_badge.default.error')}</div>
        </ha-dialog-header>
        <div class="body">
          <ha-alert alert-type="error">${this._params.error || ''}</ha-alert>
        </div>
        <ha-dialog-footer slot="footer">
          <div class="actions" slot="primaryAction">
            <span class="grow"></span>
            <button class="btn primary" @click=${this.closeDialog}>${this.hass.localize('ui.common.ok')}</button>
          </div>
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  static get styles(): CSSResultGroup {
    return allarmeDialogStyles;
  }
}
