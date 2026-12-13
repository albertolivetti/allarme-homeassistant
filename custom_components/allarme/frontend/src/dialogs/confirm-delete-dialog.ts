// Modificato per Allarme (derivato da Alarmo, Apache-2.0).
import { LitElement, html, CSSResultGroup } from 'lit';
import { property, customElement, state } from 'lit/decorators.js';
import { mdiClose } from '@mdi/js';
import { HomeAssistant } from '../types';
import { allarmeDialogStyles } from './dialog-styles';

// Confirmation before a destructive action. Params: title, description, confirm(), cancel(), confirmText (optional).
@customElement('allarme-confirm-delete-dialog')
export class ConfirmDeleteDialog extends LitElement {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @state() private _params?: any;

  public async showDialog(params: any): Promise<void> {
    this._params = params;
    await this.updateComplete;
  }

  public async closeDialog() {
    // Closed without choosing (Esc, X, click outside) counts as cancel.
    if (this._params) this._params.cancel();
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
          <div slot="title">${this._params.title}</div>
        </ha-dialog-header>
        <div class="body">
          <p class="text">${this._params.description}</p>
        </div>
        <ha-dialog-footer slot="footer">
          <div class="actions" slot="primaryAction">
            <span class="grow"></span>
            <button class="btn" @click=${this.cancelClick}>${this.hass.localize('ui.common.cancel')}</button>
            <button class="btn danger solid" @click=${this.confirmClick}>
              ${this._params.confirmText || this.hass.localize('ui.common.delete')}
            </button>
          </div>
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  private confirmClick() {
    const params = this._params;
    this._params = undefined;
    params?.confirm();
  }

  private cancelClick() {
    this.closeDialog();
  }

  static get styles(): CSSResultGroup {
    return allarmeDialogStyles;
  }
}
