import { LitElement, html, css, CSSResultGroup, nothing } from 'lit';
import { property, customElement, state } from 'lit/decorators.js';
import { mdiClose } from '@mdi/js';
import { HomeAssistant } from '../types';
import { localize } from '../../localize/localize';
import { allarmeDialogStyles } from './dialog-styles';
import { AlarmoImportPreview, applyAlarmoImport, fetchAlarmoImportPreview } from '../data/websockets';

const KNOWN_ERRORS = ['not_found', 'unreadable', 'unsupported_version', 'no_areas'];

@customElement('allarme-import-alarmo-dialog')
export class ImportAlarmoDialog extends LitElement {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @state() private _open = false;
  @state() private _preview?: AlarmoImportPreview;
  @state() private _names: Record<string, string> = {};
  @state() private _masterName = '';
  @state() private _error?: string;
  @state() private _busy = false;
  @state() private _done?: number;

  public async showDialog(_params: any): Promise<void> {
    this._open = true;
    this._preview = undefined;
    this._error = undefined;
    this._done = undefined;
    this._busy = false;
    try {
      const preview = await fetchAlarmoImportPreview(this.hass);
      this._preview = preview;
      // Names already used by Alarmo get a "Prova" prefix, so the entities stay distinct.
      const names: Record<string, string> = {};
      preview.areas.forEach(area => {
        names[area.area_id] = area.name_taken ? `Prova ${area.name}` : area.name;
      });
      this._names = names;
      this._masterName = preview.master.name_taken ? `Prova ${preview.master.name}` : preview.master.name;
    } catch (err: any) {
      this._error = this._errorText(err);
    }
    await this.updateComplete;
  }

  public async closeDialog() {
    if (this._busy) return;
    this._open = false;
  }

  private _t(key: string, ...args: any[]) {
    return localize(`panels.general.dialogs.import_alarmo.${key}`, this.hass.language, ...args);
  }

  private _errorText(err: any): string {
    const code = err?.code;
    if (KNOWN_ERRORS.includes(code)) return this._t(`errors.${code}`);
    return err?.message || String(err);
  }

  render() {
    if (!this._open) return nothing;
    return html`
      <ha-dialog open @closed=${this.closeDialog}>
        <ha-dialog-header slot="header">
          <ha-icon-button
            slot="navigationIcon"
            data-dialog="close"
            .label=${this.hass.localize('ui.common.close')}
            .path=${mdiClose}
          ></ha-icon-button>
          <div slot="title">${this._t('title')}</div>
        </ha-dialog-header>
        <div class="body wrapper">${this._renderBody()}</div>
        <ha-dialog-footer slot="footer">
          <div class="actions" slot="primaryAction">
            <span class="grow"></span>
            <button class="btn" @click=${this.closeDialog} ?disabled=${this._busy}>
              ${this._done === undefined ? this.hass.localize('ui.common.cancel') : this.hass.localize('ui.common.close')}
            </button>
            ${this._preview && this._done === undefined
              ? html`
                  <button class="btn primary" @click=${this._import} ?disabled=${this._busy || !this._valid()}>
                    ${this._busy ? this._t('importing') : this._t('import')}
                  </button>
                `
              : nothing}
          </div>
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  private _renderBody() {
    if (this._error) return html`<ha-alert alert-type="error">${this._error}</ha-alert>`;
    if (this._done !== undefined) {
      return html`<ha-alert alert-type="success">${this._t('done', '{areas}', this._done)}</ha-alert>`;
    }
    if (!this._preview) return html`<p class="muted">${this._t('loading')}</p>`;
    const p = this._preview;
    return html`
      <ha-alert alert-type="warning">
        ${this._t('replace_warning', '{areas}', p.current.areas.join(', ') || '-')}
      </ha-alert>

      <h3>${this._t('areas')}</h3>
      <p class="muted">${this._t('area_hint')}</p>
      ${p.areas.map(
        area => html`
          <div class="area">
            <ha-input
              .label=${area.name}
              .value=${this._names[area.area_id] ?? ''}
              @input=${(ev: Event) =>
                (this._names = { ...this._names, [area.area_id]: (ev.target as HTMLInputElement).value })}
            ></ha-input>
            <div class="muted">
              ${this._t('modes')}:
              ${area.modes.map(m => localize(`common.modes_short.${m}`, this.hass.language)).join(', ') || '-'}
              · ${this._t('sensors', '{count}', area.sensors)}
            </div>
            ${this._taken(area.name, this._names[area.area_id])
              ? html`<div class="warning">${this._t('name_taken')}</div>`
              : nothing}
          </div>
        `
      )}
      ${p.master.enabled
        ? html`
            <div class="area">
              <ha-input
                .label=${this._t('master')}
                .value=${this._masterName}
                @input=${(ev: Event) => (this._masterName = (ev.target as HTMLInputElement).value)}
              ></ha-input>
              ${this._taken(p.master.name, this._masterName, p.master.name_taken)
                ? html`<div class="warning">${this._t('name_taken')}</div>`
                : nothing}
            </div>
          `
        : nothing}

      <h3>${this._t('summary')}</h3>
      <ul>
        <li>${this._t('sensors_total', '{count}', p.sensors)}</li>
        <li>${this._t('groups_total', '{count}', p.sensor_groups)}</li>
        <li>
          ${this._t('users_total', '{count}', p.users.length)}${p.users.length ? `: ${p.users.join(', ')}` : ''}
          <div class="muted">${this._t('codes_note')}</div>
        </li>
        <li>
          ${this._t('automations_total', '{count}', p.automations.length)}
          <div class="muted">${this._t('automations_note')}</div>
        </li>
        <li>${this._t('mqtt_note')}</li>
      </ul>
    `;
  }

  /** True when the chosen name is still the Alarmo name that is already taken. */
  private _taken(original: string, chosen: string | undefined, taken?: boolean) {
    const area = this._preview?.areas.find(a => a.name === original);
    const isTaken = taken ?? area?.name_taken ?? false;
    return isTaken && (chosen ?? '').trim().toLowerCase() === original.trim().toLowerCase();
  }

  private _valid() {
    if (!this._preview) return false;
    return this._preview.areas.every(area => (this._names[area.area_id] ?? '').trim().length > 0);
  }

  private async _import() {
    if (!this._preview || this._busy) return;
    this._busy = true;
    try {
      const res = await applyAlarmoImport(
        this.hass,
        this._names,
        this._preview.master.enabled ? this._masterName : undefined
      );
      this._done = res.areas;
      this._busy = false;
      // The integration was reloaded: reload the page to start from fresh data.
      setTimeout(() => window.location.reload(), 2500);
    } catch (err: any) {
      this._busy = false;
      this._error = this._errorText(err);
    }
  }

  static get styles(): CSSResultGroup {
    return [allarmeDialogStyles, css`
      .wrapper {
        gap: 0;
      }
      h3 {
        margin: 20px 0 4px;
        font-size: 15px;
        font-weight: 600;
      }
      .area {
        margin: 12px 0 16px;
      }
      .muted {
        color: var(--secondary-text-color);
        font-size: 0.9em;
        margin-top: 4px;
      }
      .warning {
        color: var(--warning-color, #b45309);
        font-size: 0.9em;
        margin-top: 4px;
      }
      ul {
        padding-left: 20px;
        margin: 4px 0;
      }
      li {
        margin-bottom: 8px;
      }
    `];
  }
}
