/** @jest-environment ./jest.dom-parser-environment.js */
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

import type { UserImportRow, UserImportTemplate } from '@/functions/src/shared/user-import';
import { buildUserTemplate } from '@/src/features/user-import/build-template';
import { parseUserTemplate } from '@/src/features/user-import/parse-template';
import { formatImportValue, type Translate } from '@/src/features/user-import/template-columns';
import { readWorkbook } from '@/src/features/user-import/xlsx/read-workbook';
import { columnName, writeWorkbook } from '@/src/features/user-import/xlsx/write-workbook';
import { translate } from '@/src/i18n/translate';

const es: Translate = (key, vars) => translate('es', key, vars);
const en: Translate = (key, vars) => translate('en', key, vars);
const SHEET = 'xl/worksheets/sheet1.xml';
const REFERENCE = 'xl/worksheets/sheet4.xml';

const row = (values: Partial<UserImportRow> = {}): UserImportRow => ({
  status: 'active', firstName: 'José', middleName: '', lastName: 'Peña & <Hijos>', secondLastName: '', phone: '0555123',
  gender: 'masculino', role: 'supervisor', appointment: 'elder', pioneer: 'regular',
  functions: ['encargado:limpieza', 'auxiliar:audio_video'], monthlyLimit: 5, once: true,
  participation: ['chairmanWeekend', 'microphone'], outgoingTalksLimit: 2, meetingPartsLimit: 31, meetingParts: ['treasures'], ...values,
});
const template: UserImportTemplate = {
  congregationId: 'c1',
  users: [
    { uid: 'uid-1', row: row() },
    { uid: 'uid-2', row: row({ firstName: 'Ana', status: 'inactive', gender: '', monthlyLimit: 31, functions: ['encargado:territorios'] }) },
  ],
};

/** Cambia celdas como lo haria el administrador en Excel. */
const editCells = (bytes: Uint8Array, values: Record<string, string>): Uint8Array => {
  const files = unzipSync(bytes);
  files[SHEET] = strToU8(Object.entries(values).reduce((xml, [reference, value]) => {
    const cell = new RegExp(`<c r="${reference}"( s="\\d+")(?:/>| t="inlineStr">.*?</c>)`);
    if (!cell.test(xml)) throw new Error(`Missing cell ${reference}`);
    return xml.replace(cell, (_match, style: string) =>
      (value ? `<c r="${reference}"${style} t="inlineStr"><is><t>${value}</t></is></c>` : `<c r="${reference}"${style}/>`));
  }, strFromU8(files[SHEET])));
  return zipSync(files);
};
const cellOf = (bytes: Uint8Array, key: string, line: number): string => {
  const keys = readWorkbook(bytes).get('Usuarios')?.get(1) ?? new Map<number, string>();
  const column = Array.from(keys).find(([, text]) => text === `omp:${key}`)?.[0];
  if (column === undefined) throw new Error(`Missing column ${key}`);
  return `${columnName(column)}${line}`;
};

