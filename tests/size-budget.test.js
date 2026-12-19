// A size budget for the code: functions, files and stylesheets may not get bigger.
//
// Default limits apply everywhere (see LIMITS). The few places that are already over a limit
// are listed in tests/size-budget.json with their current size as a ceiling. This is a
// ratchet: new code has to stay within the limits, and the listed places may shrink but never
// grow. When a listed place gets under the limit, delete its entry. If it is split or
// renamed, the entry becomes stale and the test tells you to remove it.
//
// To see the current numbers in the format of the JSON file: node tests/source-metrics.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  measureAnyTypes,
  measureFileLengths,
  measureFunctions,
  measureImportant,
  measureRepeatedSelectors,
} from './source-metrics.js';
import { read } from './source-files.js';

const budget = JSON.parse(read('tests/size-budget.json'));

const LIMITS = {
  functionLines: 100, // a function longer than this is hard to read in one go
  fileLines: 1000, // a file longer than this should be split by topic
  anyTypes: 3, // uses of the type `any` per script
  important: 5, // `!important` per stylesheet
  repeatedSelectors: 5, // selectors declared twice in the same place of one stylesheet
};

// `measured` and `ceilings` map a name to a number. Returns the problems in plain words.
const compare = ({ measured, ceilings, limit, what, unit }) => {
  const problems = [];
  for (const [name, value] of Object.entries(measured)) {
    const ceiling = ceilings[name] ?? limit;
    if (value > ceiling) {
      problems.push(
        ceilings[name] === undefined
          ? `${name}: ${value} ${unit}, over the limit of ${limit}. Split it, or ${what}`
          : `${name}: grew to ${value} ${unit} (ceiling ${ceiling}). Make it smaller, not bigger.`,
      );
    }
  }
  for (const [name, ceiling] of Object.entries(ceilings)) {
    if ((measured[name] ?? 0) <= limit) {
      problems.push(
        `${name}: listed in tests/size-budget.json (ceiling ${ceiling}) but is now ` +
          `${measured[name] ?? 0} ${unit}, within the limit of ${limit}. Delete the entry.`,
      );
    }
  }
  return problems;
};

test('no function is longer than the limit, unless the budget lists it with a ceiling', () => {
  assert.deepEqual(
    compare({
      measured: measureFunctions(),
      ceilings: budget.longFunctions,
      limit: LIMITS.functionLines,
      unit: 'lines',
      what: 'add it to longFunctions in tests/size-budget.json with a reason in the commit.',
    }),
    [],
  );
});

test('no script, page or stylesheet is longer than the limit, unless the budget lists it', () => {
  assert.deepEqual(
    compare({
      measured: measureFileLengths(),
      ceilings: budget.longFiles,
      limit: LIMITS.fileLines,
      unit: 'lines',
      what: 'add it to longFiles in tests/size-budget.json.',
    }),
    [],
  );
});

test('scripts do not switch the type checker off with `any` more than the budget allows', () => {
  assert.deepEqual(
    compare({
      measured: measureAnyTypes(),
      ceilings: budget.anyTypes,
      limit: LIMITS.anyTypes,
      unit: 'uses of any',
      what: 'give the values a real type.',
    }),
    [],
  );
});

test('stylesheets do not use `!important` more than the budget allows', () => {
  assert.deepEqual(
    compare({
      measured: measureImportant(),
      ceilings: budget.important,
      limit: LIMITS.important,
      unit: 'uses of !important',
      what: 'raise the specificity of the selector instead.',
    }),
    [],
  );
});

test('stylesheets do not repeat the same selector more than the budget allows', () => {
  const counts = Object.fromEntries(
    Object.entries(measureRepeatedSelectors()).map(([file, list]) => [file, list.length]),
  );
  assert.deepEqual(
    compare({
      measured: counts,
      ceilings: budget.repeatedSelectors,
      limit: LIMITS.repeatedSelectors,
      unit: 'repeated selectors',
      what: 'put the declarations into the first rule of that selector.',
    }),
    [],
  );
});
