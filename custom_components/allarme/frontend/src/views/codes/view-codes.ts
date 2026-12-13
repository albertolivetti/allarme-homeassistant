// Modificato per Allarme (derivato da Alarmo, Apache-2.0).
// Vista "Utenti e codici": elenco utenti e formato del codice. Le richieste di codice stanno in Aree e modalità.
import { LitElement, html, css, nothing, TemplateResult } from 'lit';
import { property, state, customElement } from 'lit/decorators.js';
import { UnsubscribeFunc } from 'home-assistant-js-websocket';

import { handleError, sortAlphabetically, navigate } from '../../helpers';
import { AllarmeConfig, AllarmeArea, Dictionary, AllarmeUser, HomeAssistant } from '../../types';
import { localize } from '../../../localize/localize';
import { SubscribeMixin } from '../../subscribe-mixin';
import { fetchAreas, fetchConfig, fetchUsers, saveConfig, saveUser } from '../../data/websockets';
import { exportPath, Path } from '../../common/navigation';
import { overviewStyles } from '../overview/overview-styles';
import { pageStyles } from '../page-styles';

import './user-editor-card.ts';

@customElement('allarme-view-codes')
export class AlarmViewCodes extends SubscribeMixin(LitElement) {
  @property() hass?: HomeAssistant;
  @property() narrow!: boolean;
  @property() path!: Path;

  @state() private config?: AllarmeConfig;
  @state() private users: Dictionary<AllarmeUser> = {};
  @state() private areas: Dictionary<AllarmeArea> = {};

  public hassSubscribe(): Promise<UnsubscribeFunc>[] {
    this._fetchData();
    return [this.hass!.connection.subscribeMessage(() => this._fetchData(), { type: 'allarme_config_updated' })];
  }

  private async _fetchData(): Promise<void> {
    if (!this.hass) return;
    const [config, users, areas] = await Promise.all([fetchConfig(this.hass), fetchUsers(this.hass), fetchAreas(this.hass)]);
    this.config = config;
    this.users = users;
    this.areas = areas;
  }

  private t(key: string, ...args: string[]) {
    return localize(`panels.codes_page.${key}`, this.hass!.language, ...args);
  }

  render() {
    if (!this.hass) return nothing;

    if (this.path.subpage == 'new_user') {
      return html`
        <div class="narrow-page">
          <allarme-user-editor-card .hass=${this.hass} .narrow=${this.narrow}></allarme-user-editor-card>
        </div>
      `;
    }
    if (this.path.params.edit_user) {
      return html`
        <div class="narrow-page">
          <allarme-user-editor-card
            .hass=${this.hass}
            .narrow=${this.narrow}
            item=${this.path.params.edit_user}
          ></allarme-user-editor-card>
        </div>
      `;
    }
    if (!this.config) return html`<div class="muted">${localize('panels.overview.loading', this.hass.language)}</div>`;

    const users = Object.values(this.users).sort(sortAlphabetically);

    return html`
      <div class="page">
        <div class="page-head">
          <div class="grow">
            <h1>${localize('menu.codes', this.hass.language)}</h1>
            <p class="muted">${this.t('description')}</p>
          </div>
          <button class="btn primary" @click=${this.addUserClick}>${this.t('add_user')}</button>
        </div>

        <section class="card">
          <div class="card-head">
            <h2 class="grow">${this.t('users')}</h2>
            <span class="small muted">${this.t('users_count', 'count', String(users.length))}</span>
          </div>
          <div class="list">
            ${users.length
        ? users.map(user => this.renderUser(user))
        : html`<div class="empty muted">${localize('panels.codes.cards.user_management.no_items', this.hass.language)}</div>`}
          </div>
        </section>

        ${this.renderCodes()}
      </div>
    `;
  }

  private renderUser(user: AllarmeUser): TemplateResult {
    const url = exportPath('codes', { params: { edit_user: String(user.user_id) } });
    return html`
      <div class="row ${user.enabled ? '' : 'off'}">
        <div class="row-icon"><ha-icon icon=${user.is_override_code ? 'mdi:account-alert-outline' : 'mdi:account-outline'}></ha-icon></div>
        <div class="grow">
          <a class="row-name" href=${url} @click=${(ev: Event) => this.open(ev, url)}>${user.name}</a>
          <div class="small muted row-sub">${this.userSummary(user)}</div>
        </div>
        <ha-switch
          .checked=${user.enabled}
          aria-label=${this.t('enabled_label', 'name', user.name)}
          @change=${(ev: Event) => this.toggleEnabled(ev, user.user_id!)}
        ></ha-switch>
      </div>
    `;
  }

