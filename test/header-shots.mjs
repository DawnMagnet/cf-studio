// A logged-in contest page built from the problem fixture, to check header, nav, icons and Chinese UI.
import { chromium } from 'playwright-core';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';

const dist = resolve('dist');
const img = (name) => `<img src="//codeforces.com/codeforces.org/s/15343/images/icons/${name}">`;
const tabs = ['Problems', 'Submit Code', 'My Submissions', 'Status', 'Hacks', 'Room', 'Standings', 'Custom Invocation'];
const rows = ['Ooowl', 'Monkey on Trees (Hard Version)', 'Practice'].map((name, i) => {
  const id = 'ABC'[i];
  return `<tr><td class="id"><a href="/contest/4/problem/${id}">${id}</a></td><td><a href="/contest/4/problem/${id}">${name}</a></td>
  <td class="act">${img('submit-22x22.png')}${img(i ? 'star_gray_24.png' : 'star_yellow_24.png')}</td><td>${img('user.png')} x376</td></tr>`;
}).join('');
const content = `<div class="second-level-menu"><ul class="second-level-menu-list">${tabs
  .map((t, i) => `<li class="${i ? '' : 'current selectedLava'}"><a href="#">${t}</a></li>`).join('')}</ul></div>
<div class="datatable" style="background-color:#E1E1E1"><div style="padding:4px 0 0 6px;font-size:1.4rem;position:relative;">Problems</div>
<div style="background-color:white"><table class="problems"><tr><th>#</th><th>Name</th><th></th><th></th></tr>${rows}</table></div></div>`;

let page4 = await readFile('test/fixtures/problem.html', 'utf8');
page4 = page4
  .replace(/<a href="\/enter\?back=[^"]*">Enter<\/a>\s*\|\s*<a href="\/register">Register<\/a>/, '<a href="/profile/DawnMagnet">DawnMagnet</a> | <a href="/abc/logout">Logout</a>')
  .replace(/(<div id="pageContent"[^>]*>)[\s\S]*?(<div id="footer">)/, `$1${content}</div></div><br style="clear:both">$2`);
assert.ok(page4.includes('DawnMagnet'), 'login fixture applied');
const submitBox = `<div class="roundbox sidebox borderTopRound" id="cfs-test-submit"><div class="caption titled">→ Submit?</div><form><table class="table-form"><tr><td class="field-name">Language:</td><td><select name="programTypeId"><option>GNU G++23 14.2 (64 bit, msys2)</option></select></td></tr><tr><td class="field-name">Choose file:</td><td><input type="file" name="sourceFile"></td></tr><tr><td colspan="2"><input type="submit" class="submit" value="Submit"></td></tr></table></form></div>`;
page4 = page4.replace(/<div id="sidebar"[^>]*>/, (m) => m + submitBox);

const profile = await mkdtemp(join(tmpdir(), 'cfs-header-'));
const context = await chromium.launchPersistentContext(profile, {
  channel: 'msedge', locale: 'zh-CN', headless: false, viewport: { width: 1420, height: 720 },
  args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`, '--window-position=-2400,-2400', '--lang=zh-CN'],
});
try {
  await context.route('https://codeforces.com/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.startsWith('/codeforces.org/') || path.startsWith('/mathjax')) return route.continue();
    return route.fulfill({ contentType: 'text/html; charset=utf-8', body: page4 });
  });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('https://codeforces.com/contest/4', { waitUntil: 'domcontentloaded' });
  await page.locator('.cfs-lang').waitFor();
  await page.waitForTimeout(2500);
  await page.screenshot({ path: 'test/shots/header-en.png' });

  await page.locator('.cfs-lang').selectOption('zh-Hans');
  await page.locator('.cfs-navlist a', { hasText: '题库' }).waitFor();
  await page.waitForTimeout(2500);
  await page.screenshot({ path: 'test/shots/header-zh.png' });
  // Problem names that collide with dictionary words stay untouched.
  assert.equal(await page.locator('table.problems tr:nth-child(4) td:nth-child(2) a').textContent(), 'Practice');
  assert.equal(await page.locator('a.cfs-user').textContent(), 'DDawnMagnet');

  await page.getByRole('button', { name: '切换主题' }).click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test/shots/header-zh-dark.png' });
  for (const theme of ['dark', 'light']) {
    if (theme === 'light') await page.getByRole('button', { name: '切换主题' }).click();
    await page.waitForTimeout(500);
    await page.locator('#cfs-test-submit').screenshot({ path: `test/shots/submit-${theme}.png` });
    await page.locator('.sidebox', { has: page.locator('.tag-box') }).screenshot({ path: `test/shots/tags-${theme}.png` });
  }
  console.log('PASS');
} finally {
  await context.close();
  await rm(profile, { recursive: true, force: true }).catch(() => {});
}
