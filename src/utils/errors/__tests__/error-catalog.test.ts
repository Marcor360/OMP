import { execFileSync } from 'child_process';
import { readdirSync, readFileSync } from 'fs';
import { join, relative } from 'path';
import ts from 'typescript';

import { ERROR_CATALOG, type ErrorDefinition } from '@/src/utils/errors/error-catalog';
import { matchErrorMessage } from '@/src/utils/errors/error-text';

const ROOT = join(__dirname, '../../../..');
const ERROR_CLASSES = new Set(['HttpsError', 'AppError', 'CleaningServiceError', 'Error', 'RangeError']);

/** Fallos de programación: no llegan al usuario con su texto original. */
const DEVELOPER_MESSAGES = [
  /debe usarse dentro de/,
  /^Invalid (download filename|cache manifest)$/,
  /^Sharing unavailable$/,
  /^Expo returned no push ticket$/,
  // App Check los captura: solo aparecen en el registro del SDK.
  /^App Check (token is not a JWT|token has no expiration|attestation timed out)$/,
  // Lo captura el avance del recorrido: queda pendiente y se reintenta.
  /^Tour sync timed out$/,
  // La lectura de la plantilla de usuarios los sustituye por un texto traducido.
  /^Workbook (part missing|part malformed|too large)$/,
  /^Play Integrity is only available on Android$/,
];

const sourceFiles = (directory: string): string[] =>
  readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return ['__tests__', 'i18n'].includes(entry.name) ? [] : sourceFiles(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });

/** Valores con formato propio: sesiones en meetings-publication.ts y reuniones en planning-conflict-service.ts. */
const SAMPLE_VALUES: Record<string, string> = { label: 'Sesion 1', meetingKey: '2026-12-27:weekend' };

/** Texto de un literal, con un valor de ejemplo en cada interpolación. */
const literalText = (node: ts.Node): string | undefined => {
  if (ts.isStringLiteralLike(node)) return node.text;
  if (ts.isTemplateExpression(node)) {
    return node.head.text + node.templateSpans.map((span) => `${SAMPLE_VALUES[span.expression.getText()] ?? 'X'}${span.literal.text}`).join('');
  }
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    return (literalText(node.left) ?? 'X') + (literalText(node.right) ?? 'X');
  }
  return undefined;
};

const errorMessages = (file: string): string[] => {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  const messages: (string | undefined)[] = [];

  const visit = (node: ts.Node): void => {
    if (ts.isNewExpression(node) && ERROR_CLASSES.has(node.expression.getText())) {
      const hasCodeFirst = ['HttpsError', 'CleaningServiceError'].includes(node.expression.getText());
      const argument = node.arguments?.[hasCodeFirst ? 1 : 0];
      if (argument) messages.push(literalText(argument));
    }
    if (ts.isCallExpression(node) && node.expression.getText() === 'errors.push') {
      messages.push(...node.arguments.map(literalText));
    }
    // Mapas de mensajes, como planningErrors en functions/src/events.ts.
    if (ts.isVariableDeclaration(node) && /Errors$/.test(node.name.getText()) && node.initializer && ts.isObjectLiteralExpression(node.initializer)) {
      messages.push(...node.initializer.properties.map((property) => ts.isPropertyAssignment(property) ? literalText(property.initializer) : undefined));
    }
    ts.forEachChild(node, visit);
  };

  visit(source);
  return messages.filter((message): message is string => Boolean(message));
};

const definitions = Object.entries(ERROR_CATALOG) as [string, ErrorDefinition][];
const placeholders = (text: string): string[] => Array.from(text.matchAll(/\{(\w+)\}/g), ([, key]) => key);

it('includes every error message thrown by the app and Cloud Functions', () => {
  const found = ['src', 'functions/src'].flatMap((directory) =>
    sourceFiles(join(ROOT, directory)).flatMap((file) =>
      errorMessages(file).map((message) => ({ file: relative(ROOT, file), message }))
    )
  );
  const missing = found.filter(
    ({ message }) => !DEVELOPER_MESSAGES.some((pattern) => pattern.test(message)) && !matchErrorMessage(message)
  );

  expect(found.length).toBeGreaterThan(300);
  expect(missing).toEqual([]);
});

it('assigns each message and source code to a single entry', () => {
  const messages = definitions.flatMap(([, { match = [] }]) => match);
  const codes = definitions.flatMap(([, { codes: sourceCodes = [] }]) => sourceCodes);

  expect(new Set(messages).size).toBe(messages.length);
  expect(new Set(codes).size).toBe(codes.length);
});

it.each(definitions)('%s can fill every placeholder in both languages', (_code, { match = [], es, en }) => {
  const used = new Set(placeholders([es.cause, es.fix, en.cause, en.fix].join(' ')));
  const templates = used.size > 0 && match.length === 0 ? [''] : match;

  templates.forEach((template) => {
    expect(placeholders(template)).toEqual(expect.arrayContaining(Array.from(used)));
  });
});

it('keeps docs/errores.md in sync with the catalog', () => {
  expect(() =>
    execFileSync('node', ['scripts/generate-error-docs.mjs', '--check'], { cwd: ROOT, stdio: 'pipe' })
  ).not.toThrow();
});
