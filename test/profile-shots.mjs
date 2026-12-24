// Own-profile page modelled on Codeforces' markup (public profile structure plus the
// signed-in links); checks the redrawn cards and takes screenshots.
import { chromium } from 'playwright-core';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';

const dist = resolve('dist');
const icons = '//codeforces.com/codeforces.org/s/15343/images';
const img = (f) => `<img style="vertical-align:middle;margin-right:0.5em;" src="${icons}/${f}">`;
const pic = 'data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%27200%27 height=%27200%27%3E%3Crect width=%27200%27 height=%27200%27 fill=%27%237dc4e8%27/%3E%3C/svg%3E';

const card = `<div class="roundbox borderTopRound borderBottomRound" style="padding:1em 1em 0 1em;"><div class="userbox">
<div class="title-photo"><div style="float:right;border:1px solid #B9B9B9;width:300px;padding:12.5px;"><div><div style="min-height:200px;line-height:200px;text-align:center;"><img style="display:inline;" src="${pic}#userpic"></div></div></div>
<div style="text-align:center"><a href="#" id="change-title-photo">Change photo</a> | <a href="#" id="unset-title-photo">Unset photo</a></div></div>
<div class="info"><div class="main-info"><div class="user-rank"><span class="user-blue">Expert </span></div><h1><a href="/profile/DawnMagnet" class="rated-user user-blue">DawnMagnet</a></h1></div><ul>
<li>${img('icons/rating-24x24.png')} Contest rating: <span style="font-weight:bold;" class="user-blue">1775</span> <span class="smaller">(max. <span class="user-blue">expert, </span><span class="user-blue">1783</span>)</span></li>
<li>${img('icons/star_blue_24.png')} Contribution: <span style="color:gray;font-weight:bold;">0</span></li>
<li>${img('icons/star_yellow_24.png')} Friend of: 2 users</li>
<li><a href="/friends">${img('icons/star_yellow_24.png')}</a> <a href="/friends">My friends</a></li>
<li><a href="/settings/general">${img('actions/gear.png')}</a> <a href="/settings/general">Change settings</a></li>
<li>${img('actions/mail.png')} someone@example.com (not visible)</li>
<li>Last visit: <span style="color:green;font-weight:bold;">online now</span></li>
<li>Registered: <span>7 years ago</span></li>
<li><a href="/blog/DawnMagnet">${img('icons/blog.png')}</a> <a href="/blog/new">Start your own blog</a>, <a href="/comments/with/DawnMagnet">Comments</a></li>
<li><a href="/usertalk">${img('actions/mail_generic.png')}</a> <a href="/usertalk">View my talks</a></li>
</ul></div></div></div>`;

const me = `<div class="roundbox sidebox borderTopRound" id="me"><div class="caption titled">→ DawnMagnet</div><div class="personal-sidebar">
<div class="avatar" style="float:right"><a href="/profile/DawnMagnet"><img src="${pic}#userpic"></a><a href="/profile/DawnMagnet" class="rated-user user-blue">DawnMagnet</a></div>
<div>${img('icons/rating-24x24.png')}Rating: <span class="user-blue">1775</span></div><div>${img('icons/star_blue_24.png')}Contribution: <span>0</span></div>
<ul>${['Settings', 'Blog', 'Teams', 'Submissions', 'Favourites', 'Groups', 'Talks', 'Contests'].map((t) => `<li><a href="/${t.toLowerCase()}">${t}</a></li>`).join('')}</ul></div></div>`;

let html = await readFile('test/fixtures/problem.html', 'utf8');
html = html
  .replace(/(<div id="pageContent"[^>]*>)[\s\S]*?(<div id="footer">)/, (_, a, b) => `${a}${card}</div></div><br style="clear:both">${b}`)
  .replace(/<div id="sidebar"[^>]*>/, (m) => m + me);

const profile = await mkdtemp(join(tmpdir(), 'cfs-profile-'));
const context = await chromium.launchPersistentContext(profile, {
  channel: 'msedge', locale: 'zh-CN', headless: false, viewport: { width: 1420, height: 720 },
  args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`, '--window-position=-2400,-2400', '--lang=zh-CN'],
});
try {
  await context.route('https://codeforces.com/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.startsWith('/codeforces.org/') || path.startsWith('/mathjax')) return route.continue();
    return route.fulfill({ contentType: 'text/html; charset=utf-8', body: html });
  });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('https://codeforces.com/profile/DawnMagnet', { waitUntil: 'domcontentloaded' });
  await page.locator('.cfs-profile').waitFor();
  assert.equal(await page.locator('.cfs-stat-card').count(), 3);
  assert.equal(await page.locator('.cfs-me-links a').count(), 8);
  assert.equal(await page.locator('.cfs-actions a').count(), 5);
  await page.waitForTimeout(2000);
  await page.screenshot({ path: 'test/shots/profile-light.png' });
  await page.locator('.cfs-lang').selectOption('zh-Hans');
  await page.locator('.cfs-stat-label', { hasText: '贡献值' }).waitFor();
  await page.getByRole('button', { name: '切换主题' }).click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test/shots/profile-zh-dark.png' });
  console.log('PASS');
} finally {
  await context.close();
  await rm(profile, { recursive: true, force: true }).catch(() => {});
}
