import type { DatedPrintContext, PrintContext } from '@/src/modules/printing/types/printing.types';
import { html, type SafeHtml } from '@/src/modules/printing/utils/safe-html';

const BASE_FONT_SIZE = '10.5pt';

/** Un solo acento y grises claros: se lee igual en blanco y negro y gasta poca tinta. */
const STYLES: SafeHtml = html`
  @page { size: letter; margin: 11mm 12mm; }
  * { box-sizing: border-box; }
  body {
    margin: 0; color: #1f2937; line-height: 1.22;
    font-family: -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  header {
    display: flex; justify-content: space-between; align-items: flex-end; gap: 16pt;
    padding-bottom: 5pt; margin-bottom: 7pt; border-bottom: 1.5pt solid #1e40af;
  }
  h1 { margin: 0; font-size: 15pt; line-height: 1.15; }
  h2, h3, p { margin: 0; font-size: 1em; }
  .period { color: #1e40af; font-size: 11pt; font-weight: 600; }
  .congregation { font-size: 11pt; font-weight: 600; text-align: end; }
  .muted { color: #5b6270; }
  .minutes { white-space: nowrap; }

  table { width: 100%; border-collapse: collapse; }
  thead { display: table-header-group; }
  tr { break-inside: avoid; page-break-inside: avoid; }
  th { padding: 2pt 5pt; text-align: start; color: #1e40af; font-size: 0.9em; border-bottom: 1pt solid #9ca3af; }
  td { padding: 0.14em 5pt; vertical-align: top; border-bottom: 0.5pt solid #d1d5db; }
  .date { white-space: nowrap; width: 1%; }
  .weekend td { background: #f3f4f6; }
  .month { break-after: avoid; page-break-after: avoid; }
  .month td { padding-top: 0.45em; color: #1e40af; font-weight: 700; border-bottom: 1pt solid #9ca3af; }
  .event td { font-weight: 700; border-block: 1pt solid #1e40af; }
  .event .name { text-align: center; }

  .weeks { column-count: 2; column-gap: 16pt; }
  .week { break-inside: avoid; page-break-inside: avoid; margin-bottom: 9pt; }
  .week h2 { color: #1e40af; font-size: 1.1em; border-bottom: 1pt solid #1e40af; }
  .week h3 { margin-top: 2.5pt; font-size: 0.85em; letter-spacing: 0.3pt; border-bottom: 0.5pt solid #9ca3af; }
  .part { display: flex; justify-content: space-between; gap: 8pt; padding: 0.6pt 0; }
  .part .who { flex-shrink: 0; max-width: 58%; text-align: end; font-weight: 600; }

  .boxes { display: flex; gap: 9pt; margin-bottom: 9pt; break-inside: avoid; page-break-inside: avoid; }
  .box { flex: 1 1 0; min-width: 0; padding: 5pt 7pt; border: 0.75pt solid #9ca3af; border-radius: 4pt; }
  .box.empty { border-color: transparent; }
  .box h2 { color: #1e40af; font-size: 1.1em; }
  .members { column-count: 2; column-gap: 10pt; margin: 3pt 0; padding: 3pt 0 0; list-style: none; border-top: 0.5pt solid #d1d5db; }
  .members li { break-inside: avoid; padding: 0.5pt 0; }
  .place { display: flex; gap: 4pt; margin-top: 4pt; }
  .place::after { content: ''; flex: 1; border-bottom: 0.5pt solid #6b7280; }
  .chart { text-align: center; }
  .chart .leaders { justify-content: center; }
  .chart .leaders .box { flex: 0 1 34%; border: 1.25pt solid #1e40af; }
  .chart .trunk { width: 0; height: 9pt; margin: -9pt auto 0; border-left: 1pt solid #9ca3af; }
  .chart .branches { padding-top: 9pt; border-top: 1pt solid #9ca3af; }
`;

type PageOptions = {
  title: string;
  context: PrintContext | DatedPrintContext;
  body: SafeHtml;
  fontSize?: string;
};

/** Documento completo que recibe el diálogo de impresión del navegador o del teléfono. */
export const renderPage = ({ title, context, body, fontSize = BASE_FONT_SIZE }: PageOptions): string => {
  const { congregationName, language } = context;
  const dated = 'months' in context ? context : null;
  return `<!DOCTYPE html>${html`
<html lang="${language}" dir="${language === 'ar' ? 'rtl' : 'ltr'}">
<head><meta charset="utf-8"><title>${title}${dated && ` ${dated.periodLabel}`}</title><style>${STYLES}</style></head>
<body style="font-size: ${fontSize}">
<header>
  <div><h1>${title}</h1>${dated && html`<p class="period">${dated.periodLabel}</p>`}</div>
  <p class="congregation">${congregationName}</p>
</header>
${body}
</body></html>`.markup}`;
};
