import { LitElement, html, css } from 'lit';
import { property, customElement, state } from 'lit/decorators.js';
import { fetchAlarmEntities, fetchAreas } from '../../data/websockets';
import { localize } from '../../../localize/localize';
import { AllarmeArea, Dictionary, HomeAssistant } from '../../types';
import '../overview/activity-list';

@customElement('allarme-view-log')
export class AllarmeViewLog extends LitElement {
  @property({ attribute: false }) public hass!: HomeAssistant;
  @property({ type: Boolean }) public narrow!: boolean;

  @state() private _entities: { entity_id: string; area_id: string | number }[] = [];
  @state() private _areas: Dictionary<AllarmeArea> = {};

  async firstUpdated() {
    [this._entities, this._areas] = await Promise.all([fetchAlarmEntities(this.hass), fetchAreas(this.hass)]);
  }

  render() {
    return html`
      <section class="card">
        <h2>${localize('panels.log.title', this.hass.language)}</h2>
        <p class="muted">${localize('panels.log.description', this.hass.language)}</p>
        <allarme-activity-list
          .hass=${this.hass}
          .entities=${this._entities}
          .areas=${this._areas}
          .limit=${200}
          .hours=${168}
        ></allarme-activity-list>
      </section>
    `;
  }

  static styles = css`
    .card {
      background: var(--card-background-color);
      border: 1px solid var(--divider-color);
      border-radius: var(--ha-card-border-radius, 16px);
      padding: 22px;
      color: var(--primary-text-color);
    }
    h2 { margin: 0 0 4px; font-size: 17px; font-weight: 600; }
    .muted { color: var(--secondary-text-color); margin: 0 0 12px; font-size: 14px; }
  `;
}
