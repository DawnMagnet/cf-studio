// Clicking through the views while a translation is still on its way must never blank the text.
import * as esbuild from 'esbuild';
import { chromium } from 'playwright-core';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const { outputFiles } = await esbuild.build({ entryPoints: ['src/statement.ts'], bundle: true, format: 'iife', globalName: 'S', write: false });
const browser = await chromium.launch({ channel: 'msedge' });
try {
  const page = await browser.newPage();
  await page.setContent(`<style>${await readFile('static/theme.css', 'utf8')}</style><div id="s"><p>${'a'.repeat(1000)}</p><p>${'b'.repeat(1000)}</p></div>`);
  // Each request waits until the test answers it.
  await page.evaluate(() => {
    window.asked = [];
    window.chrome = { runtime: { sendMessage: (m) => new Promise((done) => window.asked.push(() => done({ ok: true, texts: m.texts.map((t) => 'tr:' + t[0]) }))) } };
  });
  await page.addScriptTag({ content: outputFiles[0].text });
  const visible = () => page.evaluate(() => [...document.querySelectorAll('#s > *')].filter((e) => e.offsetParent).map((e) => e.textContent.slice(0, 4)));
  await page.evaluate(() => {
    const s = document.getElementById('s');
    window.first = S.translateStatement(s);
    window.second = S.translateStatement(s); // clicked again
    S.setView(s, 'translated');
  });
  assert.equal(await page.evaluate(() => asked.length), 2, 'two groups, each asked once');
  assert.deepEqual(await visible(), ['aaaa', 'bbbb'], 'originals stay until there is something to show');
  await page.evaluate(() => asked[0]());
  await page.waitForSelector('.cfs-tr');
  assert.deepEqual(await visible(), ['tr:a', 'bbbb'], 'the first paragraph shows without waiting for the second');
  await page.evaluate(() => asked[1]());
  assert.deepEqual(await page.evaluate(() => Promise.all([first, second])), [true, true]);
  assert.deepEqual(await visible(), ['tr:a', 'tr:b']);
  console.log('PASS: translation views');
} finally {
  await browser.close();
}