  private userSummary(user: AllarmeUser): string {
    const parts: string[] = [];
    if (user.can_arm && user.can_disarm) parts.push(this.t('perm.arm_disarm'));
    else if (user.can_arm) parts.push(this.t('perm.arm_only'));
    else if (user.can_disarm) parts.push(this.t('perm.disarm_only'));
    else parts.push(this.t('perm.none'));
    if (user.is_override_code) parts.push(this.t('perm.override'));
    const limit = (user.area_limit || []).filter(id => id in this.areas);
    if (limit.length && limit.length < Object.keys(this.areas).length) {
      parts.push(this.t('perm.areas', 'areas', limit.map(id => this.areas[id].name).join(', ')));
    } else parts.push(this.t('perm.all_areas'));
    return parts.join(' · ');
  }

  private renderCodes(): TemplateResult {
    const c = this.config!;
    const yes = this.t('yes');
    const no = this.t('no');
    const inUse = c.code_arm_required || c.code_disarm_required || c.code_mode_change_required;
    return html`
      <section class="card">
        <h2>${this.t('codes')}</h2>
        <div class="list">
          <div class="row">
            <div class="grow">
              <div class="option-title">${this.t('required.title')}</div>
              <div class="small muted">
                ${this.t('required.arm')}: <strong>${c.code_arm_required ? yes : no}</strong> ·
                ${this.t('required.disarm')}: <strong>${c.code_disarm_required ? yes : no}</strong> ·
                ${this.t('required.mode_change')}: <strong>${c.code_mode_change_required ? yes : no}</strong>
              </div>
            </div>
            <a class="btn outline as-link" href=${exportPath('general')} @click=${(ev: Event) => this.open(ev, exportPath('general'))}>
              ${this.t('required.change')}
            </a>
          </div>
          <div class="row">
            <div class="grow">
              <div class="option-title">${localize('panels.codes.cards.codes.fields.code_format.heading', this.hass!.language)}</div>
              <div class="small muted">
                ${inUse ? localize('panels.codes.cards.codes.fields.code_format.description', this.hass!.language) : this.t('format_unused')}
              </div>
            </div>
            <div class="segmented" role="group" aria-label=${localize('panels.codes.cards.codes.fields.code_format.heading', this.hass!.language)}>
              ${(['number', 'text'] as const).map(
          f => html`
                  <button
                    class=${c.code_format == f ? 'sel' : ''}
                    aria-pressed=${c.code_format == f ? 'true' : 'false'}
                    ?disabled=${!inUse}
                    @click=${() => this.saveConfig({ code_format: f })}
                  >
                    ${localize(`panels.codes.cards.codes.fields.code_format.code_format_${f}`, this.hass!.language)}
                  </button>
                `
        )}
            </div>
          </div>
        </div>
      </section>
    `;
  }

  private open(ev: Event, url: string) {
    ev.preventDefault();
    navigate(this, url, true);
  }

  private addUserClick() {
    navigate(this, exportPath('codes', 'new_user'), true);
  }

  private saveConfig(changes: Partial<AllarmeConfig>) {
    if (!this.hass || !this.config) return;
    this.config = { ...this.config, ...changes };
    saveConfig(this.hass, changes)
      .catch(e => {
        handleError(e, this.shadowRoot!.querySelector('.card') as HTMLElement);
        this._fetchData();
      })
      .then();
  }

  private toggleEnabled(ev: Event, id: string) {
    const enabled = (ev.target as HTMLInputElement).checked;
    saveUser(this.hass!, { user_id: id, enabled: enabled })
      .catch(e => {
        handleError(e, ev.target as HTMLElement);
        this._fetchData();
      })
      .then();
  }

  static styles = [
    overviewStyles,
    pageStyles,
    css`
      .option-title {
        font-size: 15px;
        font-weight: 600;
      }
      .as-link {
        display: inline-flex;
        align-items: center;
        text-decoration: none;
        box-sizing: border-box;
      }
    `,
  ];
}
