import { strFromU8, unzipSync } from 'fflate';

/** Celdas con texto por numero de fila (desde 1) y columna (desde 0). */
export type SheetRows = Map<number, Map<number, string>>;

/** Un .xlsx pequeño puede descomprimirse en gigas; la plantilla ocupa menos de 2 MB. */
const MAX_UNZIPPED_BYTES = 30 * 1024 * 1024;
const NEEDED_FILES = /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/;

const elements = (parent: Document | Element, name: string): Element[] =>
  Array.from(parent.getElementsByTagNameNS('*', name));

const parseXml = (bytes: Uint8Array | undefined): Document => {
  if (!bytes) throw new Error('Workbook part missing');
  const document = new DOMParser().parseFromString(strFromU8(bytes), 'application/xml');
  if (elements(document, 'parsererror').length > 0) throw new Error('Workbook part malformed');
  return document;
};

/** Une los tramos con formato distinto y omite las guias foneticas. */
const readRichText = (element: Element): string =>
  elements(element, 't')
    .filter((text) => text.parentElement?.localName !== 'rPh')
    .map((text) => text.textContent ?? '')
    .join('');

const columnIndex = (reference: string): number =>
  Array.from(reference.replace(/\d+$/, '')).reduce((index, letter) => index * 26 + letter.charCodeAt(0) - 64, 0) - 1;

const readCell = (cell: Element, sharedStrings: string[]): string => {
  const type = cell.getAttribute('t');
  if (type === 'inlineStr') return readRichText(cell);
  const value = elements(cell, 'v')[0]?.textContent ?? '';
  if (type === 's') return sharedStrings[Number(value)] ?? '';
  if (type === 'e') return '';
  // Un telefono escrito como numero puede venir en notacion cientifica.
  return !type || type === 'n' ? String(value === '' ? '' : Number(value)) : value;
};

const readSheet = (document: Document, sharedStrings: string[]): SheetRows => {
  const rows: SheetRows = new Map();
  elements(document, 'row').forEach((row, position) => {
    const cells = new Map<number, string>();
    elements(row, 'c').forEach((cell, index) => {
      const reference = cell.getAttribute('r');
      const text = readCell(cell, sharedStrings).trim();
      if (text) cells.set(reference ? columnIndex(reference) : index, text);
    });
    if (cells.size > 0) rows.set(Number(row.getAttribute('r') ?? position + 1), cells);
  });
  return rows;
};

const unzipWorkbook = (bytes: Uint8Array): Record<string, Uint8Array> => {
  let total = 0;
  return unzipSync(bytes, {
    filter: ({ name, originalSize }) => {
      if (!NEEDED_FILES.test(name)) return false;
      total += originalSize;
      if (total > MAX_UNZIPPED_BYTES) throw new Error('Workbook too large');
      return true;
    },
  });
};

/** Lee los textos de todas las hojas de un .xlsx guardado por Excel, Google Sheets o LibreOffice. */
export const readWorkbook = (bytes: Uint8Array): Map<string, SheetRows> => {
  const files = unzipWorkbook(bytes);
  const targets = new Map(elements(parseXml(files['xl/_rels/workbook.xml.rels']), 'Relationship').map((relationship) =>
    [relationship.getAttribute('Id'), relationship.getAttribute('Target') ?? '']));
  const sharedStrings = files['xl/sharedStrings.xml']
    ? elements(parseXml(files['xl/sharedStrings.xml']), 'si').map(readRichText)
    : [];

  return new Map(elements(parseXml(files['xl/workbook.xml']), 'sheet').map((sheet) => {
    const id = Array.from(sheet.attributes).find(({ localName, prefix }) => localName === 'id' && prefix)?.value ?? '';
    const target = targets.get(id) ?? '';
    const path = target.startsWith('/') ? target.slice(1) : `xl/${target}`;
    return [sheet.getAttribute('name') ?? '', readSheet(parseXml(files[path]), sharedStrings)];
  }));
};
