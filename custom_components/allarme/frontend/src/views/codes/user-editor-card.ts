// Modificato per Allarme (derivato da Alarmo, Apache-2.0).
// Nuovo utente / Modifica utente: nome, codice, permessi e aree.
import { LitElement, html, css, nothing, TemplateResult } from 'lit';
import { property, state, customElement } from 'lit/decorators.js';

import { AllarmeArea, AllarmeUser, Dictionary, HomeAssistant } from '../../types';
import { fetchUsers, saveUser, deleteUser, fetchAreas } from '../../data/websockets';
import { localize } from '../../../localize/localize';
import { omit, showErrorDialog, handleError, sortAlphabetically, navigate } from '../../helpers';
import { exportPath } from '../../common/navigation';
import { fireEvent } from '../../fire_event';
import { overviewStyles } from '../overview/overview-styles';
import { pageStyles } from '../page-styles';

import '../../dialogs/confirm-delete-dialog';

@customElement('allarme-user-editor-card')
export class UserEditorCard extends LitElement {
  @property() hass!: HomeAssistant;
  @property() narrow!: boolean;
  @property() item?: string;

  @state() private data: Partial<AllarmeUser> = { can_arm: true, can_disarm: true, is_override_code: false };
  @state() private repeatCode = '';
  @state() private users?: Dictionary<AllarmeUser>;
  @state() private areas: Dictionary<AllarmeArea> = {};

  async firstUpdated() {
    const [users, areas] = await Promise.all([fetchUsers(this.hass), fetchAreas(this.hass)]);
    this.areas = areas;
    if (this.item && users[this.item]) {
      this.data = omit(users[this.item], 'code', 'code_format', 'code_length');
    }
    const limit = (this.data.area_limit || []).filter(e => Object.keys(areas).includes(e));
    this.data = { ...this.data, area_limit: limit.length ? limit : Object.keys(areas) };
    this.users = users;
  }

  private t(key: string, ...args: string[]) {
    return localize(`panels.user_editor.${key}`, this.hass.language, ...args);
  }

  render() {
    if (!this.users) return html`<div class="muted">${localize('panels.overview.loading', this.hass.language)}</div>`;
    if (this.item && !this.users[this.item]) {
      return html`<div class="page">${this.renderBack()}<div class="card muted">${this.t('not_found')}</div></div>`;
    }
    const editing = !!this.item;
    const changingCode = !editing || !!this.data.old_code?.length;
    const areaOptions = this.getAreaOptions();

    return html`
      <div class="page">
        ${this.renderBack()}
        <div class="page-head">
          <div class="grow">
            <h1>${editing ? this.users[this.item!].name : this.t('new_title')}</h1>
            <p class="muted">${editing ? this.t('edit_description') : this.t('new_description')}</p>
          </div>
        </div>

        <section class="card">
          <h2>${this.t('identity_title')}</h2>
          <div class="list">
            ${this.option(
      'name',
      html`<ha-input
                label=${this.t('fields.name.heading')}
                .value=${this.data.name || ''}
                autocomplete="off"
                @input=${(ev: Event) => (this.data = { ...this.data, name: (ev.target as HTMLInputElement).value })}
              ></ha-input>`
    )}
            ${editing
        ? this.option(
          'old_code',
          html`<ha-input
                    label=${this.t('fields.old_code.heading')}
                    type="password"
                    autocomplete="off"
                    .value=${this.data.old_code || ''}
                    @input=${(ev: Event) =>
              (this.data = { ...this.data, old_code: String((ev.target as HTMLInputElement).value).trim() })}
                  ></ha-input>`
        )
        : nothing}
            ${changingCode
        ? html`
                  ${this.option(
          'code',
          html`<ha-input
                      label=${this.t('fields.code.heading')}
                      type="password"
                      autocomplete="new-password"
                      .value=${this.data.code || ''}
                      @input=${(ev: Event) =>
              (this.data = { ...this.data, code: String((ev.target as HTMLInputElement).value).trim() })}
                    ></ha-input>`,
          editing
        )}
                  ${this.option(
          'confirm_code',
          html`<ha-input
                      label=${this.t('fields.confirm_code.heading')}
                      type="password"
                      autocomplete="new-password"
                      .value=${this.repeatCode}
                      @input=${(ev: Event) => (this.repeatCode = String((ev.target as HTMLInputElement).value).trim())}
                    ></ha-input>`,
          editing
        )}
                `
        : nothing}
          </div>
        </section>

        <section class="card">
          <h2>${this.t('permissions_title')}</h2>
          <div class="list">
            ${this.toggle('can_arm')} ${this.toggle('can_disarm')} ${this.toggle('is_override_code')}
            ${areaOptions.length >= 2
        ? this.option(
          'area_limit',
          html`<div class="chips">
                    ${areaOptions.map(a => {
            const on = (this.data.area_limit || []).includes(a.value);
            const last = on && (this.data.area_limit || []).length <= 1;
            return html`<button
                        class="chip ${on ? 'sel' : ''}"
                        aria-pressed=${on ? 'true' : 'false'}
                        ?disabled=${last}
                        title=${last ? this.t('area_last') : ''}
                        @click=${() => this.toggleSelectArea(a.value, !on)}
                      >
                        ${a.name}
                      </button>`;
          })}
                  </div>`
        )
        : nothing}
          </div>
        </section>

        <div class="footer">
          <button class="btn primary" @click=${this.saveClick}>${this.hass.localize('ui.common.save')}</button>
          <button class="btn outline" @click=${this.cancelClick}>${this.hass.localize('ui.common.cancel')}</button>
          <span class="grow"></span>
          ${editing ? html`<button class="btn danger" @click=${this.deleteClick}>${this.t('delete')}</button>` : nothing}
        </div>
      </div>
    `;
  }

