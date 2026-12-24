// Everything that knows Codeforces URLs and markup.
import { t } from './lang';
import { sleep } from './dom';
import { problemPath, type ProblemRef } from './refs';
import { toRaw } from './statement';

export { parseProblemUrl, problemPath, type ProblemRef } from './refs';

export interface Sample {
  input: string;
  output: string;
}

export interface Problem {
  title: string;
  html: string;
  samples: Sample[];
}

export interface ProblemEntry {
  index: string;
  name: string;
  state: 'ok' | 'bad' | '';
}

export async function getDocument(url: string): Promise<{ doc: Document; url: URL }> {
  const res = await fetch(url, { credentials: 'same-origin' });
  if (!res.ok) throw new Error(t('Codeforces 返回 HTTP {0}', res.status));
  return { doc: new DOMParser().parseFromString(await res.text(), 'text/html'), url: new URL(res.url) };
}

export function preText(pre: Element): string {
  const lines = pre.querySelectorAll(':scope > div');
  if (lines.length) return [...lines].map((l) => l.textContent).join('\n') + '\n';
  const copy = pre.cloneNode(true) as Element;
  copy.querySelectorAll('br').forEach((br) => br.replaceWith('\n'));
  return copy.textContent!.replace(/^\n/, '').replace(/\n*$/, '\n');
}

export function parseProblem(doc: Document): Problem | null {
  const statement = doc.querySelector('.problem-statement');
  if (!statement) return null;
  const inputs = [...statement.querySelectorAll('.sample-test .input pre')];
  const outputs = [...statement.querySelectorAll('.sample-test .output pre')];
  return {
    title: statement.querySelector('.header .title')?.textContent?.trim() ?? '',
    html: toRaw(statement).innerHTML,
    samples: inputs.map((p, i) => ({ input: preText(p), output: outputs[i] ? preText(outputs[i]) : '' })),
  };
}

// Persistent statement cache: shown instantly, then revalidated by the caller.
const db = new Promise<IDBDatabase>((resolve, reject) => {
  const req = indexedDB.open('cf-studio', 1);
  req.onupgradeneeded = () => req.result.createObjectStore('problems');
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});

async function cacheOp<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  try {
    const store = (await db).transaction('problems', mode).objectStore('problems');
    return await new Promise<T>((resolve, reject) => {
      const req = run(store);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return undefined;
  }
}

const memory = new Map<string, { problem: Problem; at: number }>();
const pending = new Map<string, Promise<Problem>>();
const FRESH_MS = 10 * 60_000;

export function fetchProblem(ref: ProblemRef): Promise<Problem> {
  const key = problemPath(ref);
  let job = pending.get(key);
  if (!job) {
    job = (async () => {
      const { doc } = await getDocument(key);
      const problem = parseProblem(doc);
      if (!problem) throw new Error(t('无法读取题面（比赛未开始、无权限，或题面是 PDF）'));
      const entry = { problem, at: Date.now() };
      memory.set(key, entry);
      cacheOp('readwrite', (s) => s.put(entry, key));
      return problem;
    })().finally(() => pending.delete(key));
    pending.set(key, job);
  }
  return job;
}

/** Returns a cached copy when there is one; `onUpdate` fires if a stale copy turns out to differ. */
export async function getProblem(ref: ProblemRef, onUpdate?: (p: Problem) => void): Promise<Problem> {
  const key = problemPath(ref);
  const hit = memory.get(key) ?? ((await cacheOp('readonly', (s) => s.get(key))) as { problem: Problem; at: number } | undefined);
  if (!hit) return fetchProblem(ref);
  memory.set(key, hit);
  if (Date.now() - hit.at > FRESH_MS) {
    fetchProblem(ref).then(
      (p) => p.html !== hit.problem.html && onUpdate?.(p),
      () => {},
    );
  }
  return hit.problem;
}

/** One request at a time with a gap: Codeforces throttles bursts. */
export async function preload(refs: ProblemRef[], each: (ref: ProblemRef, p: Problem) => void) {
  for (const ref of refs) {
    try {
      const cached = memory.has(problemPath(ref));
      const p = await getProblem(ref);
      each(ref, p);
      p.html.match(/src="[^"]+"/g)?.forEach((s) => (new Image().src = s.slice(5, -1)));
      if (!cached) await sleep(400);
    } catch {
      await sleep(2000);
    }
  }
}

export async function contestProblems(ref: ProblemRef): Promise<ProblemEntry[]> {
  // A problemset address has no contest page of its own; its siblings are listed on the contest's.
  const { doc } = await getDocument(ref.base === '/problemset' ? `/contest/${ref.contestId}` : ref.base);
  return [...doc.querySelectorAll('table.problems tr')].flatMap((tr) => {
    const link = tr.querySelector('td.id a');
    if (!link) return [];
    return [{
      index: link.textContent!.trim(),
      name: tr.querySelector('td:nth-child(2) a')?.textContent?.trim() ?? '',
      state: tr.classList.contains('accepted-problem') ? 'ok' as const : tr.classList.contains('rejected-problem') ? 'bad' as const : '' as const,
    }];
  });
}

export function csrfToken(): string {
  return (
    document.querySelector('meta[name="X-Csrf-Token"]')?.getAttribute('content') ??
    document.querySelector('span.csrf-token')?.getAttribute('data-csrf') ??
    ''
  );
}


let requests = 0;

/** POST through the page (bridge.ts), so it looks exactly like Codeforces' own requests. */
export function pagePost(url: string, fields: Record<string, string>, multipart = false): Promise<{ status: number; text: string; finalUrl: string }> {
  const id = ++requests;
  return new Promise((resolve, reject) => {
    const done = (event: Event) => {
      const reply = JSON.parse((event as CustomEvent<string>).detail);
      if (reply.id !== id) return;
      clearTimeout(timer);
      document.removeEventListener('cfs:posted', done);
      resolve(reply);
    };
    const timer = setTimeout(() => {
      document.removeEventListener('cfs:posted', done);
      reject(new Error(t('请求超时')));
    }, 60_000);
    document.addEventListener('cfs:posted', done);
    const body = new URLSearchParams({ csrf_token: csrfToken(), ...fields }).toString();
    document.dispatchEvent(new CustomEvent('cfs:post', { detail: JSON.stringify({ id, url, body, multipart }) }));
  });
}

async function customTestCall(fields: Record<string, string>): Promise<any> {
  const { status, text } = await pagePost('/data/customtest', fields);
  if (status !== 200) throw new Error(t('自定义测试失败：HTTP {0}（请确认已登录，必要时刷新页面）', status));
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(t('自定义测试返回的不是数据，请确认已登录后刷新页面'));
  }
}

