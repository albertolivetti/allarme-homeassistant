import { LitElement, html, css, nothing, PropertyValues } from 'lit';
import { property, customElement, state } from 'lit/decorators.js';
import { localize } from '../../../localize/localize';
import { AllarmeArea, Dictionary, HomeAssistant } from '../../types';

interface LogbookEntry {
  when: number;
  entity_id: string;
  state?: string;
  context_user_id?: string;
  context_event_type?: string;
  context_domain?: string;
  context_service?: string;
  context_entity_id?: string;
  context_name?: string;
}

/** Recent state changes of Allarme's areas, from the logbook of Home Assistant. */
@customElement('allarme-activity-list')
export class AllarmeActivityList extends LitElement {
  @property({ attribute: false }) public hass!: HomeAssistant;
  @property({ attribute: false }) public entities: { entity_id: string; area_id: string | number }[] = [];
  @property({ attribute: false }) public areas: Dictionary<AllarmeArea> = {};
  @property({ type: Number }) public limit = 8;
  @property({ type: Number }) public hours = 24;

  @state() private _entries?: LogbookEntry[];
  private _timer?: number;
  private _key = '';

  connectedCallback() {
    super.connectedCallback();
    this._timer = window.setInterval(() => this._load(), 60000);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this._timer) window.clearInterval(this._timer);
  }

  protected updated(changed: PropertyValues) {
    const ids = this.entities.map(e => e.entity_id);
    const key = ids.join(',') + '|' + ids.map(id => this.hass?.states[id]?.state).join(',');
    if (changed.has('entities') || changed.has('hours') || key !== this._key) {
      this._key = key;
      this._load();
    }
  }

  private async _load() {
    const ids = this.entities.map(e => e.entity_id);
    if (!this.hass || !ids.length) {
      this._entries = [];
      return;
    }
    const start = new Date(Date.now() - this.hours * 3600 * 1000).toISOString();
    try {
      const res = await this.hass.callWS<LogbookEntry[]>({
        type: 'logbook/get_events',
        start_time: start,
        end_time: new Date().toISOString(),
        entity_ids: ids,
      });
      this._entries = res
        .filter(e => e.state && !['unavailable', 'unknown'].includes(e.state))
        .sort((a, b) => b.when - a.when)
        .slice(0, this.limit);
    } catch (_err) {
      this._entries = [];
    }
  }

  private _t(key: string, ...args: any[]) {
    return localize(`panels.overview.${key}`, this.hass.language, ...args);
  }

  private _areaName(entityId: string) {
    const ent = this.entities.find(e => e.entity_id === entityId);
    if (!ent) return '';
    if (ent.area_id === 0) return this._t('all.short');
    return this.areas[ent.area_id as string]?.name || '';
  }

  private _text(e: LogbookEntry) {
    const s = e.state!;
    let text: string;
    if (s === 'disarmed') text = this._t('log.disarmed');
    else if (s.startsWith('armed_'))
      text = this._t('log.armed', '{mode}', localize(`common.modes_short.${s}`, this.hass.language));
    else if (s === 'arming') text = this._t('log.arming');
    else if (s === 'pending') text = this._t('log.pending');
    else if (s === 'triggered') text = this._t('log.triggered');
    else text = s;
    const by = e.context_name || (e.context_user_id ? this._userName(e.context_user_id) : '');
    return by ? `${text} · ${by}` : text;
  }

  private _userName(id: string) {
    const person = Object.values(this.hass.states).find(
      st => st.entity_id.startsWith('person.') && st.attributes.user_id === id
    );
    return person?.attributes.friendly_name || '';
  }

  private _time(when: number) {
    const d = new Date(when * 1000);
    const today = new Date().toDateString() === d.toDateString();
    return today
      ? d.toLocaleTimeString(this.hass.language, { hour: '2-digit', minute: '2-digit' })
      : d.toLocaleString(this.hass.language, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  }

  render() {
    if (this._entries === undefined) return html`<p class="muted">${this._t('loading')}</p>`;
    if (!this._entries.length) return html`<p class="muted">${this._t('log.empty', '{hours}', this.hours)}</p>`;
    return html`
      ${this._entries.map(
        e => html`
          <div class="row">
            <span class="time">${this._time(e.when)}</span>
            <span class="area">${this._areaName(e.entity_id)}</span>
            <span class="text">${this._text(e)}</span>
          </div>
        `
      )}
      ${nothing}
    `;
  }

  static styles = css`
    :host { display: block; }
    .row {
      display: flex;
      gap: 14px;
      padding: 10px 0;
      border-top: 1px solid var(--divider-color);
      font-size: 14px;
      align-items: baseline;
    }
    .time { color: var(--secondary-text-color); font-size: 13px; width: 92px; flex: none; }
    .area { font-weight: 600; font-size: 13px; width: 90px; flex: none; overflow: hidden; text-overflow: ellipsis; }
    .text { line-height: 1.4; min-width: 0; }
    .muted { color: var(--secondary-text-color); }
    @media (max-width: 480px) {
      .row { flex-wrap: wrap; gap: 4px 12px; }
      .text { flex-basis: 100%; }
    }
  `;
}
