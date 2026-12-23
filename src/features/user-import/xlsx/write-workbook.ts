import { strToU8, zipSync } from 'fflate';

/** Relleno de encabezado por grupo de columnas. */
export const headerColors = ['1F4E79', '6B4C9A', '2E7D5B', 'B45F06', '9C2F4B'] as const;

const FIXED_STYLES = { plain: 0, title: 1, text: 2, locked: 3, editable: 4 } as const;
export type CellStyle = keyof typeof FIXED_STYLES | `header${number}`;

export interface SheetCell {
  text: string;
  style?: CellStyle;
}

export interface SheetDropdown {
  /** Columna, desde 0. */
  column: number;
  /** Rango con las opciones, como `Listas!$A$1:$A$3`. */
  source: string;
}

export interface Sheet {
  name: string;
  rows: SheetCell[][];
  widths: number[];
  /** Filas visibles de encabezado incluidas las ocultas; se congelan al desplazarse. */
  frozenRows?: number;
  frozenColumns?: number;
  hiddenFirstRow?: boolean;
  /** Protege las celdas con estilo bloqueado. Evita accidentes; quien valida es el servidor. */
  isProtected?: boolean;
  dropdowns?: SheetDropdown[];
  visibility?: 'visible' | 'hidden' | 'veryHidden';
}

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const RELATIONSHIPS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006';

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escapeXml = (text: string): string =>
  // XML 1.0 no admite caracteres de control.
   
  text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/[&<>"]/g, (character) => ESCAPES[character]);

/** 0 -> A, 26 -> AA. */
export const columnName = (index: number): string =>
  (index >= 26 ? columnName(Math.floor(index / 26) - 1) : '') + String.fromCharCode(65 + (index % 26));

const styleIndex = (style: CellStyle = 'plain'): number =>
  style in FIXED_STYLES
    ? FIXED_STYLES[style as keyof typeof FIXED_STYLES]
    : Object.keys(FIXED_STYLES).length + Number(style.slice('header'.length));

const stylesXml = (): string => {
  const wrap = '<alignment vertical="center" wrapText="1"/>';
  const fills = ['F1F3F5', ...headerColors]
    .map((color) => `<fill><patternFill patternType="solid"><fgColor rgb="FF${color}"/><bgColor indexed="64"/></patternFill></fill>`);
  const edge = (side: string) => `<${side} style="thin"><color rgb="FFD0D5DD"/></${side}>`;
  const formats = [
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>',
    '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>',
    `<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1">${wrap}</xf>`,
    '<xf numFmtId="49" fontId="3" fillId="2" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>',
    '<xf numFmtId="49" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyProtection="1"><protection locked="0"/></xf>',
    ...headerColors.map((_color, index) =>
      `<xf numFmtId="0" fontId="2" fillId="${index + 3}" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">${wrap}</xf>`),
  ];
  const font = (extra = '', color = 'FF1F2937', size = 11) => `<font>${extra}<sz val="${size}"/><color rgb="${color}"/><name val="Calibri"/></font>`;
  return `${XML}<styleSheet xmlns="${MAIN}">`
    + `<fonts count="4">${font()}${font('<b/>', 'FF1F4E79', 16)}${font('<b/>', 'FFFFFFFF')}${font('', 'FF667085', 9)}</fonts>`
    + `<fills count="${fills.length + 2}"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fills.join('')}</fills>`
    + `<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${['left', 'right', 'top', 'bottom'].map(edge).join('')}<diagonal/></border></borders>`
    + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
    + `<cellXfs count="${formats.length}">${formats.join('')}</cellXfs>`
    + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
};

const cellXml = ({ text, style }: SheetCell, column: number, row: number): string => {
  const start = `<c r="${columnName(column)}${row}" s="${styleIndex(style)}"`;
  // Siempre texto: un nombre que empiece con "=" no puede ejecutarse como formula.
  return text ? `${start} t="inlineStr"><is><t xml:space="preserve">${escapeXml(text)}</t></is></c>` : `${start}/>`;
};

const paneXml = ({ frozenRows = 0, frozenColumns = 0 }: Sheet): string => {
  if (!frozenRows && !frozenColumns) return '';
  const corner = `${columnName(frozenColumns)}${frozenRows + 1}`;
  return `<pane xSplit="${frozenColumns}" ySplit="${frozenRows}" topLeftCell="${corner}" activePane="bottomRight" state="frozen"/>`
    + `<selection pane="bottomRight" activeCell="${corner}" sqref="${corner}"/>`;
};

const dropdownsXml = ({ dropdowns = [], frozenRows = 0, rows }: Sheet): string => {
  if (dropdowns.length === 0) return '';
  const validations = dropdowns.map(({ column, source }) =>
    `<dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="${columnName(column)}${frozenRows + 1}:${columnName(column)}${rows.length}">`
    + `<formula1>${escapeXml(source)}</formula1></dataValidation>`);
  return `<dataValidations count="${validations.length}">${validations.join('')}</dataValidations>`;
};

const sheetXml = (sheet: Sheet, isActive: boolean): string => {
  const rows = sheet.rows.map((cells, index) => {
    const hidden = index === 0 && sheet.hiddenFirstRow ? ' hidden="1"' : '';
    return `<row r="${index + 1}"${hidden}>${cells.map((cell, column) => cellXml(cell, column, index + 1)).join('')}</row>`;
  });
  const columns = sheet.widths.map((width, index) => `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`);
  return `${XML}<worksheet xmlns="${MAIN}">`
    + `<sheetViews><sheetView${isActive ? ' tabSelected="1"' : ''} workbookViewId="0">${paneXml(sheet)}</sheetView></sheetViews>`
    + `<cols>${columns.join('')}</cols><sheetData>${rows.join('')}</sheetData>`
    + (sheet.isProtected ? '<sheetProtection sheet="1" objects="1" scenarios="1" formatColumns="0" formatRows="0"/>' : '')
    + `${dropdownsXml(sheet)}</worksheet>`;
};

/** Escribe un .xlsx con lo que necesita la plantilla: textos, listas, celdas bloqueadas y hojas ocultas. */
export const writeWorkbook = (sheets: Sheet[]): Uint8Array<ArrayBuffer> => {
  const path = (index: number) => `worksheets/sheet${index + 1}.xml`;
  const active = Math.max(0, sheets.findIndex(({ visibility = 'visible' }) => visibility === 'visible'));
  const contentType = (part: string, type: string) =>
    `<Override PartName="/xl/${part}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.${type}+xml"/>`;
  const relationship = (id: string, type: string, target: string) =>
    `<Relationship Id="${id}" Type="${RELATIONSHIPS}/${type}" Target="${target}"/>`;

  const files: Record<string, string> = {
    '[Content_Types].xml': `${XML}<Types xmlns="${PACKAGE}/content-types">`
      + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
      + `${contentType('workbook.xml', 'sheet.main')}${contentType('styles.xml', 'styles')}`
      + `${sheets.map((_sheet, index) => contentType(path(index), 'worksheet')).join('')}</Types>`,
    '_rels/.rels': `${XML}<Relationships xmlns="${PACKAGE}/relationships">${relationship('rId1', 'officeDocument', 'xl/workbook.xml')}</Relationships>`,
    'xl/workbook.xml': `${XML}<workbook xmlns="${MAIN}" xmlns:r="${RELATIONSHIPS}"><bookViews><workbookView activeTab="${active}"/></bookViews><sheets>`
      + sheets.map(({ name, visibility = 'visible' }, index) =>
        `<sheet name="${escapeXml(name)}" sheetId="${index + 1}" state="${visibility}" r:id="rId${index + 1}"/>`).join('')
      + '</sheets></workbook>',
    'xl/_rels/workbook.xml.rels': `${XML}<Relationships xmlns="${PACKAGE}/relationships">`
      + sheets.map((_sheet, index) => relationship(`rId${index + 1}`, 'worksheet', path(index))).join('')
      + `${relationship(`rId${sheets.length + 1}`, 'styles', 'styles.xml')}</Relationships>`,
    'xl/styles.xml': stylesXml(),
    ...Object.fromEntries(sheets.map((sheet, index) => [`xl/${path(index)}`, sheetXml(sheet, index === active)])),
  };
  return zipSync(Object.fromEntries(Object.entries(files).map(([name, text]) => [name, strToU8(text)])));
};
