// Starting code per language: typed in here, or kept in step with a link (GitHub, Gist, any raw file).
import { t } from './lang';
import { h, toast } from './dom';
import { createEditor } from './editor';
import { FAMILIES, familyOf } from './families';

export { familyOf };
const builtIn = (id: string) => FAMILIES.find((f) => f[0] === id)![3];

const codeKey = (id: string) => `template:${id}`;
const urlKey = (id: string) => `template-url:${id}`;

async function read(id: string): Promise<{ code: string; url: string }> {
  const got = await chrome.storage.local.get([codeKey(id), urlKey(id)]);
  return { code: (got[codeKey(id)] as string | null | undefined) ?? builtIn(id), url: (got[urlKey(id)] as string) || '' };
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

export function createTemplates(current: () => { family: string; code: string }, apply: (code: string) => void, look: () => string, changed: (family: string, before: string, after: string) => void) {
  const refreshed = new Set<string>();

  /** The template to start from. A linked one is re-read once per visit, in the background. */
  async function get(id: string): Promise<string> {
    const { code, url } = await read(id);
    if (url && !refreshed.has(id)) {
      refreshed.add(id);
      download(url).then(async (fresh) => {
        if (fresh === code || (await read(id)).url !== url) return;
        await chrome.storage.local.set({ [codeKey(id)]: fresh });
        changed(id, code, fresh);
      }).catch(() => {}); // Offline or gone: the copy from last time still works.
    }
    return code;
  }

  let shown = 'cpp';
  let stored = { code: '', url: '' };

  const select = h('select', { class: 'cfs-select', 'aria-label': t('模板语言') }, ...FAMILIES.map(([id, label]) => h('option', { value: id }, id === 'text' ? t('其他语言') : label)));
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

  async function open(id: string) {
    shown = id;
    select.value = id;
    stored = await read(id);
    host.style.cssText = look();
    text().load(stored.code, id);
    link.value = stored.url;
    status.textContent = '';
    syncLink();
  }

  /** Stores what the dialog shows. Returns false if the link could not be read. */
  async function commit(force = false): Promise<boolean> {
    const id = shown;
    const url = link.value.trim();
    const before = stored.code;
    let code = text().code;
    if (url === stored.url && (url ? !force : code === before)) return true;
    try {
      if (url) {
        status.textContent = t('正在读取链接…');
        code = await download(url);
        refreshed.add(id);
      }
    } catch (e) {
      status.textContent = (e as Error).message;
      return false;
    }
    await chrome.storage.local.set({ [codeKey(id)]: code, [urlKey(id)]: url });
    stored = { code, url };
    if (shown === id && text().code !== code) text().load(code, id);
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
    h('div', { class: 'cfs-dialog-row' }, h('strong', {}, t('代码模板')), select, h('span', { class: 'cfs-spacer' }), button(t('关闭'), close)),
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
        text().load(builtIn(shown), shown);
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
  select.addEventListener('change', async () => {
    const next = select.value;
    if (!(await commit())) toast(t('链接读取失败，这次的改动没有保存'), 'error');
    await open(next);
  });

  const trigger = button(t('模板'), async () => {
    await open(current().family);
    overlay.hidden = false;
  });

  return { get, button: trigger, overlay };
}
