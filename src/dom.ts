type Child = Node | string | null | undefined | false;

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, any> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : String(v));
  }
  el.append(...children.filter((c): c is Node | string => !!c || c === ''));
  return el;
}

export function toast(message: string, kind: 'info' | 'error' | 'ok' = 'info') {
  let host = document.getElementById('cfs-toasts');
  if (!host) document.body.append((host = h('div', { id: 'cfs-toasts' })));
  const el = h('div', { class: `cfs-toast cfs-${kind}` }, message);
  host.append(el);
  setTimeout(() => el.remove(), kind === 'error' ? 7000 : 3500);
}

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
