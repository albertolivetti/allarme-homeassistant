import { css } from 'lit';

// Theme variables of Home Assistant first, so light and dark themes work by themselves.
export const overviewStyles = css`
  :host {
    display: block;
    --al-ok-fg: var(--allarme-ok-color, #1d6f40);
    --al-ok-bg: var(--allarme-ok-background, rgba(29, 111, 64, 0.12));
    --al-armed-fg: var(--allarme-armed-color, #b3361a);
    --al-armed-bg: var(--allarme-armed-background, rgba(179, 54, 26, 0.12));
    --al-warn-fg: var(--allarme-warn-color, #b45309);
    --al-warn-bg: var(--allarme-warn-background, rgba(180, 83, 9, 0.12));
    --al-radius: var(--ha-card-border-radius, 16px);
    color: var(--primary-text-color);
  }
  .overview {
    display: flex;
    flex-direction: column;
    gap: 20px;
  }
  .areas {
    display: flex;
    flex-wrap: wrap;
    gap: 20px;
  }
  .card {
    background: var(--card-background-color);
    border: 1px solid var(--divider-color);
    border-radius: var(--al-radius);
    padding: 22px;
    box-sizing: border-box;
  }
  .card h2 {
    margin: 0 0 8px;
    font-size: 17px;
    font-weight: 600;
  }
  .area {
    flex: 1 1 340px;
    display: flex;
    flex-direction: column;
    gap: 18px;
    min-width: 0;
  }
  .area-head {
    display: flex;
    align-items: center;
    gap: 16px;
  }
  .grow {
    flex: 1;
    min-width: 0;
  }
  .badge {
    width: 56px;
    height: 56px;
    border-radius: 16px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex: none;
    --mdc-icon-size: 30px;
  }
  .badge.ok { background: var(--al-ok-bg); color: var(--al-ok-fg); }
  .badge.armed { background: var(--al-armed-bg); color: var(--al-armed-fg); }
  .badge.warn { background: var(--al-warn-bg); color: var(--al-warn-fg); }
  .area-state {
    font-size: 24px;
    font-weight: 700;
  }
  .area-state.ok { color: var(--al-ok-fg); }
  .area-state.armed { color: var(--al-armed-fg); }
  .area-state.warn { color: var(--al-warn-fg); }
  .muted { color: var(--secondary-text-color); }
  .small { font-size: 13px; }
  .modes {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
    gap: 10px;
  }
  button {
    font-family: inherit;
    cursor: pointer;
  }
  button:disabled {
    cursor: default;
    opacity: 0.6;
  }
  button:focus-visible, a:focus-visible {
    outline: 2px solid var(--primary-color);
    outline-offset: 2px;
  }
  .mode {
    text-align: left;
    padding: 14px;
    border-radius: 12px;
    border: 1px solid var(--divider-color);
    background: var(--secondary-background-color);
    color: var(--primary-text-color);
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-height: 72px;
  }
  .mode:hover:not(:disabled) {
    border-color: var(--primary-color);
  }
  .mode-name {
    font-size: 15px;
    font-weight: 600;
  }
  .btn {
    min-height: 44px;
    padding: 0 18px;
    border-radius: 10px;
    font-size: 14px;
    font-weight: 600;
    border: none;
  }
  .btn.outline {
    border: 1px solid var(--divider-color);
    background: var(--card-background-color);
    color: var(--primary-text-color);
  }
  .btn.warn {
    background: var(--al-warn-fg);
    color: #fff;
  }
  .btn.outline-warn {
    background: transparent;
    border: 1px solid var(--al-warn-fg);
    color: var(--al-warn-fg);
  }
  .actions {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
  }
  .all {
    background: var(--primary-text-color);
    color: var(--card-background-color);
    border-radius: var(--al-radius);
    padding: 18px 22px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    flex-wrap: wrap;
  }
  .all-title { font-size: 13px; opacity: 0.8; }
  .all-state { font-size: 20px; font-weight: 700; }
  .btn.light {
    background: var(--card-background-color);
    color: var(--primary-text-color);
  }
  .btn.outline-dark {
    background: transparent;
    color: var(--card-background-color);
    border: 1px solid currentColor;
  }
  .block {
    border-radius: 12px;
    background: var(--al-warn-bg);
    border: 1px solid var(--al-warn-fg);
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .block-title {
    font-size: 15px;
    font-weight: 600;
    color: var(--al-warn-fg);
  }
  .sensors {
    display: flex;
    flex-direction: column;
  }
  .sensor {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 0;
    border-top: 1px solid var(--divider-color);
    font-size: 14px;
  }
  .pill {
    font-size: 12px;
    font-weight: 600;
    padding: 3px 10px;
    border-radius: 999px;
    white-space: nowrap;
  }
  .pill.neutral { background: var(--secondary-background-color); color: var(--secondary-text-color); }
  .pill.warn { background: var(--al-warn-bg); color: var(--al-warn-fg); }
  .pill.active {
    background: color-mix(in srgb, var(--primary-color) 16%, transparent);
    color: var(--primary-color);
  }
  .pill.active::before,
  .pill.warn::before {
    content: '';
    display: inline-block;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: currentColor;
    margin-right: 6px;
    vertical-align: 1px;
  }
  .link {
    font-size: 14px;
    font-weight: 600;
    color: var(--primary-color);
    text-decoration: none;
    min-height: 44px;
    display: inline-flex;
    align-items: center;
  }
  ha-alert { display: block; }
`;