  private renderBack() {
    return html`
      <a class="back" href=${exportPath('codes')} @click=${(ev: Event) => { ev.preventDefault(); this.cancelClick(); }}>
        <ha-icon icon="mdi:arrow-left"></ha-icon>${localize('menu.codes', this.hass.language)}
      </a>
    `;
  }

  private option(key: string, control: TemplateResult, nested = false) {
    return html`
      <div class="opt ${nested ? 'nested' : ''}">
        <div class="grow">
          <div class="opt-title">${this.t(`fields.${key}.heading`)}</div>
          <div class="small muted">${this.t(`fields.${key}.description`)}</div>
        </div>
        <div class="control">${control}</div>
      </div>
    `;
  }

  private toggle(key: 'can_arm' | 'can_disarm' | 'is_override_code') {
    return html`
      <div class="opt">
        <div class="grow">
          <div class="opt-title">${this.t(`fields.${key}.heading`)}</div>
          <div class="small muted">${this.t(`fields.${key}.description`)}</div>
        </div>
        <ha-switch
          .checked=${!!this.data[key]}
          aria-label=${this.t(`fields.${key}.heading`)}
          @change=${(ev: Event) => (this.data = { ...this.data, [key]: (ev.target as HTMLInputElement).checked })}
        ></ha-switch>
      </div>
    `;
  }

  private getAreaOptions(): { value: string; name: string }[] {
    const areas = Object.keys(this.areas).map(e => ({ value: e, name: this.areas[e].name }));
    areas.sort(sortAlphabetically);
    return areas;
  }

  private toggleSelectArea(id: string, checked: boolean) {
    const limit = this.data.area_limit || [];
    if (limit.length <= 1 && !checked) return;
    const next = checked ? (limit.includes(id) ? limit : [...limit, id]) : limit.filter(e => e != id);
    this.data = { ...this.data, area_limit: next };
  }

  private deleteClick(ev: Event) {
    if (!this.item) return;
    const name = this.users?.[this.item]?.name || '';
    fireEvent(ev.target as HTMLElement, 'show-dialog', {
      dialogTag: 'allarme-confirm-delete-dialog',
      dialogImport: () => import('../../dialogs/confirm-delete-dialog'),
      dialogParams: {
        title: this.t('delete_confirm_title'),
        description: this.t('delete_confirm', 'name', name),
        cancel: () => {},
        confirm: () => {
          deleteUser(this.hass, this.item!)
            .catch(e => handleError(e, ev))
            .then(() => this.cancelClick());
        },
      },
    });
  }

  private saveClick(ev: Event) {
    let data = { ...this.data };

    if (!data.name?.trim().length) {
      showErrorDialog(ev, localize('panels.codes.cards.new_user.errors.no_name', this.hass.language));
      return;
    }
    if ((!data.code?.length || data.code.length < 4) && (!this.item || data.old_code?.length)) {
      showErrorDialog(ev, localize('panels.codes.cards.new_user.errors.no_code', this.hass.language));
      return;
    }
    if ((data.code || '').length && data.code !== this.repeatCode) {
      showErrorDialog(ev, localize('panels.codes.cards.new_user.errors.code_mismatch', this.hass.language));
      this.data = omit(this.data, 'code');
      this.repeatCode = '';
      return;
    }
    // Editing without a current code: keep the stored code (the upstream code discarded this omit).
    if (this.item && (data.old_code || '').length < 4) data = omit(data, 'old_code', 'code');

    const all = this.getAreaOptions();
    if (!all.length || all.every(e => (data.area_limit || []).includes(e.value))) data = { ...data, area_limit: [] };

    saveUser(this.hass, { ...data, name: data.name!.trim() })
      .catch(e => handleError(e, ev))
      .then(res => {
        if (!(res || {}).success) showErrorDialog(ev, (res || {}).error || 'unknown error');
        else this.cancelClick();
      });
  }

  private cancelClick() {
    navigate(this, exportPath('codes'), true);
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
      .control {
        flex: 0 1 300px;
        min-width: 0;
      }
      .control ha-input {
        display: block;
        width: 100%;
      }
      .chip:disabled {
        opacity: 1;
        cursor: default;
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
        .opt:has(.control) {
          flex-direction: column;
          align-items: stretch;
        }
        .control {
          flex: 1 1 auto;
        }
      }
    `,
  ];
}
