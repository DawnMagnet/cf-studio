// Translates Codeforces' chrome. Only whole strings found there are replaced;
// statements, blogs, comments, handles and problem or contest names are left alone.
import { fill, LOCALES, type Lang } from './lang';

let words: Record<string, string> = {};

const PATTERNS: [RegExp, (m: RegExpMatchArray) => string | undefined][] = [
  [/^Rating: users participated in recent (\d+) months$/, (m) => template('Rating: users participated in recent {0} months', m[1])],
  [/^(Wrong answer|Time limit exceeded|Memory limit exceeded|Runtime error) on (pre)?test (\d+)$/, (m) => template(m[2] ? '{0} on pretest {1}' : '{0} on test {1}', words[m[1]] ?? m[1], m[3])],
  [/^(\d+) (day|week|month|hour|minute)(s?)$/, (m) => template(`{0} ${m[2]}${m[3]}`, m[1])],
];

function template(key: string, ...args: unknown[]) {
  return words[key] && fill(words[key], args);
}

export function localize(text: string): string | null {
  const [, lead, core, tail] = text.match(/^(\s*(?:→\s*)?)([\s\S]*?)(\s*)$/)!;
  if (!core) return null;
  const key = core.replace(/\s+/g, ' ');
  if (Object.hasOwn(words, key)) return lead + words[key] + tail;
  for (const [pattern, format] of PATTERNS) {
    const m = key.match(pattern);
    const out = m && format(m);
    if (out) return lead + out + tail;
  }
  return null;
}

const SKIP = [
  '.problem-statement', '.ttypography', '.comments', '.recent-actions', '.rated-user', '.cfs-user', '.cfs-brand', '#cfs-ws',
  '.cfs-problem-actions', '.cfs-lang', '.cfs-dd',  'pre', 'code', 'script', 'style', 'textarea', 'a[href*="/problem/"]', 'a[href*="/blog/entry"]',
  '[data-contestid] > td:first-child',
].join(',');

function translateNode(root: Node) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const texts: Text[] = root.nodeType === Node.TEXT_NODE ? [root as Text] : [];
  while (walker.nextNode()) texts.push(walker.currentNode as Text);
  for (const node of texts) {
    if (node.parentElement?.closest(SKIP)) continue;
    const next = localize(node.data);
    if (next !== null && next !== node.data) node.data = next;
  }
  if (root instanceof Element) {
    // Only unnamed buttons: a named one sends its label as form data.
    root.querySelectorAll<HTMLInputElement>('input[type="submit"]:not([name])').forEach((b) => {
      const next = localize(b.value);
      if (next !== null) b.value = next;
    });
  }
}

export function localizeSite(to: Lang) {
  words = LOCALES[to].site;
  if (!Object.keys(words).length) return;
  for (const th of document.querySelectorAll('.ratingsDatatable th')) {
    const key = th.textContent!.trim();
    if ((key === '#' || key === '=') && words[key]) th.textContent = words[key];
  }
  const roots = [document.querySelector('#body'), document.querySelector('#header')].filter((n): n is Element => !!n);
  for (const root of roots) {
    translateNode(root);
    // Countdowns and AJAX-loaded tables arrive later.
    new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === 'characterData') translateNode(m.target);
        else m.addedNodes.forEach(translateNode);
      }
    }).observe(root, { childList: true, subtree: true, characterData: true });
  }
}
