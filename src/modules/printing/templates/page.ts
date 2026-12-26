import { renderIcon, type PrintIcon } from '@/src/modules/printing/templates/icons';
import type { DatedPrintContext, PrintContext, PrintListKey } from '@/src/modules/printing/types/printing.types';
import type { FittedSize } from '@/src/modules/printing/utils/fit-page';
import { html, type SafeHtml } from '@/src/modules/printing/utils/safe-html';

/** Cada hoja tiene su color para distinguirla en el tablero; el tinte claro gasta poca tinta. */
const THEMES: Record<PrintListKey, { icon: PrintIcon; accent: string; tint: string; line: string }> = {
  attendants: { icon: 'calendar', accent: '#3d3a9e', tint: '#f0f0fa', line: '#c9c8e8' },
  midweek: { icon: 'book', accent: '#7a2e5c', tint: '#f9f0f5', line: '#e3c8d7' },
  cleaning: { icon: 'sparkle', accent: '#0f6650', tint: '#ebf6f2', line: '#bcdcd1' },
  preachingGroups: { icon: 'people', accent: '#8f4519', tint: '#fbf2eb', line: '#e8cdb9' },
  orgChart: { icon: 'chart', accent: '#1f4468', tint: '#eef3f8', line: '#c3d3e2' },
};

const STYLES: SafeHtml = html`
  @page { size: letter; margin: 11mm 12mm; }
  * { box-sizing: border-box; }
  body {
    margin: 0; color: #1f2430; line-height: 1.22; font-size: var(--size);
    font-family: -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  h1, h2, h3, p { margin: 0; font-size: 1em; }
  .icon {
    width: 1.15em; height: 1.15em; flex: none; vertical-align: -0.2em;
    fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round;
  }
  .muted { color: #5b6270; }
  .label { color: #5b6270; font-size: 0.78em; }

  header { display: flex; align-items: center; gap: 11pt; margin-bottom: 10pt; }
  .emblem {
    display: flex; align-items: center; justify-content: center; width: 40pt; height: 40pt; flex: none;
    border-radius: 10pt; background: var(--accent); color: #fff; font-size: 21pt;
  }
  .emblem .icon { vertical-align: 0; }
  .heading { flex: 1; min-width: 0; }
  h1 { font-size: 18pt; line-height: 1.1; letter-spacing: -0.2pt; }
  .subtitle { display: flex; align-items: center; justify-content: space-between; gap: 10pt; margin-top: 2pt; min-height: 19pt; }
  .congregation { color: #5b6270; font-size: 11.5pt; }
  .period {
    flex: none; padding: 2pt 10pt; border-radius: 20pt; background: var(--tint); color: var(--accent);
    font-size: 12pt; font-weight: 700;
  }

  table { width: 100%; border-collapse: separate; border-spacing: 0; table-layout: fixed; }
  thead { display: table-header-group; }
  tr { break-inside: avoid; page-break-inside: avoid; }
  th {
    padding: 4pt 6pt; text-align: start; vertical-align: middle; background: var(--accent); color: #fff;
    font-size: 9pt; font-weight: 700; white-space: nowrap;
  }
  th:first-child { border-start-start-radius: 6pt; border-end-start-radius: 6pt; }
  th:last-child { border-start-end-radius: 6pt; border-end-end-radius: 6pt; }
  td { padding: var(--padding) 6pt; vertical-align: middle; border-bottom: 0.6pt solid var(--line); overflow-wrap: break-word; }
  .weekend td { background: var(--tint); }
  .day { display: flex; white-space: nowrap; align-items: center; gap: 5pt; }
  .day b { width: 1.2em; flex: none; color: var(--accent); font-size: 1.7em; line-height: 1; text-align: end; }
  .day span { font-size: 0.82em; line-height: 1.15; }
  .day span strong { display: block; }
  .month { break-after: avoid; page-break-after: avoid; }
  .month td {
    padding: 0.55em 6pt 0.2em; color: var(--accent); font-size: 1.2em; font-weight: 800; line-height: 1.1;
    border-bottom: 1.2pt solid var(--accent);
  }
  .event td { background: #fff; }
  .event div {
    display: flex; align-items: center; justify-content: center; gap: 8pt; padding: 0.3em 8pt;
    border: 1pt dashed var(--accent); border-radius: 6pt; color: var(--accent); font-weight: 700;
  }
  .none { color: #9aa0ab; }
  .badge {
    display: inline-block; padding: 0.1em 0.65em; border: 0.8pt solid var(--accent); border-radius: 20pt;
    background: #fff; color: var(--accent); font-weight: 700;
  }

  .boxes { display: flex; gap: 10pt; margin-bottom: 10pt; break-inside: avoid; page-break-inside: avoid; }
  .box { flex: 1 1 0; min-width: 0; border: 0.8pt solid var(--line); border-radius: 8pt; overflow: hidden; }
  .box.empty { border-color: transparent; }
`;

type PageOptions = {
  list: PrintListKey;
  context: PrintContext | DatedPrintContext;
  size: FittedSize;
  /** Estilos que solo usa esta hoja. */
  styles?: SafeHtml;
  body: SafeHtml;
};

/** Documento completo que recibe el diálogo de impresión del navegador o del teléfono. */
export const renderPage = ({ list, context, size, styles, body }: PageOptions): string => {
  const { congregationName, language, t } = context;
  const { icon, accent, tint, line } = THEMES[list];
  const title = t(`printing.lists.${list}.title`);
  const period = 'periodLabel' in context && context.periodLabel;
  const variables = `--accent:${accent};--tint:${tint};--line:${line};--size:${size.fontSize}pt;--padding:${size.padding}pt`;

  return `<!DOCTYPE html>${html`
<html lang="${language}" dir="${language === 'ar' ? 'rtl' : 'ltr'}">
<head><meta charset="utf-8"><title>${title}${period && ` ${period}`}</title><style>${STYLES}${styles}</style></head>
<body style="${variables}">
<header>
  <div class="emblem">${renderIcon(icon)}</div>
  <div class="heading"><h1>${title}</h1>
    <div class="subtitle"><p class="congregation">${congregationName}</p>${period && html`<p class="period">${period}</p>`}</div>
  </div>
</header>
${body}
</body></html>`.markup}`;
};
