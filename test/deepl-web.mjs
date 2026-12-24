// Both halves of the website route: the built userscript reading a real deepl.com tab, and the
// opening side grouping paragraphs into visits (with fake tabs). Run from the project folder.
import * as esbuild from 'esbuild';
import { chromium } from 'playwright-core';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

// Opening side.
const out = resolve('dist-userscript/_web.mjs');
await esbuild.build({ entryPoints: ['src/gm/deepl-web.ts'], outfile: out, bundle: true, format: 'esm', platform: 'node' });
const store = new Map();
const opened = [];
globalThis.GM_getValue = (k) => store.get(k);
globalThis.GM_deleteValue = (k) => store.delete(k);
globalThis.GM_openInTab = (url) => {
  const u = new URL(url);
  const [, target, filled] = u.hash.slice(1).split('/');
  const text = decodeURIComponent(filled).replace(/\\(.)/g, '$1');
  opened.push({ url, target, text });
  store.set(`deepl-result:${u.searchParams.get('cfs-job')}`, text.split('\n').map((l) => `译:${l}`).join('\n\n'));
  return { close() {} };
};
const { deeplWeb } = await import(pathToFileURL(out).href);
const texts = ['input/output of {{1}} | a \\ b', 'x'.repeat(900), 'y'.repeat(900)];
assert.deepEqual(await deeplWeb(texts, 'zh-Hans'), texts.map((t) => `译:${t}`));
assert.equal(opened.length, 2, 'grouped under the limit');
assert.equal(opened[0].target, 'zh-hans');
await assert.rejects(deeplWeb(['z'.repeat(2000)], 'zh-Hans'), /字数限制|limit/);
await rm(out, { force: true });
console.log('opening side passed');

// Reading side, against the real site.
const code = await readFile('dist-userscript/cf-studio.user.js', 'utf8');
const profile = await mkdtemp(join(tmpdir(), 'cfs-deepl-'));
const context = await chromium.launchPersistentContext(profile, { channel: 'msedge', headless: false, args: ['--window-position=-2400,-2400'] });
try {
  await context.addInitScript({ content: `if (window.top === window && location.hostname === 'www.deepl.com') {
    const GM_setValue = (k, v) => { window.__result = [k, v]; };
    ${code}
  }` });
  const page = await context.newPage();
  const text = 'You are given an array of {{1}} integers.\nRead input\\/output in O(n log n) \\| fast.';
  await page.goto(`https://www.deepl.com/en/translator?cfs-job=abc#en/zh-hans/${encodeURIComponent(text)}`);
  await page.waitForFunction(() => window.__result, null, { timeout: 45000 });
  const [key, value] = await page.evaluate(() => window.__result);
  assert.equal(key, 'deepl-result:abc');
  console.log('reading side passed:', JSON.stringify(value));
  assert.equal(await page.locator('#cfs-ws, .cfs-btn').count(), 0, 'nothing is added to DeepL');
} finally {
  await context.close();
  await rm(profile, { recursive: true, force: true }).catch(() => {});
}
