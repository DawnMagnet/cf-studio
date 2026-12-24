import { lang, LANGS, setLang, t } from './lang';
import { loadSettings, saveSettings, type CphStatus, type Settings } from './shared';

/** Wires the settings form found under `root` (the options page, or the userscript's dialog). */
export function initOptions(root: Document | ShadowRoot) {
  const form = root.querySelector('form')!;
  const status = root.querySelector<HTMLElement>('#status')!;
  const fields = [...form.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[name]')];
  const openaiBox = root.querySelector<HTMLElement>('[data-openai]')!;
  const deeplBox = root.querySelector<HTMLElement>('[data-deepl]')!;
  const deeplxBox = root.querySelector<HTMLElement>('[data-deeplx]')!;

  // Language names are shown as their own speakers write them.
  for (const name of ['uiLang', 'targetLang']) {
    form.querySelector(`[name=${name}]`)!.append(...Object.entries(LANGS).map(([id, label]) => new Option(label, id)));
  }
  // The page is written in Chinese; its strings are remembered so they can be worded again.
  const walker = document.createTreeWalker(root.querySelector('form')!.parentNode!, NodeFilter.SHOW_TEXT);
  const texts: [Node, string][] = [];
  while (walker.nextNode()) {
    const source = walker.currentNode.textContent!.trim();
    if (/[\u4e00-\u9fff]/.test(source) && !walker.currentNode.parentElement!.closest('script, style, [name$=Lang]:not([value=auto])')) texts.push([walker.currentNode, source]);
  }
  const reword = () => {
    for (const [node, source] of texts) node.textContent = `${t(source)} `;
  };

  const cph = root.querySelector<HTMLElement>('[data-cph-status]')!;
  const activate = root.querySelector<HTMLButtonElement>('[data-cph-activate]')!;
  activate.addEventListener('click', () => chrome.runtime.sendMessage({ type: 'cph-activate' }));
  async function refresh() {
    const s: CphStatus | undefined = await chrome.runtime.sendMessage({ type: 'cph-status' });
    if (!s) return;
    const state = !s.enabled ? t('已关闭') : !s.connected ? t('未连接（VS Code 里的 CPH-NG 没有运行？）') : s.active ? t('已连接，提交会发到这里') : t('已连接，但提交发给了另一个浏览器或标签页');
    cph.textContent = s.error ? t('{0}。上次错误：{1}', state, s.error) : state;
    activate.hidden = !s.connected || s.active;
  }
  refresh();
  // The userscript's dialog can be closed; its timer goes with it.
  const timer = setInterval(() => (cph.isConnected ? refresh() : clearInterval(timer)), 2000);

  loadSettings().then((s) => {
    reword();
    for (const f of fields) {
      const value = s[f.name as keyof Settings];
      if (f instanceof HTMLInputElement && f.type === 'checkbox') f.checked = value as boolean;
      else f.value = String(value);
    }
    openaiBox.hidden = s.provider !== 'openai';
    deeplBox.hidden = s.provider !== 'deepl';
    deeplxBox.hidden = s.provider !== 'deeplx';
  });

  form.addEventListener('submit', (e) => e.preventDefault());
  form.addEventListener('change', async (e) => {
    const f = e.target as HTMLInputElement;
    const value = f.type === 'checkbox' ? f.checked : f.type === 'number' ? Math.round(Math.min(+(f as HTMLInputElement).max, Math.max(+(f as HTMLInputElement).min, +f.value || +(f as HTMLInputElement).min))) : f.value.trim();
    if (f.name === 'openaiBase' || (f.name === 'deeplxUrl' && value)) {
      // A custom endpoint needs its host permission, granted here by the user's gesture.
      try {
        const url = new URL(f.value);
        if (!(await chrome.permissions.request({ origins: [`${url.protocol}//${url.hostname}/*`] }))) {
          status.textContent = t('未获得访问该地址的权限');
          return;
        }
      } catch {
        status.textContent = t('接口地址无效');
        return;
      }
    }
    let patch: Partial<Settings> = { [f.name]: value };
    if (f.name === 'uiLang') {
      const chosen = value as Settings['uiLang'];
      setLang(chosen);
      patch = { uiLang: chosen, targetLang: lang };
    }
    const next = await saveSettings(patch);
    if (f.name === 'uiLang') {
      reword();
      form.querySelector<HTMLSelectElement>('[name=targetLang]')!.value = next.targetLang;
    }
    openaiBox.hidden = next.provider !== 'openai';
    deeplBox.hidden = next.provider !== 'deepl';
    deeplxBox.hidden = next.provider !== 'deeplx';
    status.textContent = t('已保存，刷新 Codeforces 页面后生效');
  });
}
