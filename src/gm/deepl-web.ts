import { t } from '../lang';
// What a reader would do by hand: open deepl.com with the text filled in, wait, read the result.
// The other half, running inside that tab, is gm/deepl-worker.ts.
declare function GM_openInTab(url: string, options: { active: boolean; insert: boolean }): { close(): void };
declare function GM_getValue(key: string): unknown;
declare function GM_deleteValue(key: string): void;

// The website takes this many characters at a time without an account.
const LIMIT = 1400;
// How long to wait for a tab to settle, and how often to look for its result.
const WAIT_MS = 30_000;
const POLL_MS = 300;
const TARGETS: Record<string, string> = { 'zh-Hans': 'zh-hans', 'zh-Hant': 'zh-hant', en: 'en-us' };

// Tabs open at the same time.
const TABS = 3;
// Requests this close together belong to one page and keep their order.
const SAME_PAGE_MS = 1000;
const waiting: { at: number; start: () => void }[] = [];
let busy = 0;

/** A free tab, ahead of anything still waiting for an earlier page. */
async function slot<T>(at: number, task: () => Promise<T>): Promise<T> {
  if (busy >= TABS) {
    await new Promise<void>((start) => {
      const older = waiting.findIndex((w) => w.at < at - SAME_PAGE_MS);
      waiting.splice(older < 0 ? waiting.length : older, 0, { at, start });
    });
  } else busy++;
  try {
    return await task();
  } finally {
    const next = waiting.shift();
    // The slot passes straight on, so nobody can slip in between.
    if (next) next.start();
    else busy--;
  }
}

async function visit(text: string, target: string): Promise<string> {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const source = /[а-яё]/i.test(text) ? 'ru' : 'en';
  // In DeepL's address "/" separates the parts and "|" ends the text, so both are escaped.
  const filled = encodeURIComponent(text.replace(/[\\/|]/g, '\\$&'));
  const tab = GM_openInTab(`https://www.deepl.com/en/translator?cfs-job=${id}#${source}/${TARGETS[target] ?? target}/${filled}`, { active: false, insert: true });
  const key = `deepl-result:${id}`;
  try {
    for (const end = Date.now() + WAIT_MS; Date.now() < end; ) {
      await new Promise((r) => setTimeout(r, POLL_MS));
      const result = GM_getValue(key);
      if (typeof result === 'string') return result;
    }
    throw new Error(t('DeepL 网页没有返回译文'));
  } finally {
    // A failed close must not hide the translation or the real error.
    try {
      tab.close();
    } catch {}
    GM_deleteValue(key);
  }
}

const lines = (text: string) => text.split('\n').map((l) => l.trim()).filter(Boolean);

async function run(texts: string[], target: string): Promise<string[]> {
  if (texts.some((t) => t.length > LIMIT)) throw new Error(t('有段落超过 DeepL 网页的字数限制'));
  // As few visits as the limit allows, one paragraph per line.
  const groups: string[][] = [];
  for (const t of texts) {
    const last = groups.at(-1);
    if (last && last.join('\n').length + t.length < LIMIT) last.push(t);
    else groups.push([t]);
  }
  const at = Date.now();
  const read = async (text: string) => lines(await slot(at, () => visit(text, target)));
  const done = await Promise.all(
    groups.map(async (group) => {
      const got = await read(group.join('\n'));
      if (got.length === group.length) return got;
      // Lines were merged or split: redo this group a paragraph at a time.
      return Promise.all(group.map(async (t) => (await read(t)).join(' ')));
    }),
  );
  return done.flat();
}

export const deeplWeb: ((texts: string[], target: string) => Promise<string[]>) | null = run;
