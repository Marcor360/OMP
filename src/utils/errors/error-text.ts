import { getActiveLocale } from '@/src/i18n/active-locale';
import { interpolate } from '@/src/i18n/interpolate';
import { normalizeCode } from '@/src/lib/firebase/errors';
import { ERROR_CATALOG, type ErrorCode, type ErrorDefinition } from '@/src/utils/errors/error-catalog';

type ErrorValues = Record<string, string>;

export interface ErrorMatch {
  code: ErrorCode;
  values: ErrorValues;
}

const PLACEHOLDER = /\{(\w+)\}/g;
const DEFAULT_CODE: ErrorCode = 'SIS-001';
const DEFAULT_AUTH_CODE: ErrorCode = 'AUT-005';
const MISSING_INDEX_CODE: ErrorCode = 'SIS-013';

const entries = Object.entries(ERROR_CATALOG) as [ErrorCode, ErrorDefinition][];

const isSpanish = (): boolean => getActiveLocale().startsWith('es');

const ACCENTS: Record<string, string> = { á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u' };
const ACCENT_INSENSITIVE: Record<string, string> = { a: '[aá]', e: '[eé]', i: '[ií]', o: '[oó]', u: '[uú]' };

/** Functions y la app mezclan mensajes con y sin acentos; se comparan sin distinguirlos. */
const fold = (value: string): string => value.toLowerCase().replace(/[áéíóú]/g, (letter) => ACCENTS[letter]);

const toPattern = (template: string): { regex: RegExp; keys: string[] } => {
  const keys = Array.from(template.matchAll(PLACEHOLDER), ([, key]) => key);
  const source = template
    .split(/\{\w+\}/)
    .map((part) =>
      fold(part)
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        .replace(/[aeiou]/g, (vowel) => ACCENT_INSENSITIVE[vowel])
    )
    .join('(.+?)');
  return { regex: new RegExp(`^${source}$`, 'i'), keys };
};

const literalLength = (template: string): number => template.replace(PLACEHOLDER, '').length;

const templates = entries.flatMap(([code, { match = [] }]) => match.map((template) => ({ code, template })));
const exactMatches = new Map(
  templates.filter(({ template }) => !template.includes('{')).map(({ code, template }) => [fold(template), code])
);
// Las plantillas más específicas se prueban primero.
const patternMatches = templates
  .filter(({ template }) => template.includes('{'))
  .sort((a, b) => literalLength(b.template) - literalLength(a.template))
  .map(({ code, template }) => ({ code, ...toPattern(template) }));

const catalogCodeByCode = new Map(
  entries.flatMap(([code, { codes = [] }]) => codes.map((sourceCode) => [sourceCode, code] as const))
);

/** Busca un mensaje de la app o de Cloud Functions en el catálogo. */
export const matchErrorMessage = (message: string): ErrorMatch | undefined => {
  const exact = exactMatches.get(fold(message));
  if (exact) return { code: exact, values: {} };

  for (const { code, regex, keys } of patternMatches) {
    const result = regex.exec(message);
    if (result) return { code, values: Object.fromEntries(keys.map((key, index) => [key, result[index + 1]])) };
  }
  return undefined;
};

const withCode = (text: string, code: ErrorCode): string => `${text} (${isSpanish() ? 'Código' : 'Code'} ${code})`;

/** Texto localizado de un código: causa, solución y código para reportarlo. */
export const getErrorText = (code: ErrorCode, values: ErrorValues = {}): string => {
  const { cause, fix } = ERROR_CATALOG[code][isSpanish() ? 'es' : 'en'];
  return withCode(interpolate(`${cause} ${fix}`, values), code);
};

/** firebase-js puede envolver el mensaje como "Firebase: <mensaje> (functions/codigo)." o "<mensaje> [403]". */
const unwrapMessage = (message: unknown): string =>
  typeof message === 'string'
    ? message
        .trim()
        .replace(/^Firebase:\s*/i, '')
        .replace(/\s*\((?:auth|firestore|functions)\/[a-z-]+\)\.?$/i, '')
        .replace(/\s*\[\d{3}\]$/, '')
        .trim()
    : '';

const resolveCatalogCode = (sourceCode: string, message: string): ErrorCode | undefined => {
  if (sourceCode.startsWith('auth/')) return catalogCodeByCode.get(sourceCode) ?? DEFAULT_AUTH_CODE;
  const normalizedCode = normalizeCode(sourceCode);
  if (normalizedCode === 'failed-precondition' && message.includes('requires an index')) return MISSING_INDEX_CODE;
  return catalogCodeByCode.get(normalizedCode);
};

/** Mensaje de Functions más nuevo que esta versión de la app: en español se conserva porque trae la causa. */
const isServerDetail = (code: string, message: string): boolean =>
  isSpanish() &&
  code.startsWith('functions/') &&
  !['internal', normalizeCode(code), normalizeCode(code).replace(/-/g, ' ')].includes(message.toLowerCase());

const isRuntimeError = (error: unknown): boolean =>
  error instanceof TypeError || error instanceof ReferenceError || error instanceof SyntaxError || error instanceof RangeError;

/** Convierte cualquier error en un texto claro, en el idioma activo y con código identificable. */
export const describeError = (error: unknown): string => {
  const { code, message: rawMessage } = (error ?? {}) as { code?: unknown; message?: unknown };
  const message = unwrapMessage(rawMessage);
  const lines = message.split('\n').filter(Boolean);
  const matches = lines.map(matchErrorMessage);

  if (matches.some(Boolean)) {
    const texts = matches.map((match, index) => (match ? getErrorText(match.code, match.values) : lines[index]));
    return Array.from(new Set(texts)).join('\n');
  }

  const catalogCode = typeof code === 'string' ? resolveCatalogCode(code, message) : undefined;
  if (catalogCode) {
    return message && isServerDetail(String(code), message) ? withCode(message, catalogCode) : getErrorText(catalogCode);
  }

  // Los errores propios sin código ya traen un texto traducido con t().
  if (message && !code && !isRuntimeError(error)) return message;

  return getErrorText(DEFAULT_CODE);
};
