import { LitElement, html, css, CSSResultGroup, nothing, PropertyValues } from 'lit';
import { property, customElement, state } from 'lit/decorators.js';
import { UnsubscribeFunc } from 'home-assistant-js-websocket';

import { fetchAreas, fetchConfig, fetchSensors, fetchAlarmEntities } from '../../data/websockets';
import { SubscribeMixin } from '../../subscribe-mixin';
import { localize } from '../../../localize/localize';
import { AllarmeArea, AllarmeConfig, AllarmeSensor, Dictionary, EArmModes, HomeAssistant } from '../../types';
import { navigate } from '../../helpers';
import { exportPath } from '../../common/navigation';
import { overviewStyles } from './overview-styles';
import './activity-list';

const MODE_ORDER: EArmModes[] = [
  EArmModes.ArmedAway,
  EArmModes.ArmedHome,
  EArmModes.ArmedNight,
  EArmModes.ArmedVacation,
  EArmModes.ArmedCustom,
];

// allarme.arm takes the short mode name
const SERVICE_MODE: Record<string, string> = {
  armed_away: 'away',
  armed_home: 'home',
  armed_night: 'night',
  armed_vacation: 'vacation',
  armed_custom_bypass: 'custom',
};

type Tone = 'ok' | 'armed' | 'warn';

interface PendingArm {
  areaId: string;
  mode: EArmModes;
  openSensors: string[];
  code?: string;
}

interface CodeRequest {
  title: string;
  run: (code: string) => Promise<void>;
}

@customElement('allarme-view-overview')
export class AllarmeViewOverview extends SubscribeMixin(LitElement) {
  @property({ attribute: false }) public hass!: HomeAssistant;
  @property({ type: Boolean }) public narrow!: boolean;

  @state() private _areas: Dictionary<AllarmeArea> = {};
  @state() private _sensors: Dictionary<AllarmeSensor> = {};
  @state() private _config?: AllarmeConfig;
  @state() private _entities: { entity_id: string; area_id: string | number }[] = [];
  @state() private _pending?: PendingArm;
  @state() private _codeRequest?: CodeRequest;
  @state() private _code = '';
  @state() private _error?: string;
  @state() private _busy = false;

  public hassSubscribe(): Promise<UnsubscribeFunc>[] {
    this._fetchData();
    return [
      this.hass.connection.subscribeMessage(() => this._fetchData(), { type: 'allarme_config_updated' }),
      this.hass.connection.subscribeMessage((ev: any) => this._handleEvent(ev), { type: 'allarme_updated' }),
    ];
  }

  private async _fetchData() {
    if (!this.hass) return;
    const [areas, sensors, config, entities] = await Promise.all([
      fetchAreas(this.hass),
      fetchSensors(this.hass),
      fetchConfig(this.hass),
      fetchAlarmEntities(this.hass),
    ]);
    this._areas = areas;
    this._sensors = sensors;
    this._config = config;
    this._entities = entities;
  }

  private _handleEvent(ev: any) {
    const data = ev?.data ?? ev;
    if (!data || data.event !== 'failed_to_arm' || !data.area_id) return;
    if (!this._pending || this._pending.areaId !== data.area_id) {
      return;
    }
    this._pending = { ...this._pending, openSensors: Object.keys(data.open_sensors || {}) };
  }

  protected shouldUpdate(changed: PropertyValues): boolean {
    // Re-render on hass changes only when one of our entities or sensors changed.
    if (changed.size === 1 && changed.has('hass')) {
      const old = changed.get('hass') as HomeAssistant | undefined;
      if (!old) return true;
      const ids = [...this._entities.map(e => e.entity_id), ...Object.keys(this._sensors)];
      return ids.some(id => old.states[id] !== this.hass.states[id]);
    }
    return true;
  }

  private _t(key: string, ...args: any[]) {
    return localize(`panels.overview.${key}`, this.hass.language, ...args);
  }

  private _entityFor(areaId: string | number) {
    return this._entities.find(e => e.area_id === areaId)?.entity_id;
  }

