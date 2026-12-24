// Replaces the browser's own list for every single-choice <select>. The select itself stays
// (value, change events, the site's scripts), only the popup is ours.
import { h } from './dom';

export function installDropdowns() {
  let open: { select: HTMLSelectElement; menu: HTMLElement } | null = null;

  const usable = (target: EventTarget | null): HTMLSelectElement | null => {
    if (!(target instanceof Element)) return null;
    const select = target.closest('select');
    if (!select || select.multiple || select.size > 1 || select.disabled) return null;
    const ours = select.closest('#cfs-ws, #cfs-settings') || document.documentElement.classList.contains('cfs-on');
    return ours ? select : null;
  };

  function close(refocus = false) {
    if (!open) return;
    const { select, menu } = open;
    open = null;
    menu.remove();
    select.setAttribute('aria-expanded', 'false');
    if (refocus) select.focus();
  }

  function choose(select: HTMLSelectElement, index: number) {
    close(true);
    if (select.selectedIndex === index) return;
    select.selectedIndex = index;
    select.dispatchEvent(new Event('input', { bubbles: true }));
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function show(select: HTMLSelectElement) {
    close();
    const menu = h('div', { class: 'cfs-menu', role: 'listbox' });
    let group: Element | null = null;
    [...select.options].forEach((option, index) => {
      const parent = option.parentElement!;
      if (parent.tagName === 'OPTGROUP' && parent !== group) {
        group = parent;
        menu.append(h('div', { class: 'cfs-menu-group' }, (parent as HTMLOptGroupElement).label));
      }
      menu.append(h('button', {
        type: 'button',
        class: 'cfs-menu-item',
        role: 'option',
        'aria-selected': String(index === select.selectedIndex),
        disabled: option.disabled,
        onclick: () => choose(select, index),
      }, option.label || option.textContent || ''));
    });
    (select.closest('#cfs-ws, #cfs-settings') ?? document.body).append(menu);

    const box = select.getBoundingClientRect();
    const below = window.innerHeight - box.bottom - 12;
    const above = box.top - 12;
    const up = below < Math.min(menu.scrollHeight, 240) && above > below;
    menu.style.maxHeight = `${Math.min(360, up ? above : below)}px`;
    menu.style.minWidth = `${box.width}px`;
    menu.style.left = `${Math.max(8, Math.min(box.left, window.innerWidth - menu.offsetWidth - 8))}px`;
    menu.style.top = `${up ? box.top - menu.offsetHeight - 6 : box.bottom + 6}px`;

    open = { select, menu };
    select.setAttribute('aria-expanded', 'true');
    const current = menu.querySelector<HTMLElement>('[aria-selected="true"]');
    current?.focus({ preventScroll: true });
    if (current) menu.scrollTop = current.offsetTop - menu.clientHeight / 2;
  }

  document.addEventListener('mousedown', (e) => {
    if (open?.menu.contains(e.target as Node)) return;
    const select = usable(e.target);
    if (!select) return close();
    e.preventDefault();
    select.focus();
    if (open?.select === select) close();
    else show(select);
  }, true);

  document.addEventListener('keydown', (e) => {
    if (!open) {
      const select = usable(e.target);
      if (select && ['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(e.key)) {
        e.preventDefault();
        show(select);
      }
      return;
    }
    const items = [...open.menu.querySelectorAll<HTMLButtonElement>('.cfs-menu-item:not(:disabled)')];
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'Escape' || e.key === 'Tab') {
      e.preventDefault();
      e.stopPropagation();
      return close(true);
    }
    let next: HTMLButtonElement | undefined;
    if (e.key === 'ArrowDown') next = items[Math.min(items.length - 1, at + 1)];
    else if (e.key === 'ArrowUp') next = items[Math.max(0, at - 1)];
    else if (e.key === 'Home') next = items[0];
    else if (e.key === 'End') next = items.at(-1);
    else if (e.key.length === 1 && e.key !== ' ') {
      // Type a letter to jump to the next entry starting with it.
      const rotated = [...items.slice(at + 1), ...items.slice(0, at + 1)];
      next = rotated.find((b) => b.textContent!.trim().toLowerCase().startsWith(e.key.toLowerCase()));
    } else return;
    e.preventDefault();
    next?.focus();
  }, true);

  window.addEventListener('scroll', (e) => !open?.menu.contains(e.target as Node) && close(), true);
  window.addEventListener('resize', () => close());
}
