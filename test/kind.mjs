// Problem kind detection, on the wording Codeforces actually uses.
import * as esbuild from 'esbuild';
import assert from 'node:assert/strict';

const { outputFiles } = await esbuild.build({ entryPoints: ['src/kind.ts'], bundle: true, format: 'esm', write: false });
const { kindOf } = await import(`data:text/javascript,${encodeURIComponent(outputFiles[0].text)}`);
const kind = (clues) => kindOf({ legend: '', input: '', headings: ['Input', 'Output'], groupedSample: false, ...clues });

assert.equal(kind({ input: 'The first line contains integer number w.' }), 'single');
assert.equal(kind({ input: 'The first line contains n and q — the size of the array and the number of queries.' }), 'single');
assert.equal(kind({ input: 'The first line contains a single integer t (1 ≤ t ≤ 10^4) — the number of test cases.' }), 'multi');
assert.equal(kind({ input: 'Each test contains multiple test cases.' }), 'multi');
assert.equal(kind({ input: 'В первой строке записано количество наборов входных данных.' }), 'multi');
assert.equal(kind({ groupedSample: true }), 'multi');
assert.equal(kind({ legend: 'This is an interactive problem.', input: 'the number of test cases' }), 'interactive');
assert.equal(kind({ headings: ['Input', 'Interaction'] }), 'interactive');
console.log('PASS: problem kinds');
