// Modificato per Allarme (derivato da Alarmo, Apache-2.0).
import { LitElement, html, CSSResultGroup, css } from 'lit';
import { property, customElement } from 'lit/decorators.js';
import { loadHaForm } from './load-ha-elements';

import './views/general/view-general.ts';
import './views/sensors/view-sensors.ts';
import './views/codes/view-codes.ts';
import './views/actions/view-actions.ts';
import './views/overview/view-overview';
import './views/log/view-log';

import { commonStyle } from './styles';
import { VERSION } from './const';
import { fetchUsers } from './data/websockets';
import { AllarmeUser, Dictionary, HomeAssistant } from './types';
import { localize } from '../localize/localize';
import { exportPath, getPath, Path } from './common/navigation';
import { navigate } from './helpers';

// Menu of the panel; 'general' is "Aree e modalità" (kept as path for existing links)
const MENU: { page: string; icon: string }[] = [
  { page: 'overview', icon: 'mdi:view-dashboard-outline' },
  { page: 'general', icon: 'mdi:floor-plan' },
  { page: 'sensors', icon: 'mdi:motion-sensor' },
  { page: 'codes', icon: 'mdi:account-key-outline' },
  { page: 'actions', icon: 'mdi:bell-outline' },
  { page: 'log', icon: 'mdi:history' },
];

@customElement('allarme-panel')
export class MyAlarmPanel extends LitElement {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @property({ type: Boolean, reflect: true }) public narrow!: boolean;

  @property({ attribute: false }) userConfig?: Dictionary<AllarmeUser>;

  async firstUpdated() {
    window.addEventListener('location-changed', () => {
      if (!window.location.pathname.includes('allarme')) return;
      this.requestUpdate();
    });

    await loadHaForm();
    this.userConfig = await fetchUsers(this.hass);
    this.requestUpdate();
  }

  render() {
    if (!customElements.get('ha-panel-config') || !this.userConfig)
      return html`
        loading...
      `;

    const path = getPath();

    return html`
      <div class="header">
        <div class="toolbar">
          <ha-menu-button .hass=${this.hass} .narrow=${this.narrow}></ha-menu-button>
          <div class="main-title">
            ${localize('title', this.hass.language)}
          </div>
          <div class="version">
            v${VERSION}
          </div>
        </div>

      </div>
      <div class="layout">
        <nav class="menu" aria-label=${localize('menu.label', this.hass.language)}>
          ${MENU.map(
            item => html`
              <a
                href="/allarme/${item.page}"
                class=${path.page === item.page ? 'active' : ''}
                aria-current=${path.page === item.page ? 'page' : 'false'}
                @click=${(ev: Event) => this.handleMenuClick(ev, item.page)}
              >
                <ha-icon icon=${item.icon}></ha-icon>
                <span>${localize(`menu.${item.page}`, this.hass.language)}</span>
              </a>
            `
          )}
        </nav>
        <div class="view">
          ${this.getView(path)}
        </div>
      </div>
    `;
  }

  getView(path: Path) {
    const page = path.page;

    switch (page) {
      case 'overview':
        return html`
          <allarme-view-overview .hass=${this.hass} .narrow=${this.narrow}></allarme-view-overview>
        `;
      case 'log':
        return html`
          <allarme-view-log .hass=${this.hass} .narrow=${this.narrow}></allarme-view-log>
        `;
      case 'general':
        return html`
          <allarme-view-general .hass=${this.hass} .narrow=${this.narrow} .path=${path}></allarme-view-general>
        `;
      case 'sensors':
        return html`
          <allarme-view-sensors .hass=${this.hass} .narrow=${this.narrow} .path=${path}></allarme-view-sensors>
        `;
      case 'codes':
        return html`
          <allarme-view-codes .hass=${this.hass} .narrow=${this.narrow} .path=${path}></allarme-view-codes>
        `;
      case 'actions':
        return html`
          <allarme-view-actions .hass=${this.hass} .narrow=${this.narrow} .path=${path}></allarme-view-actions>
        `;
      default:
        return html`
          <ha-card header="Page not found">
            <div class="card-content">
              The page you are trying to reach cannot be found. Please select a page from the menu above to continue.
            </div>
          </ha-card>
        `;
    }
  }

  handleMenuClick(ev: Event, page: string) {
    ev.preventDefault();
    if (page !== getPath().page) {
      navigate(this, exportPath(page));
      this.requestUpdate();
    }
    scrollTo(0, 0);
  }

  static get styles(): CSSResultGroup {
    return css`
      ${commonStyle} :host {
        color: var(--primary-text-color);
        --paper-card-header-color: var(--primary-text-color);
      }
      .header {
        background-color: var(--app-header-background-color);
        color: var(--app-header-text-color, white);
        border-bottom: var(--app-header-border-bottom, none);
      }
      .toolbar {
        height: var(--header-height);
        display: flex;
        align-items: center;
        font-size: 20px;
        padding: 0 16px;
        font-weight: 400;
        box-sizing: border-box;
      }
      .main-title {
        margin: 0 0 0 24px;
        line-height: 20px;
        flex-grow: 1;
      }
      .layout {
        display: flex;
        gap: 24px;
        padding: 24px;
        max-width: 1360px;
        margin: 0 auto;
        box-sizing: border-box;
        align-items: flex-start;
      }
      .menu {
        flex: none;
        width: 220px;
        display: flex;
        flex-direction: column;
        gap: 4px;
        position: sticky;
        top: 16px;
      }
      .menu a {
        display: flex;
        align-items: center;
        gap: 12px;
        min-height: 44px;
        padding: 0 14px;
        border-radius: 10px;
        color: var(--primary-text-color);
        text-decoration: none;
        font-size: 14px;
        --mdc-icon-size: 20px;
      }
      .menu a ha-icon {
        color: var(--secondary-text-color);
      }
      .menu a:hover {
        background: var(--secondary-background-color);
      }
      .menu a.active {
        background: rgba(var(--rgb-primary-color, 11, 107, 184), 0.12);
        color: var(--primary-color);
        font-weight: 600;
      }
      .menu a.active ha-icon {
        color: var(--primary-color);
      }
      .menu a:focus-visible {
        outline: 2px solid var(--primary-color);
        outline-offset: 2px;
      }
      .view {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 16px;
        padding-bottom: 24px;
      }
      /* Pages not yet redesigned keep their single column */
      .view > :not(allarme-view-overview):not(allarme-view-log):not(allarme-view-general):not(allarme-view-sensors) {
        max-width: 720px;
        width: 100%;
      }
      @media (max-width: 870px) {
        .layout {
          flex-direction: column;
          padding: 12px;
          gap: 12px;
        }
        .menu {
          position: static;
          width: 100%;
          flex-direction: row;
          overflow-x: auto;
          gap: 6px;
          scrollbar-width: none;
        }
        .menu a {
          flex: none;
          white-space: nowrap;
        }
      }
      .version {
        font-size: 14px;
        color: var(--primary-text-color);
      }
    `;
  }
}