describe('user template', () => {
  const file = buildUserTemplate(template, es);

  it('reads back exactly what it wrote, ignoring the empty rows', () => {
    expect(parseUserTemplate(file, 'c1')).toEqual({
      invalidItems: [],
      entries: template.users.map(({ uid, row: base }, index) => ({ line: index + 3, uid, row: base, base })),
    });
  });

  it('locks only the ID column', () => {
    const xml = strFromU8(unzipSync(file)[SHEET]);
    const styles = (line: number) => Array.from(xml.matchAll(new RegExp(`<c r="[A-Z]+${line}" s="(\\d+)"`, 'g')), ([, style]) => style);
    expect(xml).toContain('<sheetProtection sheet="1"');
    [3, 4, 5, 304].forEach((line) => {
      const [id, ...rest] = styles(line);
      expect(id).toBe('3');
      expect(new Set(rest)).toEqual(new Set(['4']));
    });
  });

  it('reads edits, new people and labels in another language', () => {
    const edited = editCells(file, {
      [cellOf(file, 'status', 3)]: 'eliminar',
      [cellOf(file, 'monthlyLimit', 4)]: '7',
      [cellOf(file, 'outgoingTalksLimit', 4)]: '',
      [cellOf(file, 'meetingPartsLimit', 4)]: '3',
      [cellOf(file, 'role', 4)]: 'Administrator',
      [cellOf(file, 'firstName', 9)]: ' Rut ',
      [cellOf(file, 'password', 9)]: '012345',
      [cellOf(file, 'participation.cleaning', 9)]: 'si',
      [cellOf(file, 'functions.0', 9)]: 'Auxiliar de Predicacion',
    });
    const { entries, invalidItems } = parseUserTemplate(edited, 'c1');
    expect(invalidItems).toEqual([]);
    expect(entries.map(({ line }) => line)).toEqual([3, 4, 9]);
    expect(entries[0].row).toEqual({ ...template.users[0].row, status: 'delete' });
    expect(entries[1].row).toEqual({ ...template.users[1].row, monthlyLimit: 7, outgoingTalksLimit: 31, meetingPartsLimit: 3, role: 'admin' });
    expect(entries[2]).toMatchObject({
      password: '012345',
      row: { status: 'active', role: 'user', firstName: 'Rut', participation: ['cleaning'], functions: ['auxiliar:predicacion'] },
    });
    expect(entries[2]).not.toHaveProperty('uid');
  });

  it('accepts a template downloaded in English', () => {
    expect(parseUserTemplate(buildUserTemplate(template, en), 'c1').entries.map((entry) => entry.row)).toEqual(template.users.map((user) => user.row));
  });

  it('points at the cells it cannot understand', () => {
    const edited = editCells(file, {
      [cellOf(file, 'status', 3)]: '', [cellOf(file, 'gender', 3)]: 'X', [cellOf(file, 'monthlyLimit', 3)]: '40',
      [cellOf(file, 'meetingPartsLimit', 3)]: 'muchas',
    });
    expect(parseUserTemplate(edited, 'c1').invalidItems).toEqual([expect.objectContaining({
      line: 3,
      errors: [
        { code: 'required', field: 'status' },
        { code: 'invalidValue', field: 'gender', value: 'X' },
        { code: 'invalidValue', field: 'monthlyLimit', value: '40' },
        { code: 'invalidValue', field: 'meetingPartsLimit', value: 'muchas' },
      ],
    })]);
  });

  it('works without the reference sheet', () => {
    const files = unzipSync(file);
    files[REFERENCE] = strToU8('<worksheet><sheetData/></worksheet>');
    const [entry] = parseUserTemplate(zipSync(files), 'c1').entries;
    expect(entry).toEqual({ line: 3, uid: 'uid-1', row: template.users[0].row });
  });

  it('rejects other files, other congregations and other versions', () => {
    expect(() => parseUserTemplate(strToU8('hola'), 'c1')).toThrow('No se pudo leer el archivo');
    expect(() => parseUserTemplate(writeWorkbook([{ name: 'Otra', rows: [[{ text: 'x' }]], widths: [10] }]), 'c1')).toThrow('no es la plantilla');
    expect(() => parseUserTemplate(file, 'c2')).toThrow('otra congregación');
    const files = unzipSync(file);
    files[REFERENCE] = strToU8(strFromU8(files[REFERENCE]).replace('>1</t>', '>9</t>'));
    expect(() => parseUserTemplate(zipSync(files), 'c1')).toThrow('otra versión');
  });
});

describe('workbook reader', () => {
  it('understands shared strings, rich text, numbers and other prefixes', () => {
    const files = unzipSync(writeWorkbook([{ name: 'Hoja', rows: [[{ text: '' }]], widths: [10] }]));
    files['xl/sharedStrings.xml'] = strToU8('<sst><si><t>Uno</t></si><si><r><t>Do</t></r><r><t>s</t></r><rPh><t>no</t></rPh></si></sst>');
    files[SHEET] = strToU8('<x:worksheet xmlns:x="m"><x:sheetData><x:row r="2">'
      + '<x:c r="A2" t="s"><x:v>0</x:v></x:c><x:c r="C2" t="s"><x:v>1</x:v></x:c><x:c r="AA2"><x:v>5.512345678E9</x:v></x:c>'
      + '<x:c r="AB2" t="e"><x:v>#REF!</x:v></x:c><x:c r="AC2" t="str"><x:v>f</x:v></x:c></x:row></x:sheetData></x:worksheet>');
    expect(Array.from(readWorkbook(zipSync(files)).get('Hoja')?.get(2) ?? [])).toEqual([[0, 'Uno'], [2, 'Dos'], [26, '5512345678'], [28, 'f']]);
  });

  it('writes a name that looks like a formula as plain text', () => {
    const xml = strFromU8(unzipSync(writeWorkbook([{ name: 'Hoja', rows: [[{ text: '=1+1' }]], widths: [10] }]))[SHEET]);
    expect(xml).toContain('t="inlineStr"><is><t xml:space="preserve">=1+1</t>');
    expect(xml).not.toContain('<f>');
  });
});

it('describes values for the review', () => {
  expect(formatImportValue('functions', ['encargado:limpieza', 'coordinador:'], es)).toBe('Encargado de Limpieza, Coordinador');
  expect(formatImportValue('monthlyLimit', 31, es)).toBe('Siempre');
  expect(formatImportValue('phone', '', es)).toBe('vacío');
  expect(formatImportValue('once', true, en)).toBe('Yes');
});
