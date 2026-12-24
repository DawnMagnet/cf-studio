// "Send to cph-ng": problems are read from Codeforces' markup and handed to the
// background worker, which can reach the router on localhost.
import { t } from './lang';
import { contestProblems, getDocument, parseProblem, type Problem } from './cf';
import { h, sleep, toast } from './dom';
import { problemPath, type ProblemRef } from './refs';
import type { CompanionProblem, CphStatus } from './shared';

// The light on every "send to cph-ng" button: green while the router is reachable.
let light: CphStatus | undefined;

function paint(button: Element) {
  if (!light) return;
  button.classList.toggle('cfs-cph-on', light.connected);
  // With receiving switched off there is no connection to judge by, and sending still works.
  button.classList.toggle('cfs-cph-off', light.enabled && !light.connected);
  button.setAttribute('title', !light.enabled ? t('把题目和样例发送到 CPH-NG（接收提交已在设置中关闭）')
    : !light.connected ? t('未连接 cph-ng：请在 VS Code 中启用 CPH-NG')
    : light.active ? t('已连接 cph-ng：点击发送题目和样例')
    : t('已连接 cph-ng（提交发给了另一个标签页或浏览器）：点击发送题目和样例'));
}

async function refresh() {
  const buttons = document.querySelectorAll('.cfs-cph-btn');
  if (!buttons.length || document.hidden) return;
  light = await chrome.runtime.sendMessage({ type: 'cph-light' }).catch(() => light);
  buttons.forEach(paint);
}

let polling = false;

export function cphButton(label: string, onClick: () => void) {
  const text = h('span', {}, label);
  const button = h('button', { class: 'cfs-btn cfs-cph-btn', onclick: onClick }, h('span', { class: 'cfs-dot', 'aria-hidden': 'true' }), text);
  paint(button);
  if (!polling) {
    polling = true;
    setInterval(refresh, 1500);
  }
  // Once the caller has put it on the page.
  setTimeout(refresh, 100);
  return { button, text };
}

/** The number in a header cell: "2 seconds", "2s" (shortened by us) and "256 megabytes" alike. */
function headerNumber(header: Element, selector: string): number {
  const cell = header.querySelector(selector);
  const own = [...(cell?.childNodes ?? [])].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent).join('');
  return parseFloat(own.replace(',', '.')) || 0;
}

function ioFile(header: Element, selector: string): string | undefined {
  const cell = header.querySelector(selector)?.cloneNode(true) as Element | undefined;
  cell?.querySelector('.property-title')?.remove();
  const name = cell?.textContent?.trim() ?? '';
  return /^\S+\.\w+$/.test(name) ? name : undefined;
}

export function companionProblem(ref: ProblemRef, problem: Problem, contestName: string): CompanionProblem {
  const statement = new DOMParser().parseFromString(problem.html, 'text/html');
  const header = statement.querySelector('.header') ?? statement.body;
  const interactive = [...statement.querySelectorAll('.section-title')].some((t) => /interaction|протокол/i.test(t.textContent!));
  const input = ioFile(header, '.input-file');
  const output = ioFile(header, '.output-file');
  const taskClass = problem.title.split(/[^A-Za-z0-9]+/).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join('');
  return {
    name: problem.title || `${ref.contestId}${ref.index}`,
    group: contestName ? `Codeforces - ${contestName}` : 'Codeforces',
    url: location.origin + problemPath(ref),
    interactive,
    memoryLimit: headerNumber(header, '.memory-limit') || 256,
    timeLimit: Math.round((headerNumber(header, '.time-limit') || 2) * 1000),
    tests: problem.samples.map(({ input, output }) => ({ input, output })),
    testType: 'single',
    input: input ? { type: 'file', fileName: input } : { type: 'stdin' },
    output: output ? { type: 'file', fileName: output } : { type: 'stdout' },
    languages: { java: { mainClass: 'Main', taskClass: /^[A-Za-z]/.test(taskClass) ? taskClass : `Task${taskClass}` } },
  };
}

/** The contest's title as shown in the right sidebar. */
const contestName = (doc: Document) => doc.querySelector('#sidebar .rtable th a, .rtable th a[href*="/contest/"], .rtable th a[href*="/gym/"]')?.textContent?.trim() ?? '';

async function deliver(problems: CompanionProblem[]) {
  const res = await chrome.runtime.sendMessage({ type: 'cph-send', problems });
  if (!res?.ok) throw new Error(res?.error ?? t('发送失败'));
}

export async function sendProblem(ref: ProblemRef, problem: Problem, doc: Document = document) {
  try {
    await deliver([companionProblem(ref, problem, contestName(doc))]);
    toast(t('已发送到 cph-ng：{0}', problem.title), 'ok');
  } catch (e) {
    toast((e as Error).message, 'error');
  }
}

/** All problems of a contest as one batch, so cph-ng imports them together. */
export async function sendContest(base: string, progress: (text: string) => void) {
  const contestId = base.match(/\d+$/)![0];
  const entries = await contestProblems({ base, contestId, index: '' });
  if (!entries.length) throw new Error(t('没有读到题目列表（比赛未开始或无权限）'));
  const name = contestName(document) || contestName((await getDocument(base)).doc);
  const found: CompanionProblem[] = [];
  const failed: string[] = [];
  for (const [i, { index }] of entries.entries()) {
    progress(t('读取 {0}/{1}…', i + 1, entries.length));
    const ref = { base, contestId, index };
    try {
      const { doc } = await getDocument(problemPath(ref));
      const problem = parseProblem(doc);
      if (!problem) throw new Error('no statement');
      found.push(companionProblem(ref, problem, name));
    } catch {
      failed.push(index);
    }
    // Codeforces throttles bursts.
    if (i < entries.length - 1) await sleep(400);
  }
  if (!found.length) throw new Error(t('题面都读取失败（可能是 PDF 题面）'));
  await deliver(found);
  toast(t('已发送 {0} 道题到 cph-ng', found.length) + (failed.length ? t('；{0} 读取失败', failed.join(', ')) : ''), failed.length ? 'info' : 'ok');
}

/** The button above the problem table of a contest page. */
export function enhanceContestPage() {
  const base = location.pathname.match(/^((?:\/group\/[^/]+)?\/(?:contest|gym)\/\d+)\/?$/)?.[1];
  const table = document.querySelector('#pageContent table.problems');
  if (!base || !table) return;
  const label = t('整场发送到 cph-ng');
  const { button, text } = cphButton(label, async () => {
    button.disabled = true;
    try {
      await sendContest(base, (progress) => (text.textContent = progress));
    } catch (e) {
      toast((e as Error).message, 'error');
    }
    button.disabled = false;
    text.textContent = label;
  });
  (table.closest('.datatable') ?? table).before(h('div', { class: 'cfs-problem-actions' }, button));
}
