// Screenshots of list pages (light and dark) for eyeballing the theme. Fetch the HTML
// into test/fixtures/{contests,problemset,standings}.html first.
import { chromium } from 'playwright-core';
import { mkdtemp, mkdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const dist = resolve('dist');
await mkdir('test/shots', { recursive: true });
const profile = await mkdtemp(join(tmpdir(), 'cfs-visual-'));
const context = await chromium.launchPersistentContext(profile, {
  channel: 'msedge', locale: 'zh-CN', headless: false, viewport: { width: 1360, height: 860 },
  args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`, '--window-position=-2400,-2400', '--lang=zh-CN'],
});
try {
  await context.route('https://codeforces.com/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.startsWith('/codeforces.org/') || path.startsWith('/mathjax')) return route.continue();
    const name = { '/contests': 'contests', '/problemset': 'problemset', '/contest/4/standings': 'standings' }[path];
    if (!name) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ contentType: 'text/html; charset=utf-8', body: await readFile(`test/fixtures/${name}.html`, 'utf8') });
  });
  const page = context.pages()[0] ?? (await context.newPage());
  for (const scheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: scheme });
    for (const path of ['/contests', '/problemset', '/contest/4/standings']) {
      await page.goto(`https://codeforces.com${path}`, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(3500);
      await page.screenshot({ path: `test/shots/${path.split('/').at(-1)}-${scheme}.png` });
    }
  }
} finally {
  await context.close();
  await rm(profile, { recursive: true, force: true }).catch(() => {});
}
