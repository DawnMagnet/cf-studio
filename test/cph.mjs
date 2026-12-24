// Download and submit against cph-ng's real router, taken from the installed VS Code extension.
// Codeforces is served from fixtures, so nothing is ever submitted to the real site.
//   node test/cph.mjs [--userscript]      CPH_NG_ROUTER=path overrides the router.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';

const PORT = 27199; // not cph-ng's default, so a running VS Code is left alone
const userscript = process.argv.includes('--userscript');
const extensions = join(homedir(), '.vscode/extensions');
const installed = existsSync(extensions) ? (await readdir(extensions)).filter((d) => d.startsWith('langningchen.cph-ng-')).sort().at(-1) : undefined;
const routerPath = process.env.CPH_NG_ROUTER ?? (installed && join(extensions, installed, 'dist/router.cjs'));
if (!routerPath || !existsSync(routerPath)) {
  console.log('SKIP: cph-ng is not installed');
  process.exit(0);
}

const problemA = await readFile('test/fixtures/problem.html', 'utf8');
const pages = {
  '/contest/4/problem/A': problemA,
  '/contest/4/problem/B': problemA.replaceAll('A. Watermelon', 'B. Before an Exam'),
  '/contest/4': `<!DOCTYPE html><meta charset="utf-8"><div id="pageContent"><div class="datatable"><table class="problems"><tr><th>#</th></tr>
    <tr><td class="id"><a href="/contest/4/problem/A">A</a></td><td><a>Watermelon</a></td></tr>
    <tr><td class="id"><a href="/contest/4/problem/B">B</a></td><td><a>Before an Exam</a></td></tr></table></div></div>
    <div id="sidebar"><table class="rtable"><tr><th><a href="/contest/4">Codeforces Beta Round 4</a></th></tr></table></div>`,
  '/contest/4/submit': `<!DOCTYPE html><meta charset="utf-8"><div id="pageContent"><form class="submit-form" method="post" enctype="multipart/form-data" action="/contest/4/my">
    <select name="submittedProblemIndex"><option value="A">A</option><option value="B">B</option></select>
    <select name="programTypeId"><option value="54">GNU G++17 7.3.0</option><option value="89" selected>GNU G++20 13.2 (64 bit)</option><option value="31">Python 3.13.2</option></select>
    <textarea name="source" id="sourceCodeTextarea"></textarea><input type="submit" class="submit" value="Submit"></form></div>`,
  '/contest/4/my': '<!DOCTYPE html><meta charset="utf-8"><div id="pageContent">done</div>',
};

const work = await mkdtemp(join(tmpdir(), 'cfs-cph-'));
const router = spawn(process.execPath, [routerPath, '-p', String(PORT), '-a', '127.0.0.1', '-l', join(work, 'router.log')], { stdio: 'inherit' });

async function until(check, what, ms = 20_000) {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 100))) {
    const value = await check();
    if (value) return value;
  }
  throw new Error(`timed out: ${what}`);
}

/** Plays VS Code's part: a Socket.IO client of type "vscode". */
const vscode = { events: [] };
vscode.socket = await until(() => new Promise((done) => {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws/?EIO=4&transport=websocket&type=vscode`);
  ws.onerror = () => done(null);
  ws.onmessage = ({ data }) => {
    if (data === '2') ws.send('3');
    else if (data.startsWith('0')) ws.send('40');
    else if (data.startsWith('40')) done(ws);
    else if (data.startsWith('42')) vscode.events.push(JSON.parse(data.slice(2)));
  };
}), 'router start');
const take = (name, match = () => true) => until(() => {
  const i = vscode.events.findIndex(([event, data]) => event === name && match(data));
  return i >= 0 && vscode.events.splice(i, 1)[0][1];
}, name);
const submit = (url, sourceCode) => vscode.socket.send(`42${JSON.stringify(['submit', { url, sourceCode }])}`);

const dist = resolve('dist');
const context = await chromium.launchPersistentContext(join(work, 'profile'), {
  channel: 'msedge', locale: 'zh-CN',
  headless: false,
  args: [...(userscript ? [] : [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`]), '--window-position=-2400,-2400', '--lang=zh-CN',
    // The real site must be unreachable: only the fixtures answer for it.
    '--host-resolver-rules=MAP codeforces.com 127.0.0.1:9'],
});
const submitted = [];
const opened = [];
let worker;
const errors = [];
context.on('page', (p) => p.on('pageerror', (e) => errors.push(e.message)));