  private _stateInfo(entityId?: string): { label: string; tone: Tone; armed: boolean; mode?: string } {
    const st = entityId ? this.hass.states[entityId] : undefined;
    const s = st?.state ?? 'unavailable';
    const modeLabel = (m: string) => localize(`common.modes_short.${m}`, this.hass.language);
    if (s === 'disarmed') return { label: this._t('state.disarmed'), tone: 'ok', armed: false };
    if (s.startsWith('armed_')) return { label: this._t('state.armed', '{mode}', modeLabel(s)), tone: 'armed', armed: true, mode: s };
    if (s === 'arming') return { label: this._t('state.arming'), tone: 'warn', armed: true };
    if (s === 'pending') return { label: this._t('state.pending'), tone: 'warn', armed: true };
    if (s === 'triggered') return { label: this._t('state.triggered'), tone: 'armed', armed: true };
    return { label: this._t('state.unavailable'), tone: 'warn', armed: false };
  }

  private _sensorName(entityId: string) {
    return this.hass.states[entityId]?.attributes.friendly_name || entityId;
  }

  private _areaSensors(areaId: string) {
    return Object.values(this._sensors).filter(s => s.area === areaId && s.enabled !== false);
  }

  private _sensorBadge(entityId: string, bypassed: string[]): { text: string; tone: Tone | 'neutral' } {
    const st = this.hass.states[entityId];
    if (!st) return { text: this._t('sensor.unavailable'), tone: 'warn' };
    if (bypassed.includes(entityId)) return { text: this._t('sensor.bypassed'), tone: 'warn' };
    const active = st.state === 'on' || st.state === 'open';
    if (st.state === 'unavailable' || st.state === 'unknown') return { text: this._t('sensor.unavailable'), tone: 'warn' };
    const cls = st.attributes.device_class;
    if (cls === 'motion' || cls === 'occupancy' || cls === 'presence') {
      return active ? { text: this._t('sensor.motion'), tone: 'neutral' } : { text: this._t('sensor.clear'), tone: 'neutral' };
    }
    return active ? { text: this._t('sensor.open'), tone: 'warn' } : { text: this._t('sensor.closed'), tone: 'neutral' };
  }

  render() {
    if (!this.hass || !this._config) return html`<p class="muted">${this._t('loading')}</p>`;
    const areas = Object.values(this._areas);
    return html`
      <div class="overview">
        ${areas.length > 1 ? this._renderAllAreas(areas) : nothing}
        ${this._error ? html`<ha-alert alert-type="error" dismissable @alert-dismissed-clicked=${() => (this._error = undefined)}>${this._error}</ha-alert>` : nothing}
        <div class="areas">${areas.map(area => this._renderArea(area))}</div>
        <section class="card">
          <h2>${this._t('recent_activity')}</h2>
          <allarme-activity-list
            .hass=${this.hass}
            .entities=${this._entities}
            .areas=${this._areas}
            .limit=${8}
          ></allarme-activity-list>
        </section>
      </div>
      ${this._codeRequest ? this._renderCodeDialog() : nothing}
    `;
  }

  private _renderAllAreas(areas: AllarmeArea[]) {
    const infos = areas.map(a => this._stateInfo(this._entityFor(a.area_id)));
    const armedCount = infos.filter(i => i.armed).length;
    const label =
      armedCount === 0 ? this._t('all.disarmed') : armedCount === areas.length ? this._t('all.armed') : this._t('all.partial');
    const canArmAway = areas.some(a => a.modes[EArmModes.ArmedAway]?.enabled);
    return html`
      <section class="all">
        <div>
          <div class="all-title">${this._t('all.title')}</div>
          <div class="all-state">${label}</div>
        </div>
        <div class="actions">
          ${canArmAway
            ? html`<button class="btn light" ?disabled=${this._busy} @click=${this._armAllAway}>${this._t('all.arm_away')}</button>`
            : nothing}
          <button class="btn outline-dark" ?disabled=${this._busy || armedCount === 0} @click=${this._disarmAll}>
            ${this._t('all.disarm')}
          </button>
        </div>
      </section>
    `;
  }

