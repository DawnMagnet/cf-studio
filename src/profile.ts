// Redraws the profile card and the sidebar's "my account" card. The site's own links,
// rating spans and photo forms are moved into the new layout, never recreated.
import { h } from './dom';

const ICONS = {
  rating: '<path d="M3 3v18h18"/><path d="m7 14 4-4 3 3 6-6"/>',
  contribution: '<path d="M12 20s-7-4.4-9-8.8C1.6 8 3.6 4.5 7 4.5c2 0 3.6 1.1 5 3 1.4-1.9 3-3 5-3 3.4 0 5.4 3.5 4 6.7-2 4.4-9 8.8-9 8.8z"/>',
  friends: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.8a3.5 3.5 0 0 1 0 6.4M17.5 14a6.5 6.5 0 0 1 4 6"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M4.9 4.9 7 7m10 10 2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
  blog: '<path d="M4 20h4L19.5 8.500a2.800 2.800 0 0 0-4-4L4 16z"/><path d="m14 6 4 4"/>',
  comments: '<path d="M21 12a8 8 0 0 1-11.500 7.200L4 21l1.800-5.500A8 8 0 1 1 21 12z"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  link: '<path d="M7 17 17 7M9 7h8v8"/>',
};
type Icon = keyof typeof ICONS;

function icon(name: Icon): HTMLElement {
  const span = h('span', { class: 'cfs-icon', 'aria-hidden': 'true' });
  span.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
  return span;
}

function iconFor(href: string): Icon {
  if (/settings/.test(href)) return 'settings';
  if (/talk/.test(href)) return 'mail';
  if (/comments/.test(href)) return 'comments';
  if (/blog/.test(href)) return 'blog';
  if (/friend/.test(href)) return 'friends';
  if (/submissions|contests/.test(href)) return 'rating';
  return 'link';
}

function chip(a: HTMLAnchorElement): HTMLAnchorElement {
  a.classList.add('cfs-chip');
  a.querySelectorAll('img').forEach((i) => i.remove());
  a.prepend(icon(iconFor(a.getAttribute('href') ?? '')));
  return a;
}

const STATS: [string, Icon, string][] = [
  ['/icons/rating-', 'rating', 'Contest rating'],
  ['/icons/star_blue', 'contribution', 'Contribution'],
  ['/icons/star_yellow', 'friends', 'Friend of'],
];

function profileCard() {
  const box = document.querySelector('#pageContent .userbox');
  const info = box?.querySelector<HTMLElement>('.info');
  const list = info?.querySelector(':scope > ul');
  if (!box || !info || !list) return;

  const stats = h('div', { class: 'cfs-stats' });
  const meta = h('div', { class: 'cfs-meta' });
  const actions = h('div', { class: 'cfs-actions' });
  for (const li of list.querySelectorAll(':scope > li')) {
    const src = li.querySelector(':scope > img')?.getAttribute('src') ?? '';
    const links = [...li.querySelectorAll<HTMLAnchorElement>('a')].filter((a) => a.textContent!.trim());
    const stat = !links.length && STATS.find(([file]) => src.includes(file));
    if (stat) {
      const [, name, label] = stat;
      const value = li.querySelector(':scope > span:not(.smaller)') ?? h('span', {}, li.textContent!.match(/[+-]?\d+/)?.[0] ?? '');
      const note = li.querySelector('.smaller');
      stats.append(h('div', { class: 'cfs-stat-card' }, h('div', { class: 'cfs-stat-label' }, icon(name), h('span', {}, label)),
        h('div', { class: 'cfs-stat-value' }, value), note));
    } else if (links.length) {
      actions.append(...links.map(chip));
    } else {
      // Plain facts: last visit, registration date, e-mail.
      li.querySelectorAll('img').forEach((i) => i.remove());
      const text = li.textContent!;
      meta.append(h('div', {}, icon(text.includes('@') ? 'mail' : 'clock'), h('span', {}, ...li.childNodes)));
    }
  }
  list.replaceWith(stats, actions, meta);
  box.classList.add('cfs-profile');
  box.closest('.roundbox')?.classList.add('cfs-profile-card');
}

function sidebarCard() {
  const box = [...document.querySelectorAll('#sidebar .sidebox')].find((b) => b.querySelector('img[src*="/icons/rating-"]'));
  const caption = box?.querySelector('.caption');
  if (!box || !caption) return;
  const text = box.textContent!;
  const rating = text.match(/(?:Rating|Рейтинг):\s*(\d+)/)?.[1];
  const contribution = text.match(/(?:Contribution|Вклад):\s*([+-]?\d+)/)?.[1];
  const handle = [...box.querySelectorAll<HTMLAnchorElement>('a.rated-user')].find((a) => a.textContent!.trim());
  const avatar = [...box.querySelectorAll('img')].find((i) => !i.getAttribute('src')!.includes('/images/'));
  const links = [...box.querySelectorAll<HTMLAnchorElement>('li a')];
  if (!rating || !handle || !links.length) return;

  const color = [...handle.classList].find((c) => c.startsWith('user-')) ?? '';
  const body = h('div', { class: 'cfs-me' },
    h('div', { class: 'cfs-me-head' },
      avatar,
      h('div', {}, handle,
        h('div', { class: 'cfs-me-stats' },
          h('span', { title: 'Rating' }, icon('rating'), h('b', { class: color }, rating)),
          contribution !== undefined && h('span', { title: 'Contribution' }, icon('contribution'), h('b', {}, contribution))))),
    h('nav', { class: 'cfs-me-links' }, ...links.map(chip)));
  [...box.children].forEach((c) => c !== caption && !c.matches('.lt, .rt, .lb, .rb') && c.remove());
  box.append(body);
}

export function enhanceProfile() {
  profileCard();
  sidebarCard();
}
