// "My submissions" for the problem open in the editor, with their source code.
import { t } from './lang';
import * as cf from './cf';
import { h, toast } from './dom';

export function createHistory(ref: () => cf.ProblemRef, useCode: (code: string) => void) {
  const panel = h('div', { class: 'cfs-panel-body cfs-history' });
  const sources = new Map<string, string>();
  let generation = 0;

  async function source(item: cf.Submission) {
    let code = sources.get(item.id);
    if (code === undefined) sources.set(item.id, (code = await cf.submissionSource(item.id)));
    return code;
  }

  function row(item: cf.Submission) {
    const code = h('pre', { class: 'cfs-io cfs-source' }, t('加载代码…'));
    let text = '';
    // Nothing to load or copy until the code has arrived.
    const useBtn = h('button', { class: 'cfs-copy', disabled: true, onclick: () => (useCode(text), toast(t('已载入编辑器，Ctrl+Z 可撤销'), 'ok')) }, t('载入编辑器'));
    const copyBtn = h('button', { class: 'cfs-copy', disabled: true, onclick: () => navigator.clipboard.writeText(text).then(() => toast(t('已复制'), 'ok')) }, t('复制'));
    const details = h('details', { class: `cfs-test ${item.ok ? 'cfs-ok' : 'cfs-bad'}` },
      h('summary', {},
        h('span', { class: 'cfs-stat' }, item.verdict),
        h('span', { class: 'cfs-dim' }, `${item.lang} · ${item.time} · ${item.memory} · ${item.when}`)),
      h('div', { class: 'cfs-source-actions' },
        useBtn,
        copyBtn,
        h('a', { class: 'cfs-dim', href: item.href, target: '_blank', rel: 'noreferrer' }, `#${item.id} ↗`)),
      code);
    details.addEventListener('toggle', async () => {
      if (!details.open || text) return;
      try {
        text = await source(item);
        code.textContent = text;
        useBtn.disabled = copyBtn.disabled = false;
      } catch (e) {
        code.textContent = (e as Error).message;
      }
    });
    return details;
  }

  async function refresh() {
    const current = ++generation;
    const target = ref();
    panel.replaceChildren(h('div', { class: 'cfs-loading' }, t('加载提交记录…')));
    try {
      const list = await cf.mySubmissions(target);
      if (current !== generation) return;
      panel.replaceChildren(...(list.length ? list.map(row) : [h('div', { class: 'cfs-loading' }, t('这道题还没有提交记录'))]));
    } catch (e) {
      if (current === generation) panel.replaceChildren(h('div', { class: 'cfs-loading' }, (e as Error).message));
    }
  }

  return { panel, refresh };
}
