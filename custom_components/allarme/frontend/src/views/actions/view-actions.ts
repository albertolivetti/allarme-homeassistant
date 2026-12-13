// Modificato per Allarme (derivato da Alarmo, Apache-2.0).
// Vista "Notifiche e azioni": filtro per area e due elenchi, notifiche e azioni.
import { LitElement, html, nothing, PropertyValues, TemplateResult } from 'lit';
import { property, state, customElement } from 'lit/decorators.js';
import { UnsubscribeFunc } from 'home-assistant-js-websocket';

import { loadHaForm } from '../../load-ha-elements';
import { AllarmeAutomation, Dictionary, AllarmeArea, AllarmeConfig, HomeAssistant } from '../../types';
import { SubscribeMixin } from '../../subscribe-mixin';
import { fetchAutomations, saveAutomation, fetchAreas, fetchConfig } from '../../data/websockets';
import { handleError, isDefined, sortAlphabetically, navigate } from '../../helpers';
import { localize } from '../../../localize/localize';
import { EAutomationTypes } from '../../const';
import { getAreaOptions } from '../../data/actions';
import { exportPath, Path } from '../../common/navigation';
import { overviewStyles } from '../overview/overview-styles';
import { pageStyles } from '../page-styles';

import './notification-editor-card.ts';
import './automation-editor-card.ts';

const NO_AREA = 'no_area';
const ALL = 'all';

@customElement('allarme-view-actions')
export class AlarmViewActions extends SubscribeMixin(LitElement) {
  @property() hass?: HomeAssistant;
  @property() narrow!: boolean;
  @property() path!: Path;

  @state() private automations?: AllarmeAutomation[];
  @state() private areas: Dictionary<AllarmeArea> = {};
  @state() private config?: AllarmeConfig;
  @state() private selectedArea = ALL;

  public hassSubscribe(): Promise<UnsubscribeFunc>[] {
    this._fetchData();
    return [this.hass!.connection.subscribeMessage(() => this._fetchData(), { type: 'allarme_config_updated' })];
  }

  private async _fetchData(): Promise<void> {
    if (!this.hass) return;
    const [automations, areas, config] = await Promise.all([
      fetchAutomations(this.hass),
      fetchAreas(this.hass),
      fetchConfig(this.hass),
    ]);
    this.automations = Object.values(automations);
    this.areas = areas;
    this.config = config;
  }

  firstUpdated() {
    (async () => await loadHaForm())();
  }

  willUpdate(changedProps: PropertyValues) {
    if (changedProps.has('path') && this.path) {
      this.selectedArea = this.path.filter?.area ? String(this.path.filter.area) : ALL;
    }
  }

  private t(key: string, ...args: string[]) {
    return localize(`panels.actions_page.${key}`, this.hass!.language, ...args);
  }

  render() {
    if (!this.hass) return nothing;
    if (!this.automations || !this.config) {
      return html`<div class="muted">${localize('panels.overview.loading', this.hass.language)}</div>`;
    }

    if (this.path.subpage == 'new_notification') {
      return html`<div class="narrow-page">
        <allarme-notification-editor-card .hass=${this.hass} .narrow=${this.narrow}></allarme-notification-editor-card>
      </div>`;
    }
    if (this.path.params.edit_notification) {
      const config = this.automations.find(
        e => e.automation_id == this.path.params.edit_notification && e.type == EAutomationTypes.Notification
      );
      return html`<div class="narrow-page">
        <allarme-notification-editor-card .hass=${this.hass} .narrow=${this.narrow} .item=${config}></allarme-notification-editor-card>
      </div>`;
    }
    if (this.path.subpage == 'new_action') {
      return html`<div class="narrow-page">
        <allarme-automation-editor-card .hass=${this.hass} .narrow=${this.narrow}></allarme-automation-editor-card>
      </div>`;
    }
    if (this.path.params.edit_action) {
      const config = this.automations.find(
        e => e.automation_id == this.path.params.edit_action && e.type == EAutomationTypes.Action
      );
      return html`<div class="narrow-page">
        <allarme-automation-editor-card .hass=${this.hass} .narrow=${this.narrow} .item=${config}></allarme-automation-editor-card>
      </div>`;
    }

    const visible = this.automations
      .filter(e => this.selectedArea == ALL || this.areaKey(e) == this.selectedArea)
      .sort((a, b) => (a.name || "").localeCompare(b.name || "", this.hass!.language));
    const notifications = visible.filter(e => e.type == EAutomationTypes.Notification);
    const actions = visible.filter(e => e.type == EAutomationTypes.Action);

    return html`
      <div class="page">
        <div class="page-head">
          <div class="grow">
            <h1>${localize('menu.actions', this.hass.language)}</h1>
            <p class="muted">${this.t('description')}</p>
          </div>
          <div class="actions">
            <button class="btn outline" @click=${() => this.go(exportPath('actions', 'new_action'))}>${this.t('new_action')}</button>
            <button class="btn primary" @click=${() => this.go(exportPath('actions', 'new_notification'))}>
              ${this.t('new_notification')}
            </button>
          </div>
        </div>

        ${this.renderChips()}

        ${this.renderList(
      this.t('notifications'),
      localize('panels.actions.cards.notifications.description', this.hass.language),
      notifications,
      'mdi:message-text-outline',
      'edit_notification',
      localize('panels.actions.cards.notifications.table.no_items', this.hass.language)
    )}
        ${this.renderList(
      this.t('actions'),
      localize('panels.actions.cards.actions.description', this.hass.language),
      actions,
      'mdi:flash-outline',
      'edit_action',
      localize('panels.actions.cards.actions.table.no_items', this.hass.language)
    )}
      </div>
    `;
  }

