// The copy buttons' Markdown, and sample blocks with a line far wider than the column.
import * as esbuild from 'esbuild';
import { chromium } from 'playwright-core';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const { outputFiles } = await esbuild.build({ entryPoints: ['src/markdown.ts'], bundle: true, format: 'iife', globalName: 'M', write: false });
const browser = await chromium.launch({ channel: 'msedge' });
try {
  const page = await browser.newPage();
  await page.setContent(`<style>${await readFile('static/theme.css', 'utf8')}</style><div class="problem-statement" id="s" style="width:400px">
    <div class="header"><div class="title">A. Watermelon</div><div class="time-limit"><div class="property-title">time limit</div>1 s</div></div>
    <div><p>Print <span class="tex-font-style-tt">YES</span> if $$$w \\le 100$$$ and <b>even</b>:</p><ul><li>one</li><li>two</li></ul>$$$$$$\\sum a_i$$$$$$</div>
    <div class="input-specification"><div class="section-title">Input</div><p>A number.</p></div>
    <div class="sample-tests"><div class="section-title">Examples</div><div class="sample-test">
      <div class="input"><div class="title">Input</div><pre><div>3</div><div>${'S'.repeat(200)}</div></pre></div>
      <div class="output"><div class="title">Output</div><pre>YES\n</pre></div></div></div></div>`);
  await page.addScriptTag({ content: outputFiles[0].text });
  const md = await page.evaluate(() => M.toMarkdown(document.getElementById('s'), 'https://codeforces.com/contest/4/problem/A'));
  console.log(md);
  assert.match(md, /^# A\. Watermelon\n\nhttps:\/\/codeforces\.com\/contest\/4\/problem\/A\n\ntime limit: 1 s\n\n/);
  assert.ok(md.includes('Print `YES` if $w \\le 100$ and **even**:') && md.includes('- one\n- two') && md.includes('$$\\sum a_i$$'));
  assert.ok(md.includes('## Input\n\nA number.') && md.includes('**Input**\n\n```\n3\n') && md.includes('**Output**\n\n```\nYES\n```'));
  const widths = await page.evaluate(() => {
    const pre = document.querySelector('.sample-test pre');
    return [pre.scrollWidth, pre.clientWidth, ...[...pre.children].map((l) => l.getBoundingClientRect().width)];
  });
  assert.ok(widths[0] > widths[1], 'scrolls');
  assert.ok(Math.abs(widths[2] - widths[3]) < 1 && widths[2] > widths[1], 'short lines are as wide as the long one: ' + widths);
  console.log('PASS: markdown');
} finally {
  await browser.close();
}
