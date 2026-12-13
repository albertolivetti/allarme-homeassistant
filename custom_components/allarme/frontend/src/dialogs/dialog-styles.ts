import { css } from 'lit';

// Shared look of Allarme's dialogs: fields with label and hint, 44px buttons, danger action on the left.
export const allarmeDialogStyles = css`
  ha-dialog {
    --mdc-dialog-min-width: min(480px, calc(100vw - 32px));
    --mdc-dialog-max-width: 600px;
    --mdc-dialog-heading-ink-color: var(--primary-text-color);
    --mdc-dialog-content-ink-color: var(--primary-text-color);
  }
  .body {
    display: flex;
    flex-direction: column;
    gap: 18px;
    color: var(--primary-text-color);
  }
  .text {
    margin: 0;
    font-size: 15px;
    line-height: 1.5;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .label {
    font-size: 15px;
    font-weight: 600;
  }
  .hint {
    font-size: 13px;
    color: var(--secondary-text-color);
  }
  .note {
    font-size: 13px;
    color: var(--warning-color, #b45309);
  }
  ha-input {
    display: block;
    width: 100%;
  }
  select.select {
    min-height: 44px;
    width: 100%;
    padding: 0 10px;
    border-radius: 8px;
    border: 1px solid var(--divider-color);
    background: var(--secondary-background-color);
    color: var(--primary-text-color);
    font: inherit;
    cursor: pointer;
  }
  select.select:focus-visible,
  .btn:focus-visible,
  .chip:focus-visible,
  .seg button:focus-visible,
  .item:focus-visible {
    outline: 2px solid var(--primary-color);
    outline-offset: 2px;
  }
  .chips {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }
  .chip {
    min-height: 44px;
    padding: 0 14px;
    border-radius: 999px;
    border: 1px solid var(--divider-color);
    background: var(--card-background-color);
    color: var(--primary-text-color);
    font: inherit;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    --mdc-icon-size: 18px;
  }
  .chip.sel {
    background: var(--primary-color);
    border-color: var(--primary-color);
    color: var(--text-primary-color, #fff);
  }
  .seg {
    display: inline-flex;
    flex-wrap: wrap;
    border: 1px solid var(--divider-color);
    border-radius: 10px;
    overflow: hidden;
    align-self: flex-start;
  }
  .seg button {
    min-height: 44px;
    min-width: 48px;
    padding: 0 14px;
    border: none;
    background: var(--card-background-color);
    color: var(--primary-text-color);
    font: inherit;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
  }
  .seg button + button {
    border-left: 1px solid var(--divider-color);
  }
  .seg button.sel {
    background: var(--primary-color);
    color: var(--text-primary-color, #fff);
  }
  .actions {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
    align-items: center;
    width: 100%;
  }
  .grow {
    flex: 1;
  }
  .btn {
    min-height: 44px;
    padding: 0 18px;
    border-radius: 10px;
    font: inherit;
    font-size: 14px;
    font-weight: 600;
    border: 1px solid var(--divider-color);
    background: var(--card-background-color);
    color: var(--primary-text-color);
    cursor: pointer;
  }
  .btn.primary {
    border-color: var(--primary-color);
    background: var(--primary-color);
    color: var(--text-primary-color, #fff);
  }
  .btn.danger {
    background: transparent;
    border-color: var(--error-color, #b3261e);
    color: var(--error-color, #b3261e);
  }
  .btn.danger.solid {
    background: var(--error-color, #b3261e);
    color: #fff;
  }
  .btn:disabled {
    opacity: 0.45;
    cursor: default;
  }
`;
