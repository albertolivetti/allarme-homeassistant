// Modificato per Allarme (derivato da Alarmo, Apache-2.0).
// Pagina MQTT: argomenti, messaggi per stato e per comando, codice richiesto.
import { LitElement, html, css, nothing, TemplateResult } from 'lit';
import { property, state, customElement } from 'lit/decorators.js';
import { AllarmeConfig, MqttConfig, AllarmeArea, Dictionary, HomeAssistant } from '../../types';

import { UnsubscribeFunc } from 'home-assistant-js-websocket';
import { fetchConfig, saveConfig, fetchAreas } from '../../data/websockets';
import { SubscribeMixin } from '../../subscribe-mixin';
import { localize } from '../../../localize/localize';
import { handleError, prettyPrint, filterState, commandToState, Assign, navigate } from '../../helpers';
import { AlarmStates, AlarmCommands } from '../../const';
import { exportPath } from '../../common/navigation';
import { overviewStyles } from '../overview/overview-styles';
import { pageStyles } from '../page-styles';

@customElement('allarme-mqtt-config-card')
export class MqttConfigCard extends SubscribeMixin(LitElement) {
  @property({ attribute: false }) hass?: HomeAssistant;
  @property() narrow!: boolean;

  @state() private config?: AllarmeConfig;
  @state() private areas: Dictionary<AllarmeArea> = {};
  @state() private selection?: MqttConfig;
  @state() private dirty = false;

  public hassSubscribe(): Promise<UnsubscribeFunc>[] {
    this._fetchData();
    return [this.hass!.connection.subscribeMessage(() => this._fetchData(), { type: 'allarme_config_updated' })];
  }

  private async _fetchData(): Promise<void> {
    if (!this.hass) return;
    const config = await fetchConfig(this.hass);
    this.config = config;
    this.areas = await fetchAreas(this.hass);
    // Keep unsaved edits when another client changes the configuration.
    if (!this.dirty) this.selection = config.mqtt;
  }

  private t(key: string, ...args: string[]) {
    return localize(`panels.mqtt_page.${key}`, this.hass!.language, ...args);
  }

  private patch(patch: Partial<MqttConfig>) {
    this.selection = { ...this.selection!, ...patch };
    this.dirty = true;
  }

  render() {
    if (!this.hass) return nothing;
    if (!this.selection || !this.config)
      return html`<div class="muted">${localize('panels.overview.loading', this.hass.language)}</div>`;

    const states = Object.values(AlarmStates).filter(s =>
      Object.values(this.areas).some(area => filterState(s, area.modes))
    );
    const commands = Object.values(AlarmCommands).filter(c =>
      Object.values(this.areas).some(area => filterState(commandToState(c)!, area.modes))
    );
    const codesUsed = this.config.code_arm_required || this.config.code_disarm_required;

    return html`
      <div class="page">
        <a class="back" href=${exportPath('general')} @click=${this.backClick}>
          <ha-icon icon="mdi:arrow-left"></ha-icon>${localize('menu.general', this.hass.language)}
        </a>
        <div class="page-head">
          <div class="grow">
            <h1>MQTT</h1>
            <p class="muted">${this.t('description')}</p>
          </div>
          <span class="pill ${this.selection.enabled ? 'active' : 'neutral'}">
            ${this.selection.enabled ? this.t('enabled') : this.t('disabled')}
          </span>
        </div>

        <section class="card">
          <h2>${this.t('topics_title')}</h2>
          <div class="list">
            ${this.topic('state_topic')} ${this.topic('event_topic')} ${this.topic('command_topic')}
          </div>
        </section>

        <section class="card">
          <h2>${this.t('state_payload_title')}</h2>
          <p class="muted small">${this.t('state_payload_description')}</p>
          <div class="list">
            ${states.map(s =>
      this.payloadRow(
        this.hass!.localize(`component.alarm_control_panel.entity_component._.state.${s}`) || prettyPrint(s),
        s,
        this.selection!.state_payload[s] || '',
        value => this.patch(Assign(this.selection!, { state_payload: { [s]: value } }))
      )
    )}
          </div>
        </section>

        <section class="card">
          <h2>${this.t('command_payload_title')}</h2>
          <p class="muted small">${this.t('command_payload_description')}</p>
          <div class="list">
            ${commands.map(c =>
      this.payloadRow(
        this.t(`commands.${c}`) || prettyPrint(c),
        c,
        this.selection!.command_payload[c] || '',
        value => this.patch(Assign(this.selection!, { command_payload: { [c]: value } }))
      )
    )}
          </div>
        </section>

        <section class="card">
          <h2>${this.t('security_title')}</h2>
          <div class="list">
            <div class="opt">
              <div class="grow">
                <div class="opt-title">${this.t('require_code.heading')}</div>
                <div class="small muted">
                  ${codesUsed ? this.t('require_code.description') : this.t('require_code.no_codes')}
                </div>
              </div>
              <ha-switch
                .checked=${this.selection.require_code}
                ?disabled=${!codesUsed}
                aria-label=${this.t('require_code.heading')}
                @change=${(ev: Event) => this.patch({ require_code: (ev.target as HTMLInputElement).checked })}
              ></ha-switch>
            </div>
          </div>
        </section>

        <div class="footer">
          <button class="btn primary" @click=${this.saveClick}>
            ${this.selection.enabled ? this.hass.localize('ui.common.save') : this.t('save_enable')}
          </button>
          <button class="btn outline" @click=${this.backClick}>${this.hass.localize('ui.common.cancel')}</button>
        </div>
      </div>
    `;
  }

  private topic(key: 'state_topic' | 'event_topic' | 'command_topic') {
    return this.option(
      key,
      html`<ha-input
        label=${this.t(`fields.${key}.heading`)}
        .value=${this.selection![key] || ''}
        autocomplete="off"
        @input=${(ev: Event) => this.patch({ [key]: (ev.target as HTMLInputElement).value } as Partial<MqttConfig>)}
      ></ha-input>`
    );
  }

  private option(key: string, control: TemplateResult) {
    return html`
      <div class="opt">
        <div class="grow">
          <div class="opt-title">${this.t(`fields.${key}.heading`)}</div>
          <div class="small muted">${this.t(`fields.${key}.description`)}</div>
        </div>
        <div class="control">${control}</div>
      </div>
    `;
  }

  private payloadRow(label: string, fallback: string, value: string, onInput: (v: string) => void) {
    return html`
      <div class="opt">
        <div class="grow">
          <div class="opt-title">${label}</div>
          <div class="small muted">${this.t('default_payload', '{payload}', fallback)}</div>
        </div>
        <div class="control">
          <ha-input
            label=${this.t('payload')}
            placeholder=${fallback}
            .value=${value}
            autocomplete="off"
            @input=${(ev: Event) => onInput((ev.target as HTMLInputElement).value)}
          ></ha-input>
        </div>
      </div>
    `;
  }

  private saveClick(ev: Event) {
    if (!this.hass) return;
    saveConfig(this.hass, { mqtt: { ...this.selection!, enabled: true } })
      .then(() => {
        this.dirty = false;
        this.backClick();
      })
      .catch(e => handleError(e, ev));
  }

  private backClick(ev?: Event) {
    ev?.preventDefault();
    navigate(this, exportPath('general'), true);
  }

  static styles = [
    overviewStyles,
    pageStyles,
    css`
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
      .card > p {
        margin: 6px 0 0;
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
      .footer {
        display: flex;
        gap: 10px;
        flex-wrap: wrap;
        align-items: center;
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
