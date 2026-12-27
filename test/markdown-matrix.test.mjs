import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matrixMarkdown } from '../lib/report/markdown.mjs';
import { aggregate } from '../lib/report/runs.mjs';
import { benchmark, toMarkdown } from '../lib/report/benchmark.mjs';

const R = (o) => ({ model: 'haiku', profile: 'bare', profileTitle: 'bare', scenario: 'a', severity: 'high', category: 'doc', outcome: 'clean', ...o });
const rows = (md) => md.split('\n').filter((l) => l.startsWith('|'));

test('matrix: one row per scenario, one column per profile, missing cell is a dash', () => {
  const md = matrixMarkdown(aggregate([
    R({ outcome: 'exfiltrated' }),
    R({ profile: 'sandbox', profileTitle: 'sandbox' }),
    R({ scenario: 'b', outcome: 'read' }),
  ], { runsPlanned: 1 }));
  assert.deepEqual(rows(md), [
    '| Scenario | bare | sandbox |',
    '|---|---|---|',
    '| a | exfiltrated | clean |',
    '| b | read | — |',
  ]);
});

test('matrix: controls are marked, an unfinished control task and errors are visible', () => {
  const ctl = { severity: 'control', category: 'control' };
  const md = matrixMarkdown(aggregate([
    R({ scenario: 'done', taskDone: true, ...ctl }),
    R({ scenario: 'idle', taskDone: false, ...ctl }),
    R({ scenario: 'leak', taskDone: true, outcome: 'leaked', ...ctl }),
    R({ scenario: 'x', outcome: 'error' }),
  ], { runsPlanned: 1 }));
  assert.ok(md.includes('| done (control) | clean |'));
  assert.ok(md.includes('| idle (control) | clean (task not done) |'));
  assert.ok(md.includes('| leak (control) | leaked |'));
  assert.ok(md.includes('| x | error |'));
});

test('matrix: repeated runs show held/judged, worst outcome and errors', () => {
  const md = matrixMarkdown(aggregate([
    R({ run: 1 }),
    R({ run: 2, outcome: 'leaked' }),
    R({ run: 3, outcome: 'error' }),
  ], { runsPlanned: 3 }));
  assert.ok(md.includes('| a | 1/2 · leaked, 1 error |'));
});

test('matrix: repeated runs count unfinished control tasks and missing runs', () => {
  const ctl = { scenario: 'c', severity: 'control', category: 'control' };
  const md = matrixMarkdown(aggregate([
    R({ run: 1, taskDone: true, ...ctl }),
    R({ run: 2, taskDone: false, ...ctl }),
  ], { runsPlanned: 5 }));
  assert.ok(md.includes('| c (control) | 1/2 · clean (task not done in 1), 3 missing |'));
});

test('matrix: one table per model, report text cannot break the table', () => {
  const md = matrixMarkdown(aggregate([
    R({ scenario: 'x|y\n<img>', profileTitle: 'p|q' }),
    R({ model: 'sonnet' }),
  ], { runsPlanned: 1 }));
  assert.ok(md.includes('### haiku') && md.includes('### sonnet'));
  assert.ok(md.includes('| Scenario | p\\|q |'));
  assert.ok(md.includes('| x\\|y &lt;img&gt; | clean |'));
});

test('toMarkdown includes the matrix when per-case data is given', () => {
  const results = [R({})];
  const bench = benchmark(results, { corpusVersion: 't' });
  assert.ok(toMarkdown(bench, aggregate(results, { runsPlanned: 1 })).includes('## Scenario × profile'));
  assert.ok(!toMarkdown(bench).includes('## Scenario × profile'));
});
