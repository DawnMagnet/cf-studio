// A statement in raw form ($$$tex$$$ formulas, see statement.ts) as Markdown.
import { preText } from './cf';
import { h, toast } from './dom';
import { t } from './lang';
import { toRaw, translatedCopy } from './statement';

const squeeze = (s: string) => s.replace(/[ \t]*\n[ \t]*/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
const tex = (s: string) => s.replace(/\${6}([\s\S]+?)\${6}/g, (_, f) => `\n\n$$${f.trim()}$$\n\n`).replace(/\${3}([\s\S]+?)\${3}/g, (_, f) => `$${f.trim()}$`);

function inline(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent!.replace(/\s+/g, ' ');
  if (!(node instanceof Element)) return '';
  const inner = () => [...node.childNodes].map(inline).join('');
  const wrap = (mark: string) => {
    const text = inner();
    return text.trim() ? `${mark}${text.trim()}${mark}` : text;
  };
  if (node.matches('.sample-tests')) return samples(node);
  if (node.matches('.section-title')) return `\n\n## ${inner().trim()}\n\n`;
  if (node.matches('pre')) return `\n\n\`\`\`\n${preText(node)}\`\`\`\n\n`;
  if (node.matches('br')) return '\n';
  if (node.matches('img')) return `![](${new URL(node.getAttribute('src') ?? '', location.origin).href})`;
  if (node.matches('a[href]')) return `[${inner()}](${new URL(node.getAttribute('href')!, location.origin).href})`;
  if (node.matches('b, strong, .tex-font-style-bf')) return wrap('**');
  if (node.matches('i, em, .tex-font-style-it')) return wrap('*');
  if (node.matches('code, .tex-font-style-tt')) return wrap('`');
  if (node.matches('sup')) return `^${inner()}`;
  if (node.matches('sub')) return `_${inner()}`;
  if (node.matches('li')) {
    const marker = node.parentElement?.tagName === 'OL' ? `${[...node.parentElement.children].indexOf(node) + 1}.` : '-';
    return `${marker} ${squeeze(inner()).replace(/\n+/g, '\n  ')}\n`;
  }
  if (node.matches('tr')) {
    const cells = [...node.children].map((c) => squeeze(inline(c)).replace(/\n+/g, ' '));
    const head = node === node.closest('table')?.querySelector('tr');
    return `| ${cells.join(' | ')} |\n${head ? `|${cells.map(() => ' --- ').join('|')}|\n` : ''}`;
  }
  if (node.matches('p, div, ul, ol, table, center')) return `\n\n${inner()}\n\n`;
  return inner();
}

function samples(box: Element): string {
  const title = box.querySelector(':scope > .section-title')?.textContent?.trim() ?? 'Examples';
  const columns = [...box.querySelectorAll('.sample-test > .input, .sample-test > .output')].map((column) => {
    const label = column.querySelector('.title')?.firstChild?.textContent?.trim() ?? '';
    const pre = column.querySelector('pre');
    return `**${label}**\n\n\`\`\`\n${pre ? preText(pre) : ''}\`\`\``;
  });
  return `\n\n## ${title}\n\n${columns.join('\n\n')}\n\n`;
}

export function toMarkdown(statement: Element, url = ''): string {
  const header = statement.querySelector(':scope > .header');
  const title = header?.querySelector('.title')?.textContent?.trim() ?? '';
  const limits = [...(header?.querySelectorAll('.time-limit, .memory-limit') ?? [])]
    .map((limit) => [...limit.childNodes].map((n) => n.textContent!.trim()).filter(Boolean).join(': '));
  const body = [...statement.children].filter((c) => c !== header).map(inline).join('\n\n');
  return `${[title && `# ${title}`, url, limits.join(' · '), squeeze(tex(body))].filter(Boolean).join('\n\n')}\n`;
}

/** Puts "copy statement" and "copy translation" beside the title. `raw` yields the untranslated statement. */
export function addCopyButtons(statement: Element, raw: () => Element, url: string) {
  const header = statement.querySelector('.header');
  if (!header || header.querySelector('.cfs-md')) return;
  const button = (label: string, source: () => Element | Promise<Element>) => {
    const el: HTMLButtonElement = h('button', {
      type: 'button',
      onclick: async () => {
        el.disabled = true;
        try {
          await navigator.clipboard.writeText(toMarkdown(await source(), url));
          el.textContent = t('已复制');
          setTimeout(() => (el.textContent = label), 1200);
        } catch (e) {
          toast(t('复制失败：{0}', (e as Error).message), 'error');
        }
        el.disabled = false;
      },
    }, label);
    return el;
  };
  header.querySelector('.title')?.after(h('div', { class: 'cfs-md' },
    button(t('复制题面 MD'), raw),
    button(t('复制译文 MD'), () => translatedCopy(toRaw(raw()))),
  ));
}
