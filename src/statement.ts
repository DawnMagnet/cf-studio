// Statement handling. The canonical form is "raw" HTML with formulas as $$$tex$$$ text,
// which is cacheable, translatable before rendering, and typeset on demand.
import { t } from './lang';
import type { TranslateResponse } from './shared';
import { toast } from './dom';

export function toRaw(source: Element): HTMLElement {
  const el = source.cloneNode(true) as HTMLElement;
  el.querySelectorAll('.MathJax_Preview, .MathJax, .MathJax_Display, .MathJax_SVG, .MathJax_SVG_Display, .cfs-tr, .input-output-copier').forEach((n) => n.remove());
  el.querySelectorAll('script[type^="math/tex"]').forEach((s) => {
    const mark = s.getAttribute('type')!.includes('mode=display') ? '$$$$$$' : '$$$';
    s.replaceWith(mark + s.textContent + mark);
  });
  // Remote HTML gets re-inserted into the page, so strip anything executable.
  el.querySelectorAll('script, iframe, object, embed').forEach((n) => n.remove());
  [el, ...el.querySelectorAll('*')].forEach((n) => {
    for (const a of [...n.attributes]) {
      if (a.name.startsWith('on') || (/^(href|src)$/.test(a.name) && /^\s*javascript:/i.test(a.value))) n.removeAttribute(a.name);
    }
    n.removeAttribute('data-cfs-done');
  });
  el.normalize();
  return el;
}

let mathRenderer: ((el: Element) => boolean) | undefined;
/** The editor view registers KaTeX; without it (or for TeX it can't parse) MathJax is used. */
export const setMathRenderer = (render: (el: Element) => boolean) => (mathRenderer = render);

export function typeset(el: Element) {
  if (mathRenderer?.(el)) return;
  el.setAttribute('data-cfs-typeset', '');
  document.dispatchEvent(new Event('cfs:typeset'));
}
document.addEventListener('cfs:bridge-ready', () => document.dispatchEvent(new Event('cfs:typeset')));

const PROTECT = 'code, .cfs-math, .tex-font-style-tt, .tex-span, img, .MathJax_Preview, .MathJax, .MathJax_Display, .MathJax_SVG, .MathJax_SVG_Display, script';

/** Text with {{n}} standing in for formulas and code, plus the nodes to put back. */
function extract(block: Element): { text: string; parts: Node[] } {
  const parts: Node[] = [];
  const hold = (n: Node) => `{{${parts.push(n)}}}`;
  const walk = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) {
      return node.textContent!.replace(/(\${6}|\${3})([\s\S]+?)\1/g, (m) => hold(document.createTextNode(m)));
    }
    if (!(node instanceof Element)) return '';
    if (node.matches('.cfs-tr, .MathJax_Preview, .MathJax, .MathJax_Display, .MathJax_SVG, .MathJax_SVG_Display')) return '';
    if (node.matches('script[type^="math/tex"]')) {
      const mark = node.getAttribute('type')!.includes('mode=display') ? '$$$$$$' : '$$$';
      return hold(document.createTextNode(mark + node.textContent + mark));
    }
    if (node.matches(PROTECT)) return hold(node.cloneNode(true));
    if (node.tagName === 'BR') return ' ';
    return [...node.childNodes].map(walk).join('');
  };
  const text = [...block.childNodes].map(walk).join('').replace(/\s+/g, ' ').trim();
  return { text, parts };
}

function restore(translated: string, parts: Node[]): DocumentFragment {
  const frag = document.createDocumentFragment();
  const used = new Set<number>();
  // Engines sometimes turn the braces full-width or add spaces.
  translated.split(/[{｛]{2}\s*(\d+)\s*[}｝]{2}/).forEach((piece, i) => {
    if (i % 2 === 0) frag.append(piece);
    else if (parts[+piece - 1]) {
      used.add(+piece - 1);
      frag.append(parts[+piece - 1].cloneNode(true));
    }
  });
  // Never silently lose a formula.
  parts.forEach((p, i) => {
    if (!used.has(i)) frag.append(' ', p.cloneNode(true));
  });
  return frag;
}

export function translatableBlocks(root: Element): Element[] {
  return [...root.querySelectorAll('p, li')].filter(
    (el) => !el.closest('.sample-tests .sample-test, .cfs-tr') && !el.querySelector('p, li'),
  );
}

export async function translateTexts(texts: string[], background = false): Promise<string[]> {
  const res = (await chrome.runtime.sendMessage({ type: 'translate', texts, background })) as TranslateResponse;
  if (!res.ok) throw new Error(res.error);
  if (res.notice) toast(res.notice, 'error');
  return res.texts;
}

/** Warm the translation cache without touching the DOM. */
export function pretranslate(raw: Element) {
  const texts = translatableBlocks(raw).map((b) => extract(b).text).filter(Boolean);
  if (texts.length) translateTexts(texts, true).catch(() => {});
}

export async function translateStatement(root: Element): Promise<boolean> {
  const jobs = translatableBlocks(root)
    .filter((b) => !b.hasAttribute('data-cfs-done'))
    .map((block) => ({ block, ...extract(block) }))
    .filter((j) => j.text);
  if (!jobs.length) return true;
  jobs.forEach((j) => j.block.setAttribute('data-cfs-done', ''));
  try {
    const out = await translateTexts(jobs.map((j) => j.text));
    jobs.forEach(({ block, parts }, i) => {
      const tr = document.createElement(block.tagName === 'LI' ? 'span' : 'div');
      tr.className = 'cfs-tr';
      tr.append(restore(out[i], parts));
      if (block.tagName === 'LI') block.append(tr);
      else block.after(tr);
      typeset(tr);
    });
    return true;
  } catch (e) {
    jobs.forEach((j) => j.block.removeAttribute('data-cfs-done'));
    toast(t('翻译失败：{0}', (e as Error).message), 'error');
    return false;
  }
}

export type ViewMode = 'original' | 'both' | 'translated';
export const viewLabel = (mode: ViewMode) => ({ original: t('原文'), both: t('对照'), translated: t('译文') })[mode];

export function setView(root: Element, mode: ViewMode) {
  root.classList.toggle('cfs-hide-tr', mode === 'original');
  root.classList.toggle('cfs-only-tr', mode === 'translated');
}
