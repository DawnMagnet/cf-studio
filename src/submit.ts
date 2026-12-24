// Submitting sends the same request as Codeforces' own form: its fields are read from the
// submit page and posted from the page's world. A hidden iframe cannot be used, because
// Codeforces removes the form from a framed submit page.
import { t } from './lang';
import { getDocument, pagePost, type ProblemRef } from './cf';
import { sleep } from './dom';

export interface Language {
  id: string;
  name: string;
}

const submitUrl = (ref: ProblemRef) => `${ref.base}/submit`;

const parseLanguages = (doc: Document): Language[] =>
  [...doc.querySelectorAll<HTMLOptionElement>('select[name="programTypeId"] option')].map((o) => ({
    id: o.value,
    name: o.textContent!.trim(),
  }));

/** The compilers Codeforces currently offers: from this page's submit box, else a submit page. */
export async function languageList(ref: ProblemRef): Promise<Language[]> {
  const here = parseLanguages(document);
  if (here.length) return here;
  for (const url of [submitUrl(ref), '/problemset/submit']) {
    const list = await getDocument(url).then((r) => parseLanguages(r.doc), () => []);
    if (list.length) return list;
  }
  return [];
}

/** Resolves with the new submission id once Codeforces accepts the code. */
export async function submitSolution(ref: ProblemRef, lang: string, source: string): Promise<string> {
  const { doc, url } = await getDocument(submitUrl(ref));
  const form = doc.querySelector<HTMLFormElement>('form.submit-form');
  if (!form) {
    throw new Error(t('打不开提交表单（实际打开的页面：{0}「{1}」）。请确认已登录，且本场比赛允许提交', url.pathname, doc.title));
  }
  if (form.querySelector('.cf-turnstile, [name="cf-turnstile-response"]')) {
    throw new Error(t('Codeforces 要求人机验证，请点“原页面”提交这一次'));
  }

  const fields: Record<string, string> = {};
  form.querySelectorAll<HTMLInputElement>('input[type="hidden"][name]').forEach((input) => (fields[input.name] = input.value));
  if (form.querySelector('[name="submittedProblemIndex"]')) fields.submittedProblemIndex = ref.index;
  else fields.submittedProblemCode = ref.contestId + ref.index;
  Object.assign(fields, { programTypeId: lang, source, tabSize: '4' });

  const target = new URL(form.getAttribute('action') || url.href, url);
  const res = await pagePost(target.pathname + target.search, fields, true);
  if (res.status !== 200) throw new Error(t('提交失败：HTTP {0}', res.status));
  const after = new DOMParser().parseFromString(res.text, 'text/html');
  const landed = new URL(res.finalUrl, location.href).pathname;
  const id = /\/(my|status)$/.test(landed) && after.querySelector('tr[data-submission-id]')?.getAttribute('data-submission-id');
  if (id) return id;
  const error = [...after.querySelectorAll('span.error')].map((e) => e.textContent!.trim()).find(Boolean);
  throw new Error(error ? `Codeforces: ${error}` : t('提交后停在了 {0}，请到“提交记录”确认是否已提交', landed));
}

export interface Verdict {
  text: string;
  ok: boolean;
  done: boolean;
  time: string;
  memory: string;
}

export async function watchVerdict(ref: ProblemRef, id: string, onChange: (v: Verdict) => void) {
  const url = ref.base === '/problemset' ? '/problemset/status?my=on' : `${ref.base}/my`;
  for (let i = 0; i < 200; i++) {
    await sleep(i < 10 ? 1500 : 4000);
    let row: Element | null;
    try {
      row = (await getDocument(url)).doc.querySelector(`tr[data-submission-id="${CSS.escape(id)}"]`);
    } catch {
      continue;
    }
    if (!row) continue;
    const cell = row.querySelector('.status-verdict-cell');
    const verdict: Verdict = {
      text: cell?.textContent?.replace(/\s+/g, ' ').trim() || 'In queue',
      ok: row.querySelector('.submissionVerdictWrapper')?.getAttribute('submissionverdict') === 'OK',
      done: cell?.getAttribute('waiting') === 'false',
      time: row.querySelector('.time-consumed-cell')?.textContent?.trim() ?? '',
      memory: row.querySelector('.memory-consumed-cell')?.textContent?.trim() ?? '',
    };
    onChange(verdict);
    if (verdict.done) return;
  }
}