  private _renderArea(area: AllarmeArea) {
    const entityId = this._entityFor(area.area_id);
    const info = this._stateInfo(entityId);
    const st = entityId ? this.hass.states[entityId] : undefined;
    const bypassed: string[] = (st?.attributes.bypassed_sensors as string[]) || [];
    const modes = MODE_ORDER.filter(m => area.modes[m]?.enabled);
    const sensors = this._areaSensors(area.area_id);
    const pending = this._pending?.areaId === area.area_id ? this._pending : undefined;
    const shownSensors = [...sensors]
      .sort((a, b) => Number(this._isActive(b.entity_id)) - Number(this._isActive(a.entity_id)))
      .slice(0, 6);

    return html`
      <section class="card area">
        <div class="area-head">
          <div class="badge ${info.tone}">
            <ha-icon icon=${info.armed ? 'mdi:shield-lock' : 'mdi:shield-home-outline'}></ha-icon>
          </div>
          <div class="grow">
            <div class="muted small">${this._t('area', '{name}', area.name)}</div>
            <div class="area-state ${info.tone}">${info.label}</div>
          </div>
          ${info.armed
            ? html`<button class="btn outline" ?disabled=${this._busy} @click=${() => this._disarm(area)}>${this._t('disarm')}</button>`
            : nothing}
        </div>

        ${!info.armed && !pending && modes.length
          ? html`
              <div class="modes">
                ${modes.map(m => {
                  const cfg = area.modes[m];
                  const count = sensors.filter(s => s.modes.includes(m)).length;
                  return html`
                    <button class="mode" ?disabled=${this._busy || !entityId} @click=${() => this._arm(area, m)}>
                      <span class="mode-name">${this._t('arm_mode', '{mode}', localize(`common.modes_short.${m}`, this.hass.language))}</span>
                      <span class="muted small">
                        ${this._t('mode_info', '{count}', count, '{exit}', cfg.exit_time ?? 0)}
                      </span>
                    </button>
                  `;
                })}
              </div>
            `
          : nothing}
        ${pending ? this._renderBlocked(area, pending) : nothing}

        <div class="sensors">
          ${shownSensors.map(s => {
            const b = this._sensorBadge(s.entity_id, bypassed);
            return html`
              <div class="sensor">
                <span>${this._sensorName(s.entity_id)}</span>
                <span class="pill ${b.tone}">${b.text}</span>
              </div>
            `;
          })}
        </div>
        <a
          class="link"
          href="#"
          @click=${(ev: Event) => {
            ev.preventDefault();
            navigate(this, exportPath('sensors', { filter: { area: area.area_id } }), true);
          }}
          >${this._t('area_sensors', '{name}', area.name, '{count}', sensors.length)} →</a
        >
      </section>
    `;
  }

  private _renderBlocked(area: AllarmeArea, pending: PendingArm) {
    const mode = localize(`common.modes_short.${pending.mode}`, this.hass.language);
    const names = pending.openSensors.map(id => this._sensorName(id)).join(', ');
    if (!pending.openSensors.length) {
      return html`<div class="block"><div class="block-title">${this._t('arming_wait', '{mode}', mode)}</div></div>`;
    }
    return html`
      <div class="block" role="alert">
        <div class="block-title">${this._t('blocked', '{mode}', mode, '{sensors}', names)}</div>
        <div class="actions">
          <button class="btn warn" ?disabled=${this._busy} @click=${() => this._armBypass(area, pending)}>
            ${this._t(pending.openSensors.length > 1 ? 'arm_bypass_many' : 'arm_bypass_one')}
          </button>
          <button class="btn outline-warn" @click=${() => (this._pending = undefined)}>${this._t('cancel')}</button>
        </div>
      </div>
    `;
  }