try {
  await context.route('https://codeforces.com/**', (route) => {
    const req = route.request();
    const { pathname } = new URL(req.url());
    if (pathname === '/contest/4/my' && req.method() === 'POST') {
      submitted.push(Object.fromEntries([...req.postData().matchAll(/name="(\w+)"\r\n\r\n([\s\S]*?)\r\n--/g)].map((m) => [m[1], m[2].replace(/\r\n/g, '\n')])));
    }
    return pages[pathname] ? route.fulfill({ contentType: 'text/html; charset=utf-8', body: pages[pathname] }) : route.fulfill({ status: 404, body: '' });
  });

  if (userscript) {
    await context.grantPermissions(['local-network-access'], { origin: 'https://codeforces.com' }).catch(() => {});
    await context.exposeFunction('cfsXhr', async ({ url, method, headers, data }) => {
      const r = await fetch(url, { method, headers, body: data });
      return { status: r.status, responseText: await r.text() };
    });
    await context.exposeFunction('cfsOpen', (url) => void opened.push(url));
    const code = await readFile('dist-userscript/cf-studio.user.js', 'utf8');
    await context.addInitScript({ content: `if (window.top === window && location.hostname === 'codeforces.com') {
      if (!localStorage.getItem('gm:settings')) localStorage.setItem('gm:settings', JSON.stringify({ cphPort: ${PORT} }));
      const GM_getValue = (k) => JSON.parse(localStorage.getItem('gm:' + k) ?? 'null') ?? undefined;
      const GM_setValue = (k, v) => localStorage.setItem('gm:' + k, JSON.stringify(v));
      window.cfsMenu = new Map();
      const GM_registerMenuCommand = (name) => (window.cfsMenu.set(name, name), name);
      const GM_unregisterMenuCommand = (id) => window.cfsMenu.delete(id);
      const GM_openInTab = (url) => window.cfsOpen(url);
      const GM_xmlhttpRequest = (d) => window.cfsXhr({ url: d.url, method: d.method, headers: d.headers, data: d.data }).then(d.onload, d.onerror);
      const unsafeWindow = window;
      ${await readFile('node_modules/katex/dist/katex.min.js', 'utf8')}
      ${code}
    }` });
  } else {
    worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
    const options = await context.newPage();
    await options.goto(`chrome-extension://${new URL(worker.url()).host}/options.html`);
    await options.locator('input[name="cphPort"]').fill(String(PORT));
    await options.locator('input[name="cphPort"]').blur();
    await options.getByText('已连接，提交会发到这里').waitFor({ timeout: 20_000 });
    await options.close();
    // Playwright misses the first request of a tab an extension opens, so the test
    // takes the address the extension asks for and opens it itself.
    await worker.evaluate(() => {
      globalThis.opened = [];
      chrome.tabs.create = async ({ url }) => void globalThis.opened.push(url);
    });
  }

  /** The submit tab the browser side opens for a request. */
  async function submitTab() {
    const url = await until(() => (userscript ? opened.shift() : worker.evaluate(() => globalThis.opened.shift())), 'submit tab');
    assert.match(url, /^https:\/\/codeforces\.com\/contest\/4\/submit#cfs-cph=[\w-]+$/);
    const tab = await context.newPage();
    await tab.goto(url, { waitUntil: 'domcontentloaded' });
    return tab;
  }

  const page = await context.newPage();
  await page.goto('https://codeforces.com/contest/4/problem/A', { waitUntil: 'domcontentloaded' });
  await take('browserStatus', (s) => s.connected);

  if (userscript) {
    await page.waitForFunction(() => [...window.cfsMenu.keys()].some((k) => k.startsWith('🟢 cph-ng')));
    assert.equal(await page.evaluate(() => [...window.cfsMenu.keys()].filter((k) => k.includes('cph-ng')).length), 1);
  }

  await page.getByRole('button', { name: '发送到 cph-ng' }).click();
  const one = await take('batchAvailable');
  assert.equal(one.problems.length, 1);
  const [a] = one.problems;
  assert.equal(a.name, 'A. Watermelon');
  assert.equal(a.url, 'https://codeforces.com/contest/4/problem/A');
  assert.match(a.group, /^Codeforces - Codeforces Beta Round/);
  assert.equal(a.timeLimit, 1000);
  assert.equal(a.memoryLimit, 64);
  assert.deepEqual(a.tests, [{ input: '8\n', output: 'YES\n' }]);
  assert.deepEqual([a.input, a.output, a.interactive], [{ type: 'stdin' }, { type: 'stdout' }, false]);

  await page.getByRole('button', { name: /打开编辑器/ }).click();
  await page.locator('#cfs-ws .sample-test').waitFor();
  await page.locator('#cfs-ws').getByRole('button', { name: '发送到 cph-ng' }).click();
  assert.equal((await take('batchAvailable')).problems[0].name, 'A. Watermelon');

  await page.goto('https://codeforces.com/contest/4', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: '整场发送到 cph-ng' }).click();
  const both = await take('batchAvailable');
  assert.deepEqual(both.problems.map((p) => p.name), ['A. Watermelon', 'B. Before an Exam']);
  assert.equal(both.problems[1].group, 'Codeforces - Codeforces Beta Round 4');

  const cpp = '#include <bits/stdc++.h>\nusing namespace std;\nint main() { puts("YES"); }\n';
  submit('https://codeforces.com/contest/4/problem/B', cpp);
  await submitTab();
  await until(() => submitted.length === 1, 'C++ submit');
  assert.deepEqual(submitted[0], { submittedProblemIndex: 'B', programTypeId: '89', source: cpp });

  const python = 'n = int(input())\nprint("YES" if n % 2 == 0 and n > 2 else "NO")\n';
  submit('https://codeforces.com/contest/4/problem/A', python);
  await submitTab();
  await until(() => submitted.length === 2, 'Python submit');
  assert.deepEqual(submitted[1], { submittedProblemIndex: 'A', programTypeId: '31', source: python });

  // An unreadable language is filled in but left for the user to send.
  submit('https://codeforces.com/contest/4/problem/A', '?????');
  const waiting = await submitTab();
  await waiting.getByText('认不出代码的语言', { exact: false }).waitFor();
  assert.equal(await waiting.locator('#sourceCodeTextarea').inputValue(), '?????');
  // The key is used once: a reload must not fill or send anything again.
  await waiting.reload();
  await waiting.waitForTimeout(1500);
  assert.equal(await waiting.locator('.cfs-cph-note').count(), 0);
  assert.equal(submitted.length, 2);

  // The saved problem page's own scripts fail without the site's jQuery; only other errors count.
  await page.bringToFront();
  await page.goto('https://codeforces.com/contest/4/problem/A', { waitUntil: 'domcontentloaded' });
  await page.locator('.cfs-cph-btn.cfs-cph-on').first().waitFor();
  await page.locator('.cfs-problem-actions').screenshot({ path: 'test/shots/18-cph-on.png' });
  router.kill();
  await page.locator('.cfs-cph-btn.cfs-cph-off').first().waitFor({ timeout: 15000 });
  await page.locator('.cfs-problem-actions').screenshot({ path: 'test/shots/19-cph-off.png' });

  assert.deepEqual(errors.filter((m) => !m.endsWith('is not defined')), []);
  console.log('PASS');
} catch (e) {
  // What the tabs showed when it went wrong.
  for (const p of context.pages()) console.log(p.url(), '|', (await p.locator('body').innerText().catch(() => '')).slice(0, 300));
  console.log('page errors:', errors, 'submitted:', submitted);
  throw e;
} finally {
  await context.close();
  vscode.socket.close();
  router.kill();
  await rm(work, { recursive: true, force: true }).catch(() => {});
}
