// Loads the built extension into a real browser. Codeforces HTML is served from fixtures
// (no login, no Cloudflare, nothing is ever submitted); static assets and translation are live.
import { createServer } from 'node:http';
import { chromium } from 'playwright-core';
import { mkdtemp, mkdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';

// --userscript tests the single-file build, with the GM_* API faked in the page.
const userscript = process.argv.includes('--userscript');
const dist = resolve('dist');
const shots = resolve('test/shots');
await mkdir(shots, { recursive: true });
// The saved page predates $$$ formulas, so add some.
const problemA = (await readFile('test/fixtures/problem.html', 'utf8')).replace('For sure, each', () => 'Here $$$1 \\le \\mathtt{w}$$$ and $$$$$$\\sum_{i=1}^{n} a_i$$$$$$ hold. For sure, each');
const problemB = problemA.replaceAll('A. Watermelon', 'B. Before an Exam');

const contest = `<!DOCTYPE html><meta charset="utf-8"><table class="problems"><tr><th>#</th></tr>
<tr class="accepted-problem"><td class="id"><a href="/contest/4/problem/A">A</a></td><td><a>Watermelon</a></td></tr>
<tr><td class="id"><a href="/contest/4/problem/B">B</a></td><td><a>Before an Exam</a></td></tr></table>`;

const submitPage = `<!DOCTYPE html><meta charset="utf-8"><form class="submit-form submitFrameForm" method="post" enctype="multipart/form-data" action="/contest/4/my?csrf_token=abc">
<input type="hidden" name="csrf_token" value="abc"><input type="hidden" name="ftaa" value=""><input type="hidden" name="bfaa" value="">
<input type="hidden" name="action" value="submitSolutionFormSubmitted">
<select name="submittedProblemIndex"><option value="A">A</option><option value="B">B</option></select>
<select name="programTypeId"><option value="89">GNU G++20 13.2 (64 bit)</option><option value="31">Python 3.13</option><option value="88">Kotlin 1.9</option></select>
<textarea name="source" id="sourceCodeTextarea"></textarea><input name="tabSize" type="number" value="4"><input type="file" name="sourceFile"><input type="submit" value="Submit"></form>
<script>if (window !== window.parent) document.querySelector('form').remove();</script>`;

const myPage = `<!DOCTYPE html><meta charset="utf-8"><table class="status-frame-datatable"><tr data-submission-id="1001">
<td>1001</td><td>Dec/20/2026 10:00</td><td>me</td><td><a href="/contest/4/problem/A">A - Watermelon</a></td><td>GNU C++20</td><td class="status-verdict-cell" waiting="false"><span class="submissionVerdictWrapper" submissionverdict="OK">Accepted</span></td>
<td class="time-consumed-cell">31 ms</td><td class="memory-consumed-cell">0 KB</td></tr></table><img src="/never-loads.png">`;

const profile = await mkdtemp(join(tmpdir(), 'cfs-e2e-'));
const context = await chromium.launchPersistentContext(profile, {
  channel: 'msedge', locale: 'zh-CN',
  headless: false,
  viewport: { width: 1360, height: 860 },
  args: userscript
    ? ['--window-position=-2400,-2400', '--lang=zh-CN']
    : [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`, '--window-position=-2400,-2400', '--lang=zh-CN'],
});
const submitted = [];
const errors = [];

try {
  if (userscript) {
    await context.exposeFunction('cfsXhr', async ({ url, method, headers, data }) => {
      const r = await fetch(url, { method, headers, body: data });
      return { status: r.status, responseText: await r.text() };
    });
    const code = await readFile('dist-userscript/cf-studio.user.js', 'utf8');
    await context.addInitScript({ content: `if (window.top === window && location.hostname === 'codeforces.com') {
      const GM_getValue = (k) => JSON.parse(localStorage.getItem('gm:' + k) ?? 'null') ?? undefined;
      const GM_setValue = (k, v) => localStorage.setItem('gm:' + k, JSON.stringify(v));
      const GM_registerMenuCommand = () => {};
      const GM_xmlhttpRequest = (d) => window.cfsXhr({ url: d.url, method: d.method, headers: d.headers, data: d.data }).then(d.onload, d.onerror);
      const unsafeWindow = window;
      ${await readFile('node_modules/katex/dist/katex.min.js', 'utf8')}
      ${code}
    }` });
  }
  await context.route('https://codeforces.com/**', async (route) => {
    const req = route.request();
    const { pathname } = new URL(req.url());
    const html = (body) => route.fulfill({ contentType: 'text/html; charset=utf-8', body });
    if (pathname.startsWith('/codeforces.org/') || pathname.startsWith('/mathjax')) return route.continue();
    // Like the real site: a resource that hangs, so the page's load event never fires.
    if (pathname === '/never-loads.png') return;
    if (pathname === '/contest/4/problem/A') return html(problemA);
    if (pathname === '/contest/4/problem/B') return html(problemB);
    if (pathname === '/contest/4') return html(contest);
    if (pathname === '/problemset/problem/4/A') return html(problemA);
    if (pathname === '/problemset/problem/4/B') return html(problemB);
    // Playwright cannot intercept a redirect, so the mock form posts straight to /my.
    if (pathname === '/contest/4/my' && req.method() === 'POST') {
      const body = req.postData();
      assert.match(req.headers()['content-type'], /^multipart\/form-data/);
      submitted.push(Object.fromEntries([...body.matchAll(/name="(\w+)"(?:; filename="")?\r\n(?:Content-Type: [^\r]+\r\n)?\r\n([\s\S]*?)\r\n--/g)].map((m) => [m[1], m[2]])));
      return html(myPage);
    }
    if (pathname === '/contest/4/submit') return html(submitPage);
    if (pathname === '/contest/4/my') return html(myPage);
    if (pathname === '/contest/4/submission/1001') return route.fulfill({ status: 403, body: '' });
    if (pathname === '/data/submitSource') {
      assert.equal(new URLSearchParams(req.postData()).get('submissionId'), '1001');
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ source: '// old solution\r\nint main() {}\r\n' }) });
    }
    if (pathname === '/data/customtest') {
      const form = new URLSearchParams(req.postData());
      const json = form.get('action') !== 'submitSourceCode' ? { stat: 'Used: 15 ms, 0 KB', verdict: 'OK', output: 'YES\r\n' }
        : form.get('sourceCode') ? { customTestSubmitId: 7 } : { error__sourceCode: 'Field should not be empty' };
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify(json) });
    }
    return route.fulfill({ status: 404, body: '' });
  });

  const page = context.pages()[0] ?? (await context.newPage());
  page.on('pageerror', (e) => errors.push(e.message.includes('append') ? e.stack.slice(0, 400) : e.message));
  await page.goto('https://codeforces.com/contest/4/problem/A', { waitUntil: 'domcontentloaded' });

  await page.locator('.cfs-problem-actions').waitFor();
  assert.ok(await page.locator('html.cfs-on').count(), 'theme class applied');
  await page.screenshot({ path: join(shots, '1-problem-light.png') });
  await page.getByRole('button', { name: '切换主题' }).click();
  await page.locator('html.cfs-dark').waitFor();
  await page.screenshot({ path: join(shots, '2-problem-dark.png') });

  await page.getByRole('button', { name: /打开编辑器/ }).click();
  const ws = page.locator('#cfs-ws');
  await ws.locator('.cfs-tab').nth(1).waitFor();
  await ws.locator('.cfs-statement .sample-test').waitFor();
  await ws.locator('.cfs-editor:not(.cfs-template-code) .cm-content').waitFor();
  // KaTeX renders synchronously with the statement.
  assert.ok(await ws.locator('.cfs-statement .katex').count() > 0, 'formulas rendered');
  assert.ok(!(await ws.locator('.cfs-statement').innerText()).includes('$$$'), 'no raw TeX');
  await page.waitForTimeout(1500); // MathJax + submit-page warm-up
  // Highlighting, auto-indent and folding come from the lightweight stream parser.
  await ws.locator('.cfs-editor:not(.cfs-template-code) .cm-content').click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type('void f() {');
  await page.keyboard.press('Enter');
  await page.keyboard.type('int x = 1;');
  // The default C++ template is indented by two, and typing follows it.
  assert.ok((await ws.locator('.cfs-editor:not(.cfs-template-code) .cm-line').allTextContents()).includes('  int x = 1;'), 'auto indent');
  assert.ok(await ws.locator('.cm-line span').count() > 10, 'syntax highlighted');
  assert.ok(await ws.locator('.cm-foldGutter span[title="Fold line"]').count() > 0, 'foldable');
  await ws.getByRole('button', { name: /运行样例/ }).click();
  await ws.getByText('1/1 通过', { exact: false }).waitFor({ timeout: 15000 });

  await ws.locator('select[aria-label="语言"]').click();
  const menu = ws.locator('.cfs-menu');
  await menu.getByRole('option', { name: 'Kotlin 1.9' }).waitFor();
  await page.screenshot({ path: join(shots, '8-dropdown.png') });
  await menu.getByRole('option', { name: /13\.2/ }).click();
  await menu.waitFor({ state: 'detached' });

  // Editor appearance: web font, line height and theme apply live.
  await ws.getByRole('button', { name: 'Aa 外观' }).click();
  const popover = ws.locator('.cfs-popover');
  await popover.locator('select').first().selectOption('cdn:jetbrains-mono');
  await popover.locator('select').last().selectOption('dracula');
  await popover.getByRole('slider', { name: '行高' }).fill('2');
  await page.waitForFunction(() => document.fonts.check('14px cfs-jetbrains-mono') && [...document.fonts].some((f) => f.family.includes('cfs-jetbrains') && f.status === 'loaded'), null, { timeout: 30000 });
  await page.waitForFunction(() => getComputedStyle(document.querySelector('#cfs-ws .cm-scroller')).fontFamily.includes('cfs-jetbrains'), null, { timeout: 30000 });
  await page.waitForTimeout(600);
  const look = await page.evaluate(() => {
    const scroller = document.querySelector('#cfs-ws .cm-scroller');
    const line = document.querySelector('#cfs-ws .cm-line');
    return {
      font: getComputedStyle(scroller).fontFamily,
      line: line.getBoundingClientRect().height,
      gutter: document.querySelectorAll('#cfs-ws .cm-gutterElement')[2].getBoundingClientRect().height,
      bg: getComputedStyle(document.querySelector('#cfs-ws .cm-editor')).backgroundColor,
    };
  });
  console.log('editor look', look);
  assert.match(look.font, /cfs-jetbrains-mono/);
  assert.ok(Math.abs(look.line - 28) < 1.5 && Math.abs(look.gutter - look.line) < 1.5, 'line height applied, gutter aligned');
  assert.equal(look.bg, 'rgb(40, 42, 54)');
  const ligatures = () => page.evaluate(() => getComputedStyle(document.querySelector('#cfs-ws .cm-scroller')).fontVariantLigatures);
  assert.equal(await ligatures(), 'normal');
  await popover.getByRole('checkbox', { name: '连字' }).uncheck();
  assert.equal(await ligatures(), 'none', 'ligature switch applies live');
  await popover.getByRole('checkbox', { name: '连字' }).check();
  await page.screenshot({ path: join(shots, '6-appearance.png') });
  await ws.locator('.cfs-editor:not(.cfs-template-code) .cm-content').click();
  await popover.waitFor({ state: 'hidden' });

  const started = Date.now();
  await ws.getByRole('button', { name: '翻译', exact: true }).click();
  await ws.locator('.cfs-statement .cfs-tr').first().waitFor({ timeout: 40000 });
  console.log(`translation visible after ${Date.now() - started} ms`);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(shots, '3-workspace-dark.png') });
  assert.ok(!(await ws.locator('.cfs-statement').innerText()).includes('$$$'), 'no raw TeX after translating');

  // Past submissions and their code, without leaving the editor.
  await ws.getByRole('button', { name: '提交记录' }).click();
  await ws.locator('.cfs-history summary').waitFor();
  assert.ok((await ws.locator('.cfs-panel').boundingBox()).height < 200, 'a short history stays short');
  await ws.locator('.cfs-history summary').click();
  await ws.getByText('// old solution').waitFor();
  await page.screenshot({ path: join(shots, '7-history.png') });
  await ws.getByRole('button', { name: '载入编辑器' }).click();
  await ws.locator('.cfs-editor:not(.cfs-template-code) .cm-line', { hasText: '// old solution' }).waitFor();
  await ws.getByRole('button', { name: '测试用例' }).click();

  // A one-line sample is one line tall: no blank lines, no oversized leading.
  const samplePre = ws.locator('.cfs-statement .sample-test pre').first();
  assert.ok((await samplePre.boundingBox()).height < 40, 'sample is compact');
  const inputBox = await ws.locator('.cfs-statement .sample-test .input').first().boundingBox();
  const outputBox = await ws.locator('.cfs-statement .sample-test .output').first().boundingBox();
  assert.ok(Math.abs(inputBox.y - outputBox.y) < 2 && outputBox.x > inputBox.x + inputBox.width, 'input and output side by side');
  // Hover lights a test case in input and output; a click keeps it, another click clears it.
  await ws.locator('.cfs-statement .sample-test pre > div').evaluateAll((lines) => lines.forEach((l) => l.classList.add('test-example-line-1')));
  const inputLine = ws.locator('.cfs-statement .sample-test .input pre > div').first();
  const outputLine = ws.locator('.cfs-statement .sample-test .output pre > div').first();
  await inputLine.hover();
  assert.match(await outputLine.getAttribute('class'), /cfs-hover/);
  await inputLine.click();
  assert.match(await outputLine.getAttribute('class'), /cfs-picked/);
  await page.screenshot({ path: join(shots, '12-picked.png') });
  await outputLine.click();
  assert.doesNotMatch(await inputLine.getAttribute('class'), /cfs-picked/);
  await inputLine.click();
  await ws.locator('.cfs-test summary').first().click();
  await ws.locator('.cfs-statement .sample-test').first().scrollIntoViewIfNeeded();
  await page.screenshot({ path: join(shots, '11-samples.png') });

  // Multi-test sample: each answer sits level with the first line of its test case.
  await ws.locator('.cfs-statement .sample-test').first().evaluate((box) => {
    const fill = (side, rows) => box.querySelector(side + ' pre').replaceChildren(...rows.map(([n, text]) => {
      const line = document.createElement('div');
      line.className = 'test-example-line-' + n;
      line.textContent = text;
      return line;
    }));
    fill('.input', [[0, '3'], [1, '2 0'], [1, '1 10'], [1, '2 1'], [2, '4 1'], [2, '1 2'], [3, '5 3']]);
    fill('.output', [[1, '0'], [2, '2'], [3, '1']]);
    document.getElementById('cfs-ws').style.setProperty('--cfs-split', '52%');
  });
  const tops = () => ws.locator('.cfs-statement .sample-test').first().evaluate((box) => [1, 2, 3].map((n) => {
    const top = (side) => box.querySelector(side + ' .test-example-line-' + n).getBoundingClientRect().top;
    return Math.round(top('.output') - top('.input'));
  }));
  await page.waitForTimeout(300);
  assert.deepEqual((await tops()).map(Math.abs), [0, 0, 0], 'answers line up with their test cases');
  assert.equal(await ws.locator('.cfs-statement .sample-test .output pre > div').first().evaluate((l) => getComputedStyle(l).borderTopStyle), 'dashed');
  await page.screenshot({ path: join(shots, '13-aligned.png') });

  const titleBox = await ws.locator('.cfs-statement .header .title').boundingBox();
  const limitBox = await ws.locator('.cfs-statement .header .time-limit').boundingBox();
  assert.ok(limitBox.x > titleBox.x + titleBox.width && limitBox.y < titleBox.y + titleBox.height, 'limits sit right of the title');
  assert.match(await ws.locator('.cfs-statement .header .memory-limit').textContent(), /64MB$/);
  assert.match(await ws.locator('.cfs-statement .header .time-limit').textContent(), /[^ ]1s$/);
  await ws.locator('.cfs-statement .header').scrollIntoViewIfNeeded();
  await page.screenshot({ path: join(shots, '14-header.png') });

  // Headings such as Input / Output stay as they are.
  assert.equal(await ws.locator('.cfs-statement .section-title + .cfs-tr').count(), 0);

  // Dragging the size slider clears the popover so the code behind it is visible.
  await ws.getByRole('button', { name: 'Aa 外观' }).click();
  await ws.getByLabel('字号').fill('17');
  await page.waitForTimeout(300);
  assert.equal(await ws.locator('.cfs-popover').evaluate((p) => getComputedStyle(p).backgroundColor), 'rgba(0, 0, 0, 0)');
  await page.screenshot({ path: join(shots, '16-peek.png') });
  await page.waitForTimeout(1000);
  assert.equal(await ws.locator('.cfs-popover.cfs-peek').count(), 0);
  await ws.getByRole('button', { name: 'Aa 外观' }).click();

  // Calls, operators, rainbow brackets and indentation guides in the editor.
  const main = ws.locator('.cfs-editor:not(.cfs-template-code)');
  await main.locator('.cm-content').fill('void solve() {\n  REP (i, n) {\n    x = max(a[i], f("("));\n  }\n}\n');
  await main.locator('.cfs-fn', { hasText: 'max' }).waitFor();
  assert.ok((await main.locator('.cfs-br-1').count()) > 0 && (await main.locator('.cfs-br-3').count()) > 0, 'rainbow brackets');
  assert.ok((await main.locator('.cfs-guides').count()) >= 3, 'indentation guides');
  assert.ok((await main.locator('.cfs-op').count()) > 0, 'operators');
  // Tree-sitter takes over once its parser has loaded (from the CDN in the userscript).
  await main.locator('.cfs-type', { hasText: 'void' }).waitFor({ timeout: 40000 });
  await main.locator('.cfs-fn', { hasText: 'solve' }).waitFor();
  await main.locator('.cfs-fn', { hasText: 'max' }).waitFor();
  assert.ok((await main.locator('.cfs-br-3').count()) > 0, 'rainbow brackets from the tree');
  await page.screenshot({ path: join(shots, '15-highlight.png') });
  // Syntax errors are underlined after a pause, and go away once fixed.
  await main.locator('.cm-content').fill('int main() {\n  int a = 1\n  return a;\n}\n');
  await main.locator('.cfs-syntax-error').first().waitFor();
  await page.screenshot({ path: join(shots, '17-syntax-error.png') });
  await main.locator('.cm-content').fill('int main() {\n  int a = 1;\n  return a;\n}\n');
  await page.waitForTimeout(1000);
  assert.equal(await main.locator('.cfs-syntax-error').count(), 0);
  await main.locator('.cm-content').fill('void solve() {\n  REP (i, n) {\n    x = max(a[i], f("("));\n  }\n}\n');
  // Folding keeps both braces on one line.
  await main.locator('.cm-foldGutter span[title="Fold line"]').first().click();
  assert.equal((await main.locator('.cm-line').first().innerText()).replace(/\s+/g, ' ').trim(), 'void solve() {…}');
  await main.locator('.cm-foldPlaceholder').click();
  // Two-space code: Enter after a brace indents by two, not four.
  await main.locator('.cm-content').fill('int main() {\n  if (1) {\n    int a;\n  }\n  while (1) {');
  await page.keyboard.press('Control+End');
  await page.keyboard.press('Enter');
  await page.keyboard.type('x;');
  assert.equal((await main.locator('.cm-line').allTextContents()).find((l) => l.includes('x;')), '    x;');
  await main.locator('.cm-content').fill('// old solution\nint main() {}\n');

  // Per-language templates: typed in, and followed from a link.
  const templateServer = createServer((_, res) => res.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'text/plain' }).end('// from-link\r\nint main() {}\n'));
  await new Promise((done) => templateServer.listen(0, '127.0.0.1', done));
  await ws.getByRole('button', { name: '模板 · 单样例' }).click();
  const dialog = ws.locator('.cfs-dialog');
  await dialog.getByLabel('模板语言').selectOption('go');
  // Go is not built in: its grammar is fetched now, and the template gets coloured.
  await dialog.locator('.cm-line', { hasText: 'package main' }).waitFor();
  await dialog.locator('.cm-line', { hasText: 'package main' }).locator('span').first().waitFor({ timeout: 20000 });
  await dialog.getByLabel('模板语言').selectOption('cpp');
  await dialog.getByLabel('模板链接').fill(`http://127.0.0.1:${templateServer.address().port}/t.cpp`);
  await dialog.getByRole('button', { name: '保存' }).click();
  await dialog.getByText('已保存').waitFor();
  assert.match(await dialog.locator('.cm-content').innerText(), /^\/\/ from-link\nint main/);
  assert.ok((await dialog.locator('.cm-line span').count()) > 0, 'template is highlighted');
  await page.screenshot({ path: join(shots, '10-template.png') });
  await dialog.getByRole('button', { name: '套用到编辑器' }).click();
  await ws.locator('.cfs-editor:not(.cfs-template-code) .cm-line', { hasText: '// from-link' }).waitFor();
  templateServer.close();

  // The bottom panel folds to its tab row, opens again from a tab, and can be dragged.
  const panel = ws.locator('.cfs-panel');
  const panelHeight = async () => (await panel.boundingBox()).height;
  await ws.getByRole('button', { name: /收起/ }).click();
  assert.ok((await panelHeight()) < 90, 'panel folds');
  assert.equal(await panel.locator('.cfs-test').first().isVisible(), false);
  await page.screenshot({ path: join(shots, '9-panel-folded.png') });
  await ws.getByRole('button', { name: '测试用例' }).click();
  assert.ok(await panel.locator('.cfs-test').first().isVisible(), 'a tab unfolds the panel');
  const dragTo = async (dy) => {
    const box = await ws.locator('.cfs-resizer').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + dy, { steps: 5 });
    await page.mouse.up();
  };
  const before = await panelHeight();
  await dragTo(-100);
  assert.ok(Math.abs((await panelHeight()) - before - 100) < 8, 'drag resizes the panel');
  await dragTo(600);
  assert.ok((await panelHeight()) < 90, 'dragging to the bottom folds it');
  await ws.locator('.cfs-resizer').dblclick();
  assert.ok(await panel.locator('.cfs-test').first().isVisible(), 'double-click unfolds');

  await ws.locator('.cfs-tab', { hasText: 'B' }).click();
  await ws.getByText('B. Before an Exam').waitFor();
  assert.equal(new URL(page.url()).pathname, '/contest/4/problem/B');

  await ws.getByRole('button', { name: '提交', exact: true }).click();
  await ws.getByText('#1001 Accepted', { exact: false }).waitFor({ timeout: 20000 });
  assert.equal(submitted.length, 1);
  assert.equal(submitted[0].submittedProblemIndex, 'B');
  assert.equal(submitted[0].programTypeId, '89');
  assert.match(submitted[0].source, /from-link/); // B starts from the linked C++ template
  assert.equal(submitted[0].action, 'submitSolutionFormSubmitted');
  assert.equal(submitted[0].csrf_token, 'abc');

  // Reload right after typing: nothing is lost, even before the delayed write fires.
  await ws.locator('.cfs-editor:not(.cfs-template-code) .cm-content').click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type('// draft-kept');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /打开编辑器/ }).click();
  await ws.locator('.cfs-editor:not(.cfs-template-code) .cm-line', { hasText: '// draft-kept' }).waitFor();

  // Switching language in the editor reloads, reopens the editor and keeps the code.
  const localeRequest = page.waitForRequest((r) => r.url().includes('/problem/B?locale=en'));
  await ws.locator('.cfs-lang').selectOption('ja');
  await ws.getByRole('button', { name: '▶ サンプル実行' }).waitFor({ timeout: 20000 });
  await ws.locator('.cfs-editor:not(.cfs-template-code) .cm-line', { hasText: '// draft-kept' }).waitFor();
  await localeRequest; // Codeforces itself is asked for English underneath.
  await page.screenshot({ path: join(shots, '20-japanese.png') });
  await ws.locator('.cfs-lang').selectOption('zh-Hans');
  await ws.getByRole('button', { name: '▶ 运行样例' }).waitFor({ timeout: 20000 });
  await ws.getByRole('button', { name: /返回/ }).click();
  await page.waitForURL('**/problem/B*', { waitUntil: 'domcontentloaded' });
  await page.locator('.cfs-problem-actions').waitFor();
  await page.keyboard.press('Control+k');
  await page.locator('#cfs-palette input').fill('4a');
  await page.screenshot({ path: join(shots, '4-palette.png') });

  // Opened from the problemset, the editor still lists the contest's other problems.
  await page.goto('https://codeforces.com/problemset/problem/4/A', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /打开编辑器/ }).click();
  await ws.locator('.cfs-tab', { hasText: /^B$/ }).click();
  await ws.getByText('B. Before an Exam').waitFor();
  assert.equal(new URL(page.url()).pathname, '/problemset/problem/4/B');
  await ws.getByRole('button', { name: /返回/ }).click();
  await page.locator('.cfs-problem-actions').waitFor();
  await page.keyboard.press('Control+k');

  if (userscript) {
    await page.locator('#cfs-palette input').fill('设置');
    await page.keyboard.press('Enter');
    await page.locator('#cfs-settings select[name="provider"]').waitFor();
    assert.equal(await page.locator('#cfs-settings input[name="preload"]').isChecked(), true);
    await page.screenshot({ path: join(shots, '5-settings.png') });
  }

  console.log('page errors:', errors.length ? errors : 'none');
  console.log('PASS');
} catch (e) {
  console.log('page errors:', errors);
  await context.pages()[0]?.screenshot({ path: join(shots, 'failure.png') });
  throw e;
} finally {
  await context.close();
  await rm(profile, { recursive: true, force: true }).catch(() => {});
}
