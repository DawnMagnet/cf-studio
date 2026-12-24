// Starting code per language: typed in here, or kept in step with a link (GitHub, Gist, any raw file).
import { t } from './lang';
import { h, toast } from './dom';
import { createEditor } from './editor';
import { FAMILIES, familyOf } from './families';
import type { Kind } from './kind';
import bundled from './templates.json';

export { familyOf };
// The CDN first: GitHub downloads are very slow or unreachable from some networks.
const RELEASED = [
  'https://cdn.jsdelivr.net/gh/DawnMagnet/cf-studio@dist/templates.json',
  'https://github.com/DawnMagnet/cf-studio/releases/latest/download/templates.json',
];
const PACK = 'templates-released';
const EVERY = 6 * 3600_000;
type Pack = Record<string, Partial<Record<Kind, string>>>;

export const kindLabel = (kind: Kind) => ({ single: t('单样例'), multi: t('多样例'), interactive: t('交互题') })[kind];

// A language's own template for a kind, and the older one that served every kind.
const codeKey = (id: string, kind: Kind) => `template:${id}:${kind}`;
const urlKey = (id: string, kind: Kind) => `template-url:${id}:${kind}`;

let pack: Pack = bundled.templates;
const builtIn = (id: string, kind: Kind) => pack[id]?.[kind] ?? FAMILIES.find((f) => f[0] === id)![3];

async function read(id: string, kind: Kind): Promise<{ code: string; url: string; fallback: string }> {
  const got = await chrome.storage.local.get([codeKey(id, kind), urlKey(id, kind), `template:${id}`, `template-url:${id}`]);
  const fallback = (got[`template:${id}`] as string | undefined) ?? builtIn(id, kind);
  const own = got[codeKey(id, kind)] as string | undefined;
  const url = own === undefined ? got[`template-url:${id}`] : got[urlKey(id, kind)];
  return { code: own ?? fallback, url: (url as string) || '', fallback };
}

/** Turns the address of a page showing a file into the address of the file itself. */
export function rawUrl(input: string): string {
  const url = new URL(input.trim());
  const local = url.hostname === '127.0.0.1' || url.hostname === 'localhost';
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) throw new Error(t('请使用 https 链接'));
  const parts = url.pathname.split('/').filter(Boolean);
  if (url.hostname === 'github.com' && parts[2] === 'blob') {
    return `https://raw.githubusercontent.com/${parts[0]}/${parts[1]}/${parts.slice(3).join('/')}`;
  }
  if (url.hostname === 'gist.github.com' && parts.length === 2) return `https://gist.githubusercontent.com/${parts[0]}/${parts[1]}/raw`;
  if (url.hostname === 'gitee.com' && parts[2] === 'blob') url.pathname = url.pathname.replace('/blob/', '/raw/');
  return url.href;
}

async function download(url: string): Promise<string> {
  const res = await chrome.runtime.sendMessage({ type: 'fetch-text', url: rawUrl(url) });
  if (!res?.ok) throw new Error(res?.error ?? t('读取链接失败'));
  const text: string = res.text;
  if (/^\s*<(!doctype|html)/i.test(text)) throw new Error(t('链接返回的是网页而不是代码，请使用原始文件（Raw）链接'));
  if (text.length > 100_000) throw new Error(t('文件太大，不像是代码模板'));
  return text.replace(/\r\n/g, '\n');
}

