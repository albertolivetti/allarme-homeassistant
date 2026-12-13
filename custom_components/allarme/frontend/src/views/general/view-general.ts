// Modificato per Allarme (derivato da Alarmo, Apache-2.0).
import { LitElement, html } from 'lit';
import { property, customElement } from 'lit/decorators.js';
import { UnsubscribeFunc } from 'home-assistant-js-websocket';

import { fetchConfig, saveConfig, fetchAreas, fetchAutomations, deleteAutomation } from '../../data/websockets';
import { SubscribeMixin } from '../../subscribe-mixin';
import { localize } from '../../../localize/localize';
import { pick, handleError, navigate } from '../../helpers';
import { loadHaForm } from '../../load-ha-elements';
import { AllarmeConfig, Dictionary, AllarmeArea, AllarmeAutomation, HomeAssistant } from '../../types';
import { commonStyle } from '../../styles';
import { exportPath, Path } from '../../common/navigation';

import './alarm-mode-card';
import './mqtt-config-card.ts';
import './area-config-card.ts';
import '../../components/allarme-settings-row';
import '../../dialogs/edit-master-dialog.ts';
import '../../dialogs/confirm-delete-dialog.ts';
import '../../dialogs/import-alarmo-dialog';
import { fireEvent } from '../../fire_event';

@customElement('allarme-view-general')
export class AlarmViewGeneral extends SubscribeMixin(LitElement) {
  hass?: HomeAssistant;
  @property() narrow!: boolean;
  @property() path!: Path;

  @property() data?: Partial<AllarmeConfig>;

  @property() config?: AllarmeConfig;
  @property() areas: Dictionary<AllarmeArea> = {};
  @property() automations: Dictionary<AllarmeAutomation> = {};

  public hassSubscribe(): Promise<UnsubscribeFunc>[] {
    this._fetchData();
    return [this.hass!.connection.subscribeMessage(() => this._fetchData(), { type: 'allarme_config_updated' })];
  }

  private async _fetchData(): Promise<void> {
    if (!this.hass) {
      return;
    }
    this.config = await fetchConfig(this.hass);
    this.areas = await fetchAreas(this.hass);
    this.automations = await fetchAutomations(this.hass);
    this.data = pick(this.config, ['trigger_time', 'disarm_after_trigger', 'ignore_blocking_sensors_after_trigger', 'mqtt', 'master']);
  }

  private importAlarmoClick(ev: Event) {
    fireEvent(ev.target as HTMLElement, 'show-dialog', {
      dialogTag: 'allarme-import-alarmo-dialog',
      dialogImport: () => import('../../dialogs/import-alarmo-dialog'),
      dialogParams: {},
    });
  }

  firstUpdated() {
    (async () => await loadHaForm())();
  }

