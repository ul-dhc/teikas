// Measurements of the source files that size-budget.test.js compares with tests/size-budget.json.
// Run `node tests/source-metrics.js` to print the current numbers in the format of that file.
import ts from 'typescript';
import { pathToFileURL } from 'node:url';
import { cssSelectors, listFiles, read, withoutBlockComments } from './source-files.js';

const scriptFiles = () => listFiles('src', /\.(ts|js)$/);

const lineOf = (sourceFile, position) =>
  sourceFile.getLineAndCharacterOfPosition(position).line + 1;

// A function without a name is described by where it is used:
// `map.on('load', () => {...})` becomes "map.on('load')".
const nameOfFunction = (node) => {
  if (node.name) return node.name.getText();
  const parent = node.parent;
  if (ts.isVariableDeclaration(parent) || ts.isPropertyAssignment(parent)) {
    return parent.name.getText();
  }
  if (ts.isCallExpression(parent)) {
    const callee = parent.expression.getText().replace(/\s+/g, ' ').slice(0, 40);
    const firstArgument = parent.arguments[0];
    const label = firstArgument && ts.isStringLiteralLike(firstArgument) ? firstArgument.text : '';
    return label ? `${callee}('${label}')` : `${callee}(...)`;
  }
  return '(anonymous)';
};

// Every function, method and arrow function in the scripts, with its length in lines
// (comments and blank lines included, nested functions counted in the outer one too).
// Keys look like "src/network/network.ts:createNetwork"; a repeated name gets "#2", "#3", ...
export const measureFunctions = () => {
  const lengths = {};
  for (const file of scriptFiles()) {
    const sourceFile = ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true);
    const seen = {};
    const visit = (node) => {
      const isFunction =
        ts.isFunctionDeclaration(node) ||
        ts.isMethodDeclaration(node) ||
        ((ts.isArrowFunction(node) || ts.isFunctionExpression(node)) && node.body);
      if (isFunction) {
        const name = nameOfFunction(node);
        seen[name] = (seen[name] ?? 0) + 1;
        const key = `${file}:${name}${seen[name] > 1 ? `#${seen[name]}` : ''}`;
        lengths[key] = lineOf(sourceFile, node.getEnd()) - lineOf(sourceFile, node.getStart()) + 1;
      }
      ts.forEachChild(node, visit);
    };
    visit(sourceFile);
  }
  return lengths;
};

// Lines per file for scripts, pages and stylesheets.
export const measureFileLengths = () =>
  Object.fromEntries(
    listFiles('src', /\.(ts|js|astro|css)$/).map((file) => [file, read(file).split('\n').length]),
  );

// How many times each script uses the type `any`, which turns the type checker off.
export const measureAnyTypes = () =>
  Object.fromEntries(
    scriptFiles()
      .map((file) => [
        file,
        (read(file).match(/:\s*any\b|\bas any\b|<any>|\bany\[\]/g) ?? []).length,
      ])
      .filter(([, count]) => count > 0),
  );

// `!important` per stylesheet (each one overrides the normal order of rules).
export const measureImportant = () =>
  Object.fromEntries(
    listFiles('src', /\.css$/)
      .map((file) => [file, (withoutBlockComments(read(file)).match(/!important/g) ?? []).length])
      .filter(([, count]) => count > 0),
  );

// Selectors that a stylesheet declares more than once in the same place (same file, same
// @media block). Such rules have to be read together, because the last one wins.
// Returns the repeated selectors per file.
export const measureRepeatedSelectors = () => {
  const result = {};
  for (const file of listFiles('src', /\.css$/)) {
    const counts = new Map();
    for (const { selector, context } of cssSelectors(read(file))) {
      const key = `${context} ${selector}`.trim();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const repeated = [...counts].filter(([, count]) => count > 1).map(([key]) => key);
    if (repeated.length) result[file] = repeated;
  }
  return result;
};

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const functions = measureFunctions();
  const fileLengths = measureFileLengths();
  const repeated = measureRepeatedSelectors();
  const longFunctions = Object.entries(functions).filter(([, lines]) => lines > 100);
  const longFiles = Object.entries(fileLengths).filter(([, lines]) => lines > 1000);
  const sorted = (entries) => Object.fromEntries(entries.sort((a, b) => b[1] - a[1]));
  console.log(
    JSON.stringify(
      {
        longFunctions: sorted(longFunctions),
        longFiles: sorted(longFiles),
        anyTypes: sorted(Object.entries(measureAnyTypes()).filter(([, n]) => n > 3)),
        important: sorted(Object.entries(measureImportant()).filter(([, n]) => n > 5)),
        repeatedSelectors: sorted(
          Object.entries(repeated)
            .map(([file, list]) => [file, list.length])
            .filter(([, n]) => n > 5),
        ),
      },
      null,
      2,
    ),
  );
}