export function createTemplates(current: () => { family: string; kind: Kind; code: string }, apply: (code: string) => void, look: () => string, changed: (family: string, before: string, after: string) => void) {
  const refreshed = new Set<string>();

  /** Templates published with the latest release, looked for now and then. */
  const ready = (async () => {
    const saved = (await chrome.storage.local.get(PACK))[PACK] as { at: number; templates: Pack } | undefined;
    if (saved) pack = { ...bundled.templates, ...saved.templates };
    if (saved && Date.now() - saved.at < EVERY) return;
    // Not awaited: the editor never waits for the network.
    download(RELEASED[0]).catch(() => download(RELEASED[1])).then(async (text) => {
      const next = JSON.parse(text) as { format: number; templates: Pack };
      if (next.format !== 1) return;
      pack = { ...bundled.templates, ...next.templates };
      await chrome.storage.local.set({ [PACK]: { at: Date.now(), templates: next.templates } });
    }).catch(() => {}); // Offline or not reachable: the bundled ones work.
  })().catch(() => {});

  /** The template to start from. A linked one is re-read once per visit, in the background. */
  async function get(id: string, kind: Kind): Promise<string> {
    await ready;
    const { code, url } = await read(id, kind);
    if (url && !refreshed.has(`${id}:${kind}`)) {
      refreshed.add(`${id}:${kind}`);
      download(url).then(async (fresh) => {
        if (fresh === code || (await read(id, kind)).url !== url) return;
        await chrome.storage.local.set({ [codeKey(id, kind)]: fresh, [urlKey(id, kind)]: url });
        changed(id, code, fresh);
      }).catch(() => {}); // Offline or gone: the copy from last time still works.
    }
    return code;
  }

  let shown = 'cpp';
  let shownKind: Kind = 'single';
  let stored = { code: '', url: '', fallback: '' };

  const select = h('select', { class: 'cfs-select', 'aria-label': t('模板语言') }, ...FAMILIES.map(([id, label]) => h('option', { value: id }, id === 'text' ? t('其他语言') : label)));
  const kinds: Kind[] = ['single', 'multi', 'interactive'];
  const kindSelect = h('select', { class: 'cfs-select', 'aria-label': t('题目类型') }, ...kinds.map((k) => h('option', { value: k }, kindLabel(k))));
  const link = h('input', { type: 'url', class: 'cfs-input', 'aria-label': t('模板链接'), placeholder: t('可选：GitHub / Gist / Raw 链接，填了就以链接内容为准') });
  const host = h('div', { class: 'cfs-editor cfs-template-code', 'aria-label': t('模板代码') });
  // Built the first time the dialog is opened.
  let box: ReturnType<typeof createEditor> | undefined;
  const text = () => (box ??= createEditor(host, () => {}, () => {}, () => {}));
  const status = h('span', { class: 'cfs-dim' });

  const syncLink = () => {
    const linked = !!link.value.trim();
    text().setReadOnly(linked);
    host.classList.toggle('cfs-locked', linked);
  };

  async function open(id: string, kind: Kind) {
    shown = id;
    shownKind = kind;
    select.value = id;
    kindSelect.value = kind;
    await ready;
    stored = await read(id, kind);
    host.style.cssText = look();
    text().load(stored.code, id);
    link.value = stored.url;
    status.textContent = '';
    syncLink();
  }

  /** Stores what the dialog shows. Returns false if the link could not be read. */
  async function commit(force = false): Promise<boolean> {
    const id = shown;
    const kind = shownKind;
    const url = link.value.trim();
    const before = stored.code;
    let code = text().code;
    if (url === stored.url && (url ? !force : code === before)) return true;
    try {
      if (url) {
        status.textContent = t('正在读取链接…');
        code = await download(url);
        refreshed.add(`${id}:${kind}`);
      }
    } catch (e) {
      status.textContent = (e as Error).message;
      return false;
    }
    // Nothing of the user's own: keep following the released templates.
    if (!url && code === stored.fallback) await chrome.storage.local.remove([codeKey(id, kind), urlKey(id, kind)]);
    else await chrome.storage.local.set({ [codeKey(id, kind)]: code, [urlKey(id, kind)]: url });
    stored = { ...stored, code, url };
    if (shown === id && shownKind === kind && text().code !== code) text().load(code, id);
    status.textContent = t('已保存');
    changed(id, before, code);
    return true;
  }

  const button = (label: string, onclick: () => void, extra = '') => h('button', { type: 'button', class: `cfs-btn ${extra}`, onclick }, label);

  async function close() {
    // A broken link must not trap the dialog open: it is simply not saved.
    if (!(await commit())) toast(t('链接读取失败，这次的改动没有保存'), 'error');
    overlay.hidden = true;
  }

  const dialog = h('div', { class: 'cfs-dialog', role: 'dialog', 'aria-label': t('代码模板') },
    h('div', { class: 'cfs-dialog-row' }, h('strong', {}, t('代码模板')), select, kindSelect, h('span', { class: 'cfs-spacer' }), button(t('关闭'), close)),
    link,
    host,
    h('div', { class: 'cfs-dialog-row' },
      button(t('用当前代码'), () => {
        link.value = '';
        syncLink();
        text().load(current().code, shown);
      }),
      button(t('恢复默认'), () => {
        link.value = '';
        syncLink();
        text().load(stored.fallback, shown);
      }),
      button(t('套用到编辑器'), async () => {
        if (!(await commit())) return;
        apply(text().code);
        overlay.hidden = true;
        toast(t('已套用模板，Ctrl+Z 可撤销'), 'ok');
      }),
      h('span', { class: 'cfs-spacer' }),
      status,
      button(t('保存'), () => commit(true), 'cfs-primary'),
    ),
  );
  const overlay = h('div', { class: 'cfs-overlay', onpointerdown: (e: Event) => e.target === overlay && close() }, dialog);
  overlay.hidden = true;

  link.addEventListener('input', syncLink);
  const reopen = async () => {
    const next = select.value;
    const nextKind = kindSelect.value as Kind;
    if (!(await commit())) toast(t('链接读取失败，这次的改动没有保存'), 'error');
    await open(next, nextKind);
  };
  select.addEventListener('change', reopen);
  kindSelect.addEventListener('change', reopen);

  const trigger = button(t('模板'), async () => {
    await open(current().family, current().kind);
    overlay.hidden = false;
  });

  return { get, button: trigger, overlay };
}
