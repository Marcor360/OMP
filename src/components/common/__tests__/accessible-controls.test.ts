import { readdirSync, readFileSync } from 'fs';
import { join, relative } from 'path';

import ts from 'typescript';

const ROOT = join(__dirname, '../../../..');
const TOUCHABLES = new Set(['TouchableOpacity', 'TouchableHighlight', 'Pressable']);
const LABELLED = new Set(['TextInput', 'Switch']);

const listScreens = (directory: string): string[] =>
  readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : listScreens(path);
    return entry.name.endsWith('.tsx') ? [path] : [];
  });

const problemsIn = (path: string): string[] => {
  const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const problems: string[] = [];
  const report = (node: ts.Node, problem: string): void => {
    const { line } = source.getLineAndCharacterOfPosition(node.getStart());
    problems.push(`${relative(ROOT, path)}:${line + 1} ${problem}`);
  };

  const visit = (node: ts.Node, insideButton: boolean): void => {
    let isButton = insideButton;
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText();
      const props = new Map(
        node.attributes.properties.filter(ts.isJsxAttribute).map((prop) => [prop.name.getText(), prop])
      );
      // Un fondo o panel que solo absorbe toques se declara con `accessible={false}`.
      const isHidden = props.get('accessible')?.initializer?.getText() === '{false}';
      const needsRole = TOUCHABLES.has(tag) && !isHidden && !props.has('accessibilityRole') && !props.has('role');
      const needsLabel = LABELLED.has(tag) && !props.has('accessibilityLabel');

      if (needsRole) report(node, `${tag} sin accessibilityRole`);
      if (needsLabel) report(node, `${tag} sin accessibilityLabel`);
    }
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
      const { tagName, attributes } = ts.isJsxElement(node) ? node.openingElement : node;
      // En web el rol "button" genera un <button>, y HTML no permite uno dentro de otro.
      const role = attributes.properties
        .filter(ts.isJsxAttribute)
        .find((prop) => prop.name.getText() === 'accessibilityRole')?.initializer?.getText();
      if (TOUCHABLES.has(tagName.getText()) && role === '"button"') {
        if (insideButton) report(node, `${tagName.getText()} es un botón dentro de otro botón`);
        isButton = true;
      }
    }
    ts.forEachChild(node, (child) => visit(child, isButton));
  };

  visit(source, false);
  return problems;
};

it('todos los controles anuncian qué son y ningún botón contiene a otro', () => {
  expect(['src', 'app'].flatMap((directory) => listScreens(join(ROOT, directory))).flatMap(problemsIn)).toEqual([]);
});
