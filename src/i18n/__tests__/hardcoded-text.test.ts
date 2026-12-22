import { readdirSync, readFileSync } from 'fs';
import { join, relative } from 'path';

import ts from 'typescript';

const ROOT = join(__dirname, '../../..');
const VISIBLE_PROPS = new Set([
  'accessibilityHint', 'accessibilityLabel', 'actionLabel', 'description', 'emptyText',
  'label', 'message', 'placeholder', 'subtitle', 'text', 'title',
]);
// Función -> cuántos argumentos iniciales son texto visible.
const ALERT_CALLS: Record<string, number> = { showAlert: 2, showToast: 1 };
// Marcas y valores que son iguales en todos los idiomas.
const NOT_TRANSLATABLE = new Set(['OMP', 'Stripe', 'Zoom', 'Modal']);

const listScreens = (directory: string): string[] =>
  readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : listScreens(path);
    return /(?<!\.test)\.tsx$/.test(entry.name) ? [path] : [];
  });

const isText = (value: string): boolean => /\p{L}{2,}/u.test(value) && !NOT_TRANSLATABLE.has(value.trim());

const literalsIn = (node: ts.Node | undefined): string[] => {
  if (!node) return [];
  if (ts.isStringLiteralLike(node)) return [node.text];
  if (ts.isTemplateExpression(node)) return [node.head.text, ...node.templateSpans.map((span) => span.literal.text)];
  if (ts.isJsxExpression(node) || ts.isParenthesizedExpression(node)) return literalsIn(node.expression);
  if (ts.isConditionalExpression(node)) return [...literalsIn(node.whenTrue), ...literalsIn(node.whenFalse)];
  return [];
};

const visibleTexts = (node: ts.Node): string[] => {
  if (ts.isJsxText(node)) return [node.text];
  if (ts.isJsxExpression(node) && !ts.isJsxAttribute(node.parent)) return literalsIn(node);
  if (ts.isJsxAttribute(node) && VISIBLE_PROPS.has(node.name.getText())) return literalsIn(node.initializer);
  if (ts.isCallExpression(node)) {
    return node.arguments.slice(0, ALERT_CALLS[node.expression.getText()] ?? 0).flatMap(literalsIn);
  }
  return [];
};

const findHardcodedText = (path: string, source: string): string[] => {
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found: string[] = [];
  const visit = (node: ts.Node): void => {
    visibleTexts(node).filter(isText).forEach((text) => {
      const { line } = file.getLineAndCharacterOfPosition(node.getStart());
      found.push(`${path}:${line + 1} ${text.trim()}`);
    });
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
};

it('detects text in children, visible props and alerts', () => {
  const source = `
    showAlert('Error', message);
    const view = <Field label="Nombre" style="fila"><Text>Hola</Text>{busy ? 'Guardando' : t('common.save')}</Field>;
  `;
  expect(findHardcodedText('x.tsx', source)).toEqual([
    'x.tsx:2 Error', 'x.tsx:3 Nombre', 'x.tsx:3 Hola', 'x.tsx:3 Guardando',
  ]);
});

it('keeps user-facing text in the i18n catalogs', () => {
  const found = [join(ROOT, 'app'), join(ROOT, 'src')]
    .flatMap(listScreens)
    .flatMap((path) => findHardcodedText(relative(ROOT, path), readFileSync(path, 'utf8')));
  expect(found).toEqual([]);
});
