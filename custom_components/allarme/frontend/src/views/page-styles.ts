import { css } from 'lit';

// Shared layout of the redesigned pages (on top of overviewStyles): heading, buttons, filter chips, lists.
export const pageStyles = css`
  .page {
    display: flex;
    flex-direction: column;
    gap: 20px;
    min-width: 0;
  }
  /* Long entity IDs and names wrap instead of widening the page on phones. */
  .page .small,
  .page .muted,
  .page .name,
  .page a.row-name {
    overflow-wrap: anywhere;
  }
  .narrow-page {
    max-width: 720px;
  }
  .page-head {
    display: flex;
    align-items: flex-end;
    gap: 16px;
    flex-wrap: wrap;
  }
  /* Title and description keep a readable width: the buttons go below them when there is no room. */
  .page-head > .grow {
    flex: 1 1 280px;
  }
  h1 {
    margin: 0;
    font-size: 26px;
    font-weight: 700;
  }
  .page-head p {
    margin: 6px 0 0;
    font-size: 15px;
  }
  .btn.primary {
    background: var(--primary-color);
    color: var(--text-primary-color, #fff);
  }
  .chips {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }
  .chip {
    min-height: 44px;
    padding: 0 16px;
    border-radius: 999px;
    border: 1px solid var(--divider-color);
    background: var(--card-background-color);
    color: var(--primary-text-color);
    font-size: 14px;
    font-weight: 600;
  }
  .chip.sel {
    background: var(--primary-text-color);
    color: var(--card-background-color);
    border-color: var(--primary-text-color);
  }
  .card-head {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
  }
  .card-head h2 {
    margin: 0;
  }
  .list {
    display: flex;
    flex-direction: column;
    margin-top: 8px;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 10px 0;
    border-top: 1px solid var(--divider-color);
    min-height: 44px;
  }
  .row-icon {
    width: 40px;
    height: 40px;
    border-radius: 12px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex: none;
    background: var(--secondary-background-color);
    color: var(--secondary-text-color);
    --mdc-icon-size: 22px;
  }
  .row-icon.warn {
    background: var(--al-warn-bg);
    color: var(--al-warn-fg);
  }
  a.row-name {
    font-size: 15px;
    font-weight: 600;
    color: var(--primary-text-color);
    text-decoration: none;
    display: inline-block;
    padding: 2px 0;
  }
  a.row-name:hover {
    color: var(--primary-color);
    text-decoration: underline;
  }
  .row.off a.row-name,
  .row.off .row-icon,
  .row.off .row-sub {
    opacity: 0.6;
  }
  .empty {
    padding: 14px 0;
    border-top: 1px solid var(--divider-color);
  }
  .segmented {
    display: inline-flex;
    border: 1px solid var(--divider-color);
    border-radius: 10px;
    overflow: hidden;
  }
  .segmented button {
    min-height: 44px;
    padding: 0 16px;
    border: none;
    background: var(--card-background-color);
    color: var(--primary-text-color);
    font-size: 14px;
    font-weight: 600;
  }
  .segmented button + button {
    border-left: 1px solid var(--divider-color);
  }
  .segmented button.sel {
    background: var(--primary-color);
    color: var(--text-primary-color, #fff);
  }
`;
