/** HTML ya escapado; solo lo produce la plantilla `html`. */
export type SafeHtml = { readonly markup: string };
type HtmlValue = SafeHtml | string | number | false | null | undefined | readonly HtmlValue[];

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

const toMarkup = (value: HtmlValue): string => {
  if (value === false || value === null || value === undefined) return '';
  if (typeof value === 'string') return value.replace(/[&<>"']/g, (character) => ENTITIES[character]);
  if (typeof value === 'number') return String(value);
  if ('markup' in value) return value.markup;
  return value.map(toMarkup).join('');
};

/** Plantilla que escapa cada valor: un nombre nunca puede insertar etiquetas. */
export const html = (parts: TemplateStringsArray, ...values: readonly HtmlValue[]): SafeHtml => ({
  markup: parts.reduce((markup, part, index) => markup + toMarkup(values[index - 1]) + part),
});
