import { html, type SafeHtml } from '@/src/modules/printing/utils/safe-html';

/** Filas de recuadros del mismo ancho; ninguna fila se corta entre dos páginas. */
export const renderBoxes = (boxes: readonly SafeHtml[], perRow: number): SafeHtml => {
  const rows = Array.from({ length: Math.ceil(boxes.length / perRow) }, (_, row) =>
    Array.from({ length: perRow }, (__, column) => boxes[row * perRow + column]));

  return html`${rows.map((row) => html`<div class="boxes">${row.map((box) =>
    box ? html`<section class="box">${box}</section>` : html`<div class="box empty"></div>`)}</div>`)}`;
};