export async function runOnJudge(source: string, lang: string, input: string): Promise<{ verdict: string; output: string; stat: string }> {
  const started = await customTestCall({ action: 'submitSourceCode', programTypeId: lang, sourceCode: source, input, tabSize: '4', output: '', communityCode: '' });
  const id = started.customTestSubmitId;
  if (!id) {
    const reason = Object.entries(started).find(([k]) => k.startsWith('error'))?.[1];
    throw new Error(reason ? `Codeforces: ${reason}` : t('Codeforces 拒绝了运行请求，返回内容：{0}', JSON.stringify(started).slice(0, 200)));
  }
  for (let i = 0; i < 60; i++) {
    await sleep(i < 4 ? 500 : 1200);
    const r = await customTestCall({ action: 'getVerdict', customTestSubmitId: String(id) });
    if (r.stat) return { verdict: r.verdict, output: String(r.output ?? '').replace(/\r\n/g, '\n'), stat: r.stat };
  }
  throw new Error(t('运行超时，请稍后重试'));
}

export interface Submission {
  id: string;
  href: string;
  when: string;
  lang: string;
  verdict: string;
  ok: boolean;
  time: string;
  memory: string;
}

/** The signed-in user's recent submissions for one problem, newest first. */
export async function mySubmissions(ref: ProblemRef): Promise<Submission[]> {
  const base = ref.base === '/problemset' ? `/contest/${ref.contestId}` : ref.base;
  const { doc, url } = await getDocument(`${base}/my`);
  if (!url.pathname.endsWith('/my')) throw new Error(t('看不到提交记录：请确认已登录'));
  const text = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  return [...doc.querySelectorAll('table.status-frame-datatable tr[data-submission-id]')].flatMap((tr) => {
    const problem = tr.querySelector('a[href*="/problem/"]')?.getAttribute('href') ?? '';
    if (problem.split('/problem/')[1]?.toUpperCase() !== ref.index.toUpperCase()) return [];
    const id = tr.getAttribute('data-submission-id')!;
    const cells = tr.querySelectorAll(':scope > td');
    return [{
      id,
      href: `${base}/submission/${id}`,
      when: text(cells[1]),
      lang: text(cells[4]),
      verdict: text(tr.querySelector('.status-verdict-cell')),
      ok: tr.querySelector('.submissionVerdictWrapper')?.getAttribute('submissionverdict') === 'OK',
      time: text(tr.querySelector('.time-consumed-cell')),
      memory: text(tr.querySelector('.memory-consumed-cell')),
    }];
  });
}

/** The request the site's own "view source" popup makes; the submission page itself can answer 403. */
export async function submissionSource(id: string): Promise<string> {
  const { status, text } = await pagePost('/data/submitSource', { submissionId: id });
  if (status !== 200) throw new Error(t('读取代码失败：HTTP {0}，收起后再展开可重试', status));
  const source = JSON.parse(text).source;
  if (typeof source !== 'string') throw new Error(t('Codeforces 没有返回这份代码'));
  return source.replace(/\r\n/g, '\n');
}