  render() {
    if (!this.hass || !this.config || !this.data) return html``;

    if (this.path.subpage == 'mqtt_configuration') {
      return html`
        <allarme-mqtt-config-card .hass=${this.hass} .narrow=${this.narrow}></allarme-mqtt-config-card>
      `;
    }
    if (this.path.params.edit_area) {
      return html`
        <allarme-area-editor-card
          .hass=${this.hass}
          .narrow=${this.narrow}
          item=${this.path.params.edit_area}
        ></allarme-area-editor-card>
      `;
    } else {
      return html`
        <ha-card header="${localize('panels.general.title', this.hass.language)}">
          <div class="card-content">
            ${localize('panels.general.cards.general.description', this.hass.language)}
          </div>

          <allarme-settings-row .narrow=${this.narrow}>
            <span slot="heading">
              ${localize('panels.general.cards.general.fields.disarm_after_trigger.heading', this.hass.language)}
            </span>
            <span slot="description">
              ${localize('panels.general.cards.general.fields.disarm_after_trigger.description', this.hass.language)}
            </span>
            <ha-switch
              ?checked=${this.data!.disarm_after_trigger}
              @change=${(ev: Event) => {
          this.saveData({ disarm_after_trigger: (ev.target as HTMLInputElement).checked });
        }}
            ></ha-switch>
          </allarme-settings-row>

          ${this.data?.disarm_after_trigger === false
          ? html`
          <allarme-settings-row .narrow=${this.narrow} nested>
            <span slot="heading">
              ${localize('panels.general.cards.general.fields.ignore_blocking_sensors_after_trigger.heading', this.hass.language)}
            </span>
            <span slot="description">
              ${localize('panels.general.cards.general.fields.ignore_blocking_sensors_after_trigger.description', this.hass.language)}
            </span>
            <ha-switch
              ?checked=${this.data!.ignore_blocking_sensors_after_trigger}
              @change=${(ev: Event) => {
              this.saveData({ ignore_blocking_sensors_after_trigger: (ev.target as HTMLInputElement).checked });
            }}
            ></ha-switch>
          </allarme-settings-row>
          ` : ''}

          <allarme-settings-row .narrow=${this.narrow}>
            <span slot="heading">
              ${localize('panels.general.cards.general.fields.enable_mqtt.heading', this.hass.language)}
            </span>
            <span slot="description">
              ${localize('panels.general.cards.general.fields.enable_mqtt.description', this.hass.language)}
            </span>
            <ha-switch
              ?checked=${this.data?.mqtt?.enabled}
              @change=${(ev: Event) => {
          this.saveData({ mqtt: { ...this.data!.mqtt!, enabled: (ev.target as HTMLInputElement).checked } });
        }}
            ></ha-switch>
          </allarme-settings-row>

          ${this.data?.mqtt?.enabled
          ? html`
                <div style="padding: 0px 0px 16px 16px; margin-top: -8px">
                  <ha-button
                    appearance="filled"
                    @click=${() => navigate(this, exportPath('general', 'mqtt_configuration'), true)}
                  >
                    ${localize('panels.general.cards.general.actions.setup_mqtt', this.hass.language)}
                    <ha-icon slot="end" icon="mdi:open-in-new"></ha-icon>
                  </ha-button>
                </div>
              `
          : ''}
          ${Object.keys(this.areas).length >= 2
          ? html`
                <allarme-settings-row .narrow=${this.narrow}>
                  <span slot="heading">
                    ${localize('panels.general.cards.general.fields.enable_master.heading', this.hass.language)}
                  </span>
                  <span slot="description">
                    ${localize('panels.general.cards.general.fields.enable_master.description', this.hass.language)}
                  </span>
                  <ha-switch
                    ?checked=${this.data?.master?.enabled && Object.keys(this.areas).length >= 2}
                    ?disabled=${Object.keys(this.areas).length < 2}
                    @change=${this.toggleEnableMaster}
                  ></ha-switch>
                </allarme-settings-row>
              `
          : ''}
          ${this.data?.master?.enabled && Object.keys(this.areas).length >= 2
          ? html`
                <div style="padding: 0px 0px 16px 16px; margin-top: -8px">
                  <ha-button
                    appearance="filled"
                    @click=${this.setupMasterClick}
                  >
                    ${localize('panels.general.cards.general.actions.setup_master', this.hass.language)}
                    <ha-icon slot="end" icon="mdi:open-in-new"></ha-icon>
                  </ha-button>
                </div>
              `
          : ''}
        </ha-card>

        <allarme-mode-card .hass=${this.hass} .narrow=${this.narrow}></allarme-mode-card>

        <allarme-area-config-card .hass=${this.hass} .narrow=${this.narrow}></allarme-area-config-card>

        ${(this.hass as any).user?.is_admin
          ? html`
              <ha-card header="${localize('panels.general.cards.import_alarmo.title', this.hass.language)}">
                <div class="card-content">
                  ${localize('panels.general.cards.import_alarmo.description', this.hass.language)}
                </div>
                <div class="card-actions">
                  <ha-button @click=${this.importAlarmoClick}>
                    ${localize('panels.general.cards.import_alarmo.action', this.hass.language)}
                  </ha-button>
                </div>
              </ha-card>
            `
          : ''}
      `;
    }
  }

  setupMasterClick(ev: Event) {
    const element = ev.target as HTMLElement;
    fireEvent(element, 'show-dialog', {
      dialogTag: 'allarme-edit-master-dialog',
      dialogImport: () => import('../../dialogs/edit-master-dialog'),
      dialogParams: {},
    });
  }

  private async toggleEnableMaster(ev: Event) {
    const target = ev.target as HTMLInputElement;
    let enabled = target.checked;
    if (!enabled) {
      const automations = Object.values(this.automations).filter(e => e.triggers.some(e => !e.area));
      if (automations.length) {
        const result = await new Promise(resolve => {
          fireEvent(target, 'show-dialog', {
            dialogTag: 'allarme-confirm-delete-dialog',
            dialogImport: () => import('../../dialogs/confirm-delete-dialog'),
            dialogParams: {
              title: localize('panels.general.dialogs.disable_master.title', this.hass!.language),
              description: localize(
                'panels.general.dialogs.disable_master.description',
                this.hass!.language,
                'automations',
                String(automations.length)
              ),
              cancel: () => resolve(false),
              confirm: () => resolve(true),
            },
          });
        });
        if (!result) {
          enabled = true;
          target.checked = true;
        } else if (!enabled && automations.length) {
          automations.forEach(e => {
            deleteAutomation(this.hass!, e.automation_id!).catch(e => handleError(e, ev));
          });
        }
      }
    }

    this.saveData({ master: { ...this.data!.master!, enabled: enabled } });
  }

  private saveData(changes: Partial<AllarmeConfig>) {
    if (!this.hass || !this.data) return;

    this.data = {
      ...this.data,
      ...changes,
    };

    saveConfig(this.hass, this.data)
      .catch(e => handleError(e, this.shadowRoot!.querySelector('ha-card') as HTMLElement))
      .then();
  }

  static styles = commonStyle;
}
