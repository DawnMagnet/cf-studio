// A submit page opened for a cph-ng request: fill in Codeforces' own form and send it.
// A real tab, so a CAPTCHA or an error from Codeforces is in front of the user.
import { t } from './lang';
import { h, sleep, toast } from './dom';
import { familyOf, guessFamily } from './families';
import type { ProblemRef } from './refs';
import { loadSettings } from './shared';

const PREFIX = '#cfs-cph=';
const EXPIRES = 10 * 60_000;

interface Pending {
  ref: ProblemRef;
  sourceCode: string;
  at: number;
}

/** Preferred compilers, best first, when neither the user nor the page suggests one. */
const PREFERRED: Record<string, RegExp[]> = {
  cpp: [/g\+\+23/i, /g\+\+20/i, /g\+\+17/i],
  python: [/^python 3/i, /pypy 3/i],
  java: [/java 21/i],
};

async function chooseLanguage(select: HTMLSelectElement, source: string): Promise<boolean> {
  const family = guessFamily(source);
  if (!family) return false;
  const options = [...select.options].filter((o) => familyOf(o.textContent!.trim()) === family);
  if (!options.length) return false;
  // What was last picked in CF Studio's editor, else what Codeforces remembers, else a sensible default.
  const key = `lang:${family}`;
  const saved = (await chrome.storage.local.get(key))[key];
  const current = options.find((o) => o.value === select.value);
  const best =
    options.find((o) => o.value === saved) ??
    current ??
    (PREFERRED[family] ?? []).map((re) => options.find((o) => re.test(o.textContent!.trim()))).find(Boolean) ??
    options.at(-1)!;
  select.value = best.value;
  select.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}

/** Codeforces' code box is an ACE editor in the page's world (see bridge.ts). */
async function fillSource(textarea: HTMLTextAreaElement, source: string) {
  document.documentElement.setAttribute('data-cfs-source', source);
  for (let i = 0; i < 25 && document.documentElement.hasAttribute('data-cfs-source'); i++) {
    document.dispatchEvent(new Event('cfs:fill'));
    if (document.documentElement.hasAttribute('data-cfs-source')) await sleep(100);
  }
  document.documentElement.removeAttribute('data-cfs-source');
  // Set directly as well: this is what the form sends.
  textarea.value = source;
}

export async function fillFromCph() {
  if (!location.hash.startsWith(PREFIX)) return;
  const key = `cph:pending:${location.hash.slice(PREFIX.length)}`;
  const pending = (await chrome.storage.local.get(key))[key] as Pending | null | undefined;
  if (!pending) return;
  const form = document.querySelector<HTMLFormElement>('form.submit-form');
  const textarea = form?.querySelector<HTMLTextAreaElement>('#sourceCodeTextarea, textarea[name="source"]');
  const select = form?.querySelector<HTMLSelectElement>('select[name="programTypeId"]');
  if (!form || !textarea || !select) {
    toast(t('cph-ng 提交失败：没有看到提交表单。请确认已登录且比赛允许提交，然后在 VS Code 里重新提交'), 'error');
    return;
  }
  // Used once: reloading this page must not submit again.
  await chrome.storage.local.set({ [key]: null });
  history.replaceState(history.state, '', location.pathname + location.search);
  if (Date.now() - pending.at > EXPIRES) return toast(t('这次 cph-ng 提交已过期，请在 VS Code 里重新提交'), 'error');

  const { ref, sourceCode } = pending;
  const note = (text: string) => {
    form.querySelector('.cfs-cph-note')?.remove();
    form.prepend(h('p', { class: 'cfs-cph-note', role: 'status' }, text));
  };
  const index = form.querySelector<HTMLSelectElement>('select[name="submittedProblemIndex"]');
  const code = form.querySelector<HTMLInputElement>('input[name="submittedProblemCode"]');
  if (index) {
    index.value = ref.index;
    if (index.value !== ref.index) return note(t('cph-ng：这个页面上没有题目 {0}，没有提交', ref.index));
    index.dispatchEvent(new Event('change', { bubbles: true }));
  } else if (code) code.value = ref.contestId + ref.index;
  else return note(t('cph-ng：找不到题号输入框，没有提交'));

  const known = await chooseLanguage(select, sourceCode);
  await fillSource(textarea, sourceCode);
  if (!known) return note(t('cph-ng：认不出代码的语言，请选好语言后点提交'));
  if (!(await loadSettings()).cphAutoSubmit) return note(t('cph-ng：代码已填好，确认后点提交'));

  const captcha = () => form.querySelector<HTMLInputElement>('[name="cf-turnstile-response"]');
  if (form.querySelector('.cf-turnstile') || captcha()) {
    note(t('cph-ng：请完成人机验证，完成后自动提交'));
    for (let i = 0; !captcha()?.value; i++) {
      if (i > 600) return note(t('cph-ng：人机验证超时，请手动点提交'));
      await sleep(500);
    }
  }
  const button = form.querySelector<HTMLInputElement>('input[type="submit"], button[type="submit"], .submit');
  if (!button) return note(t('cph-ng：找不到提交按钮，请手动提交'));
  note(t('cph-ng：正在提交…'));
  button.disabled = false;
  button.click();
}
