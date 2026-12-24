// Instant formula rendering for the editor view. The site's MathJax queues behind the
// page's own work and can leave raw $$$ on screen for seconds.
import katex from 'katex';
import { katexCss } from './katex-css';

let styled = false;

/** Renders every $$$…$$$ under `root`. Returns false if something needs the MathJax fallback. */
export function renderMath(root: Element): boolean {
  if (!styled) {
    styled = true;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = katexCss();
    document.head.append(link);
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (node.data.includes('$$$') && !node.parentElement!.closest('pre, code, script, .katex')) nodes.push(node);
  }
  let complete = true;
  for (const node of nodes) {
    const fragment = document.createDocumentFragment();
    node.data.split(/(\${6}[\s\S]+?\${6}|\${3}[\s\S]+?\${3})/).forEach((piece, i) => {
      if (i % 2 === 0) return fragment.append(piece);
      const display = piece.startsWith('$$$$$$');
      const fence = display ? 6 : 3;
      const span = document.createElement('span');
      span.className = 'cfs-math';
      try {
        katex.render(piece.slice(fence, -fence), span, { displayMode: display, throwOnError: true, strict: false });
        fragment.append(span);
      } catch {
        complete = false;
        fragment.append(piece);
      }
    });
    node.replaceWith(fragment);
  }
  return complete;
}
