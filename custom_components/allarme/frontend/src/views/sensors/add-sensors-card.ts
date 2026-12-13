// Modificato per Allarme (derivato da Alarmo, Apache-2.0).
// Pagina "Aggiungi sensori": scegli l'area, cerca e spunta le entità, aggiungile in un colpo.
import { UnsubscribeFunc } from 'home-assistant-js-websocket';
import { html, css, LitElement, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';

import { localize } from '../../../localize/localize';
import { defaultSensorConfig, getConfigurableSensors, sensorClassToType } from '../../data/sensors';
import { fetchAreas, fetchSensors, saveSensor } from '../../data/websockets';
import { handleError, navigate, sortAlphabetically } from '../../helpers';
import { SubscribeMixin } from '../../subscribe-mixin';
import { AllarmeArea, AllarmeSensor, Dictionary, EArmModes, HomeAssistant } from '../../types';
import { exportPath } from '../../common/navigation';
import { overviewStyles } from '../overview/overview-styles';
import { pageStyles } from '../page-styles';

@customElement('allarme-add-sensors-card')
export class AddSensorsCard extends SubscribeMixin(LitElement) {
  @property() hass!: HomeAssistant;
  @property() narrow!: boolean;
  @property() area?: string;

  @state() private areas: Dictionary<AllarmeArea> = {};
  @state() private sensors?: Dictionary<AllarmeSensor>;
  @state() private selection: string[] = [];
  @state() private selectedArea?: string;
  @state() private search = '';
  @state() private onlySupported = true;
  @state() private saving = false;

  public hassSubscribe(): Promise<UnsubscribeFunc>[] {
    this._fetchData();
    return [this.hass!.connection.subscribeMessage(() => this._fetchData(), { type: 'allarme_config_updated' })];
  }

  private async _fetchData(): Promise<void> {
    if (!this.hass) return;
    const [areas, sensors] = await Promise.all([fetchAreas(this.hass), fetchSensors(this.hass)]);
    this.areas = areas;
    this.sensors = sensors;
    if (!this.selectedArea || !areas[this.selectedArea]) {
      this.selectedArea = this.area && areas[this.area] ? this.area : Object.keys(areas)[0];
    }
  }

  private t(key: string, ...args: string[]) {
    return localize(`panels.add_sensors.${key}`, this.hass.language, ...args);
  }

  render() {
    if (!this.sensors) return html`<div class="muted">${localize('panels.overview.loading', this.hass.language)}</div>`;

    const q = this.search.trim().toLowerCase();
    const items = getConfigurableSensors(this.hass, Object.keys(this.sensors), true)
      .map(item => ({ ...item, type: sensorClassToType(this.hass.states[item.id]) }))
      .filter(item => !this.onlySupported || item.type !== undefined)
      .filter(item => !q || item.name.toLowerCase().includes(q) || item.id.toLowerCase().includes(q));
    const areas = Object.values(this.areas).sort(sortAlphabetically);
    const back = this.selectedArea ? exportPath('sensors', { filter: { area: this.selectedArea } }) : exportPath('sensors');

    return html`
      <div class="page">
        <a class="back" href=${back} @click=${(ev: Event) => { ev.preventDefault(); navigate(this, back, true); }}>
          <ha-icon icon="mdi:arrow-left"></ha-icon>${localize('menu.sensors', this.hass.language)}
        </a>
        <div class="page-head">
          <div class="grow">
            <h1>${this.t('title')}</h1>
            <p class="muted">${this.t('description')}</p>
          </div>
        </div>

        ${areas.length > 1
        ? html`
              <div class="chips" role="group" aria-label=${this.t('area')}>
                <span class="label">${this.t('area')}</span>
                ${areas.map(a => {
          const sel = this.selectedArea == a.area_id;
          return html`<button class="chip ${sel ? 'sel' : ''}" aria-pressed=${sel ? 'true' : 'false'} @click=${() => (this.selectedArea = a.area_id)}>
                    ${a.name}
                  </button>`;
        })}
              </div>
            `
        : nothing}

        <section class="card">
          <div class="tools">
            <input
              class="search"
              type="search"
              .value=${this.search}
              placeholder=${this.t('search')}
              aria-label=${this.t('search')}
              @input=${(ev: Event) => (this.search = (ev.target as HTMLInputElement).value)}
            />
            <label class="check">
              <ha-switch .checked=${this.onlySupported} @change=${(ev: Event) => (this.onlySupported = (ev.target as HTMLInputElement).checked)}></ha-switch>
              <span class="small">${this.t('only_supported')}</span>
            </label>
          </div>
          <div class="list">
            ${items.length
        ? items.map(item => {
          const checked = this.selection.includes(item.id);
          return html`
                    <div class="row pick ${checked ? 'checked' : ''}" @click=${() => this.toggle(item.id, !checked)}>
                      <ha-checkbox
                        .checked=${checked}
                        aria-label=${item.name}
                        @click=${(ev: Event) => ev.stopPropagation()}
                        @change=${(ev: Event) => this.toggle(item.id, (ev.target as HTMLInputElement).checked)}
                      ></ha-checkbox>
                      <state-badge .hass=${this.hass} .stateObj=${this.hass.states[item.id]}></state-badge>
                      <div class="grow">
                        <div class="name">${item.name}</div>
                        <div class="small muted">
                          ${item.type
              ? localize(`panels.sensors.cards.editor.fields.device_type.choose.${item.type}.name`, this.hass.language)
              : this.t('unknown_type')}
                          · ${item.id}
                        </div>
                      </div>
                    </div>
                  `;
        })
        : html`<div class="empty muted">${localize('panels.sensors.cards.add_sensors.no_items', this.hass.language)}</div>`}
          </div>
        </section>

        <div class="footer">
          <button class="btn primary" ?disabled=${!this.selection.length || this.saving || !this.selectedArea} @click=${this.addSelected}>
            ${this.t('add', 'count', String(this.selection.length))}
          </button>
          ${this.selection.length
        ? html`<button class="btn outline" @click=${() => (this.selection = [])}>${this.t('clear')}</button>`
        : nothing}
          <span class="small muted">${this.t('hint')}</span>
        </div>
      </div>
    `;
  }

  private toggle(id: string, checked: boolean) {
    const rest = this.selection.filter(e => e != id);
    this.selection = checked ? [...rest, id] : rest;
  }

  private async addSelected(ev: Event) {
    if (!this.hass || !this.selectedArea) return;
    const area = this.areas[this.selectedArea];
    const modes = (Object.keys(area.modes) as EArmModes[]).filter(m => area.modes[m].enabled);
    const data = this.selection
      .map(id => defaultSensorConfig(this.hass.states[id], modes))
      .filter(e => e)
      .map(e => ({ ...(e as AllarmeSensor), area: this.selectedArea }));

    this.saving = true;
    try {
      await Promise.all(data.map(el => saveSensor(this.hass, el)));
      this.selection = [];
      navigate(this, exportPath('sensors', { filter: { area: this.selectedArea } }), true);
    } catch (e) {
      handleError(e, ev);
    } finally {
      this.saving = false;
    }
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
      .chips {
        align-items: center;
      }
      .label {
        font-weight: 600;
        margin-right: 4px;
      }
      .tools {
        display: flex;
        gap: 16px;
        align-items: center;
        flex-wrap: wrap;
        margin-bottom: 8px;
      }
      .search {
        flex: 1 1 240px;
        min-height: 44px;
        padding: 0 14px;
        border-radius: 10px;
        border: 1px solid var(--divider-color);
        background: var(--secondary-background-color);
        color: var(--primary-text-color);
        font: inherit;
        box-sizing: border-box;
      }
      .search:focus-visible {
        outline: 2px solid var(--primary-color);
        outline-offset: 1px;
      }
      .check {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        min-height: 44px;
        cursor: pointer;
      }
      .row.pick {
        cursor: pointer;
        gap: 8px;
      }
      .row.pick.checked .name {
        color: var(--primary-color);
      }
      .name {
        font-weight: 600;
      }
      .footer {
        display: flex;
        gap: 10px;
        flex-wrap: wrap;
        align-items: center;
        position: sticky;
        bottom: 0;
        padding: 12px 0;
        background: var(--primary-background-color);
      }
    `,
  ];
}
