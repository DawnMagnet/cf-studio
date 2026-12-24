// The connection to cph-ng, readable from the userscript manager's menu.
import { t } from '../lang';
import { cphMenuClick, watchCphStatus } from '../cph-router';

declare function GM_registerMenuCommand(name: string, fn: () => void): string | number;
declare function GM_unregisterMenuCommand(id: string | number): void;

let shown = '';
let id: string | number | undefined;

watchCphStatus((s) => {
  const label = !s.enabled ? t('⚪ cph-ng：已关闭接收提交')
    : !s.connected ? t('🔴 cph-ng：未连接（点击重试）')
    : s.active ? t('🟢 cph-ng：已连接，提交发到此标签页')
    : t('🟡 cph-ng：已连接，点击让提交发到此标签页');
  if (label === shown || typeof GM_unregisterMenuCommand !== 'function') return;
  if (id !== undefined) GM_unregisterMenuCommand(id);
  shown = label;
  id = GM_registerMenuCommand(label, cphMenuClick);
});