  private renderChips() {
    const all = this.automations!;
    const areas = Object.values(this.areas).sort(sortAlphabetically);
    const count = (key: string) => all.filter(e => this.areaKey(e) == key).length;
    const chips: [string, string][] = [[ALL, this.t('all', 'count', String(all.length))]];
    if (count(NO_AREA)) chips.push([NO_AREA, `${this.noAreaName()} · ${count(NO_AREA)}`]);
    areas.forEach(a => chips.push([String(a.area_id), `${a.name} · ${count(String(a.area_id))}`]));
    return html`
      <div class="chips" role="group" aria-label=${this.t('filter_area')}>
        ${chips.map(([id, label]) => {
      const sel = this.selectedArea == id;
      return html`<button class="chip ${sel ? 'sel' : ''}" aria-pressed=${sel ? 'true' : 'false'} @click=${() => this.setFilter(id)}>
            ${label}
          </button>`;
    })}
      </div>
    `;
  }

  private renderList(
    title: string,
    description: string,
    items: AllarmeAutomation[],
    icon: string,
    param: string,
    empty: string
  ): TemplateResult {
    return html`
      <section class="card">
        <div class="card-head">
          <h2 class="grow">${title}</h2>
          <span class="small muted">${items.length}</span>
        </div>
        <p class="small muted">${description}</p>
        <div class="list">
          ${items.length ? items.map(item => this.renderRow(item, icon, param)) : html`<div class="empty muted">${empty}</div>`}
        </div>
      </section>
    `;
  }

  private renderRow(item: AllarmeAutomation, icon: string, param: string): TemplateResult {
    const url = exportPath('actions', { params: { [param]: String(item.automation_id) } });
    const orphan = this.areaKey(item) == NO_AREA && !this.config!.master.enabled;
    return html`
      <div class="row ${item.enabled ? '' : 'off'}">
        <div class="row-icon ${orphan ? 'warn' : ''}"><ha-icon icon=${orphan ? 'mdi:alert-outline' : icon}></ha-icon></div>
        <div class="grow">
          <a class="row-name" href=${url} @click=${(ev: Event) => { ev.preventDefault(); this.go(url); }}>${item.name}</a>
          <div class="small muted row-sub">${orphan ? this.t('no_area_warning') : this.summary(item)}</div>
        </div>
        <ha-switch
          .checked=${!!item.enabled}
          aria-label=${this.t('enabled_label', 'name', item.name || '')}
          @change=${(ev: Event) => this.toggleEnable(ev, item.automation_id!)}
        ></ha-switch>
      </div>
    `;
  }

  private summary(item: AllarmeAutomation): string {
    const key = this.areaKey(item);
    const area = key == NO_AREA ? this.noAreaName() : this.areas[key]?.name || key;
    const events = item.triggers
      .map(t => t.event)
      .filter(isDefined)
      .map(e => localize(`panels.actions.cards.new_notification.fields.event.choose.${e}.name`, this.hass!.language));
    return [area, ...events].join(' · ');
  }

  private areaKey(item: AllarmeAutomation): string {
    const options = getAreaOptions(this.areas, this.config!);
    const area = item.triggers[0]?.area;
    // 0 is "Tutte le aree" (master): grouped with automations without area, shown with the master name.
    return isDefined(area) && area !== 0 && options.includes(area) ? String(area) : NO_AREA;
  }

  private noAreaName() {
    return this.config!.master.enabled ? this.config!.master.name : this.t('no_area');
  }

  private setFilter(id: string) {
    this.go(id == ALL ? exportPath('actions') : exportPath('actions', { filter: { area: id } }));
  }

  private go(url: string) {
    navigate(this, url, true);
  }

  private toggleEnable(ev: Event, id: string) {
    const enabled = (ev.target as HTMLInputElement).checked;
    this.automations = this.automations!.map(e => (e.automation_id == id ? { ...e, enabled } : e));
    saveAutomation(this.hass!, { automation_id: id, enabled })
      .catch(e => {
        handleError(e, ev.target as HTMLElement);
        this._fetchData();
      })
      .then();
  }

  static styles = [overviewStyles, pageStyles];
}
