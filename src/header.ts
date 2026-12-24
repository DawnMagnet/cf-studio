// Redraws the top bar and both navigation levels. The site's own links and forms are
// moved rather than recreated (logout, search and CSRF keep working), and its class
// names are dropped so none of the legacy CSS or sliding-highlight script applies.
import { lang, t, type Lang } from './lang';
import { chooseLang, languageSelect } from './lang-switch';
import { h } from './dom';
import { togglePalette, toggleTheme } from './site';

async function switchLanguage(next: Lang) {
  const url = new URL(location.href);
  url.searchParams.set('locale', await chooseLang(next));
  location.assign(url);
}

/** The initial stays until the photo is known. It is read from the profile page at most once a day. */
async function showPhoto(avatar: HTMLElement, profile: string) {
  const key = `cfs-photo:${profile}`;
  const show = (src: string) => avatar.replaceChildren(h('img', { src, alt: '' }));
  let saved: { src: string; at: number } | null = null;
  try {
    saved = JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    // Unreadable: fetched again below.
  }
  if (saved) show(saved.src);
  if (saved && Date.now() - saved.at < 86_400_000) return;
  try {
    const html = await (await fetch(profile)).text();
    const src = new DOMParser().parseFromString(html, 'text/html').querySelector('.title-photo img[src*="userpic"]')?.getAttribute('src');
    if (!src) return;
    show(src);
    localStorage.setItem(key, JSON.stringify({ src, at: Date.now() }));
  } catch {
    // Offline: keep what is shown.
  }
}

function topBar(russian: boolean) {
  const header = document.querySelector('#header');
  if (!header) return;
  const brand = header.querySelector('a[href="/"]') ?? h('a', { href: '/' });
  brand.className = 'cfs-brand';
  brand.setAttribute('aria-label', 'Codeforces');
  brand.replaceChildren(h('i'), h('i'), h('i'), 'Codeforces');

  const links = [...header.querySelectorAll<HTMLAnchorElement>('.lang-chooser a')].filter(
    (a) => !a.querySelector('img[src*="/flags/"]'),
  );
  const account = h('div', { class: 'cfs-account' });
  for (const link of links) {
    if (link.getAttribute('href')?.startsWith('/profile/')) {
      link.classList.add('cfs-user');
      const handle = link.textContent!.trim();
      const avatar = h('span', { class: 'cfs-avatar', 'aria-hidden': 'true' }, handle.charAt(0).toUpperCase());
      link.prepend(avatar);
      showPhoto(avatar, link.getAttribute('href')!);
    } else link.classList.add('cfs-btn', 'cfs-ghost');
    account.append(link);
  }

  header.replaceChildren(
    brand,
    h('div', { class: 'cfs-header-tools' },
      h('button', { type: 'button', class: 'cfs-btn', onclick: togglePalette, title: 'Ctrl+K' }, t('搜索 / 跳转'), h('kbd', {}, 'Ctrl K')),
      languageSelect(switchLanguage, russian && lang === 'en' ? 'ru' : lang),
      h('button', { type: 'button', class: 'cfs-btn cfs-square', onclick: toggleTheme, title: t('切换主题'), 'aria-label': t('切换主题') }, '◐'),
      account,
    ),
  );
}

function mainNav() {
  const box = document.querySelector('.menu-box');
  const list = box?.querySelector('ul');
  if (!box || !list) return;
  box.className = 'cfs-mainnav';
  list.className = 'cfs-navlist';
  const form = box.querySelector('form');
  form?.querySelector('input.search')?.setAttribute('aria-label', 'Search');
  box.replaceChildren(list, ...(form ? [form] : []));
}

function subNav() {
  for (const menu of document.querySelectorAll('.second-level-menu')) {
    // The problem set has two groups in one menu, separated by a "|".
    const lists = [...menu.querySelectorAll(':scope > ul')];
    if (!lists.length) continue;
    menu.className = 'cfs-subnav';
    menu.querySelectorAll(':scope > span').forEach((s) => s.textContent!.trim() === '|' && s.remove());
    for (const list of lists) {
      list.className = 'cfs-subnav-list';
      list.querySelectorAll('li').forEach((li) => {
        if (li.classList.contains('backLava')) li.remove();
        else if (!li.querySelector('a')) li.className = 'cfs-sep';
      });
      // Some groups mark the open page only with the sliding highlight's class.
      if (!list.querySelector('li.current')) list.querySelector('li.selectedLava')?.classList.add('current');
    }
  }
}

/** The ratings filters float on two rows of their own; they belong at the end of the tab row. */
function ratingFilters() {
  const form = document.querySelector('#locationSelect');
  const box = form?.parentElement;
  const tabs = document.querySelector('#pageContent .cfs-subnav');
  if (!box || !tabs) return;
  box.removeAttribute('style');
  box.className = 'cfs-filters';
  tabs.append(box);
  document.querySelector('#pageContent > br.clearfix')?.remove();
}

export function enhanceHeader() {
  const russian = /Главная/.test(document.querySelector('.menu-box')?.textContent ?? '');
  topBar(russian);
  mainNav();
  subNav();
  ratingFilters();
}