  private _renderCodeDialog() {
    const req = this._codeRequest!;
    return html`
      <ha-dialog open @closed=${() => this._closeCode()}>
        <ha-dialog-header slot="header"><div slot="title">${req.title}</div></ha-dialog-header>
        <form
          @submit=${(ev: Event) => {
            ev.preventDefault();
            this._submitCode();
          }}
        >
          <ha-input
            type="password"
            autocomplete="off"
            .label=${this._t('code')}
            inputmode=${this._config?.code_format === 'number' ? 'numeric' : 'text'}
            .value=${this._code}
            @input=${(ev: Event) => (this._code = (ev.target as HTMLInputElement).value)}
            dialogInitialFocus
          ></ha-input>
        </form>
        <ha-dialog-footer slot="footer">
          <ha-button appearance="plain" slot="secondaryAction" @click=${() => this._closeCode()}>${this.hass.localize('ui.common.cancel')}</ha-button>
          <ha-button slot="primaryAction" ?disabled=${!this._code} @click=${() => this._submitCode()}>${this._t('confirm')}</ha-button>
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  private _isActive(entityId: string) {
    const s = this.hass.states[entityId]?.state;
    return s === 'on' || s === 'open';
  }

  private _closeCode() {
    this._codeRequest = undefined;
    this._code = '';
  }

  private async _submitCode() {
    const req = this._codeRequest;
    const code = this._code;
    if (!req || !code) return;
    this._closeCode();
    await req.run(code);
  }

  /** Run an action, asking for the code first when the configuration requires it. */
  private _withCode(needed: boolean, title: string, run: (code?: string) => Promise<void>) {
    if (needed) this._codeRequest = { title, run: code => run(code) };
    else run();
  }

  private async _call(service: string, data: Record<string, any>) {
    this._busy = true;
    this._error = undefined;
    try {
      await this.hass.callService('allarme', service, data);
    } catch (err: any) {
      this._error = err?.message || String(err);
      this._pending = undefined;
    } finally {
      this._busy = false;
    }
  }

  private _arm(area: AllarmeArea, mode: EArmModes) {
    const entityId = this._entityFor(area.area_id);
    if (!entityId) return;
    const label = localize(`common.modes_short.${mode}`, this.hass.language);
    this._withCode(!!this._config?.code_arm_required, this._t('arm_mode', '{mode}', label), async code => {
      this._pending = { areaId: area.area_id, mode, openSensors: [], code };
      await this._call('arm', { entity_id: entityId, mode: SERVICE_MODE[mode], ...(code ? { code } : {}) });
      // Armed (or arming): nothing blocks any more
      const s = this.hass.states[entityId]?.state;
      if (s && s !== 'disarmed' && this._pending?.areaId === area.area_id) this._pending = undefined;
      setTimeout(() => {
        if (this._pending?.areaId === area.area_id && !this._pending.openSensors.length) this._pending = undefined;
      }, 3000);
    });
  }

  private async _armBypass(area: AllarmeArea, pending: PendingArm) {
    const entityId = this._entityFor(area.area_id);
    if (!entityId) return;
    const code = pending.code;
    this._pending = undefined;
    await this._call('arm', {
      entity_id: entityId,
      mode: SERVICE_MODE[pending.mode],
      force: true,
      ...(code ? { code } : {}),
    });
  }

  private _disarm(area: AllarmeArea) {
    const entityId = this._entityFor(area.area_id);
    if (!entityId) return;
    this._withCode(!!this._config?.code_disarm_required, this._t('disarm_area', '{name}', area.name), async code => {
      await this._call('disarm', { entity_id: entityId, ...(code ? { code } : {}) });
    });
  }

  private _armAllAway() {
    const targets = Object.values(this._areas).filter(
      a => a.modes[EArmModes.ArmedAway]?.enabled && !this._stateInfo(this._entityFor(a.area_id)).armed
    );
    this._withCode(!!this._config?.code_arm_required, this._t('all.arm_away'), async code => {
      for (const area of targets) {
        const entityId = this._entityFor(area.area_id);
        if (!entityId) continue;
        this._pending = { areaId: area.area_id, mode: EArmModes.ArmedAway, openSensors: [], code };
        await this._call('arm', { entity_id: entityId, mode: 'away', ...(code ? { code } : {}) });
        const s = this.hass.states[entityId]?.state;
        if (s && s !== 'disarmed') this._pending = undefined;
        if (this._pending?.openSensors.length) break; // show the block for this area
      }
    });
  }

  private _disarmAll() {
    const targets = Object.values(this._areas).filter(a => this._stateInfo(this._entityFor(a.area_id)).armed);
    this._withCode(!!this._config?.code_disarm_required, this._t('all.disarm'), async code => {
      for (const area of targets) {
        const entityId = this._entityFor(area.area_id);
        if (entityId) await this._call('disarm', { entity_id: entityId, ...(code ? { code } : {}) });
      }
    });
  }

  static get styles(): CSSResultGroup {
    return overviewStyles;
  }
}
