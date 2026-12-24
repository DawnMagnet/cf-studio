// Site-wide extras: command palette, theme toggle, link prefetching.
import { t } from './lang';
import { h } from './dom';
import { saveSettings } from './shared';

export function toggleTheme() {
  saveSettings({ theme: document.documentElement.classList.contains('cfs-dark') ? 'light' : 'dark' });
}

// Looked up when shown, in the interface language; the English name always matches too.
const pages = (): [string, string, string][] => [
  [t('比赛列表'), 'Contests', '/contests'],
  [t('题库'), 'Problemset', '/problemset'],
  [t('训练营'), 'Gym', '/gyms'],
  [t('排行榜'), 'Rating', '/ratings'],
  [t('讨论'), 'Top', '/top'],
  [t('小组'), 'Groups', '/groups'],
  [t('教育'), 'Edu', '/edu/courses'],
  [t('日历'), 'Calendar', '/calendar'],
];

function commands(query: string): [string, () => void][] {
  const q = query.trim();
  const go = (url: string) => () => location.assign(url);
  const out: [string, () => void][] = [];
  const problem = q.match(/^(\d+)\s*([a-z]\d?)$/i);
  if (problem) out.push([t('打开题目 {0}', problem[1] + problem[2].toUpperCase()), go(`/problemset/problem/${problem[1]}/${problem[2].toUpperCase()}`)]);
  if (/^\d+$/.test(q)) out.push([t('打开比赛 {0}', q), go(`/contest/${q}`)], [t('比赛 {0} 榜单', q), go(`/contest/${q}/standings`)]);
  if (/^[\w.-]{3,24}$/.test(q) && !/^\d+$/.test(q)) out.push([t('查看用户 {0}', q), go(`/profile/${q}`)]);
  for (const [local, english, url] of pages()) {
    const name = local === english ? local : `${local} ${english}`;
    if (name.toLowerCase().includes(q.toLowerCase())) out.push([name, go(url)]);
  }
  if (!q || `${t('切换深色 / 浅色主题')} theme`.toLowerCase().includes(q.toLowerCase())) out.push([t('切换深色 / 浅色主题'), toggleTheme]);
  if (!q || `${t('设置')} settings`.toLowerCase().includes(q.toLowerCase())) out.push([t('CF Studio 设置'), () => chrome.runtime.sendMessage({ type: 'options' })]);
  return out;
}

export function togglePalette() {
  const open = document.getElementById('cfs-palette');
  if (open) return open.remove();
  let items: [string, () => void][] = [];
  let selected = 0;
  const list = h('ul', { role: 'listbox' });
  const input = h('input', { placeholder: t('题号（如 4A）、比赛编号、用户名或页面…'), 'aria-label': t('命令') });
  const overlay = h('div', { id: 'cfs-palette', onclick: (e: Event) => e.target === overlay && overlay.remove() },
    h('div', { class: 'cfs-palette-box', role: 'dialog' }, input, list));
  const pick = (i: number) => {
    overlay.remove();
    items[i]?.[1]();
  };
  const render = () => {
    items = commands(input.value);
    selected = Math.min(selected, Math.max(0, items.length - 1));
    list.replaceChildren(...items.map(([label], i) =>
      h('li', { role: 'option', 'aria-selected': String(i === selected), onclick: () => pick(i) }, label)));
  };
  input.addEventListener('input', () => ((selected = 0), render()));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') overlay.remove();
    else if (e.key === 'Enter') pick(selected);
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      selected = (selected + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % Math.max(1, items.length);
      render();
    } else return;
    e.preventDefault();
  });
  document.body.append(overlay);
  render();
  input.focus();
}

/** Let the browser prefetch read-only pages when the pointer settles on a link. */
export function enablePrefetch() {
  if (!HTMLScriptElement.supports?.('speculationrules')) return;
  const rules = h('script', { type: 'speculationrules' });
  // Allow-list only: links such as logout must never be requested early.
  rules.textContent = JSON.stringify({
    prefetch: [{
      source: 'document',
      where: {
        and: [
          { href_matches: ['/contest/*', '/contests', '/problemset', '/problemset/*', '/blog/entry/*', '/profile/*', '/top', '/ratings', '/gyms'] },
          { not: { href_matches: '/*\\?*' } },
        ],
      },
      eagerness: 'moderate',
    }],
  });
  document.head.append(rules);
}
