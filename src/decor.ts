// What the small stream grammars cannot tell apart: calls, library types, constants, operators,
// bracket depth (rainbow brackets) and indentation guides. A plain scan of the text.
import { indentUnit, syntaxTree } from '@codemirror/language';
import { RangeSetBuilder } from '@codemirror/state';
import { Decoration, ViewPlugin, type DecorationSet, type EditorView, type ViewUpdate } from '@codemirror/view';

const TYPES = new Set(('vector string map set pair queue stack deque priority_queue unordered_map unordered_set multiset multimap ' +
  'array bitset tuple ll ull i64 u64 i128 ld pii pll vi vll size_t String ArrayList HashMap HashSet TreeMap Vec VecDeque BTreeMap').split(' '));
const NOT_CALLS = new Set('if for while switch return sizeof catch fn func def match loop'.split(' '));
const mark = (name: string) => Decoration.mark({ class: name });
const MARKS = { fn: mark('cfs-fn'), type: mark('cfs-type'), const: mark('cfs-const'), op: mark('cfs-op') };
const BRACKETS = [1, 2, 3, 4, 5, 6].map((n) => mark(`cfs-br-${n}`));
const TOKEN = /[A-Za-z_]\w*|\d[\w.']*|[()[\]{}]|[+\-*/%=<>!&|^~?:]+/g;

function build(view: EditorView, colour: boolean): DecorationSet {
  const { doc } = view.state;
  if (doc.length > 200_000) return Decoration.none;
  // Ranges the grammar already knows are not code: nothing inside them is touched.
  const opaque: [number, number, boolean][] = [];
  syntaxTree(view.state).iterate({
    enter(node) {
      if (/string|comment|meta|character/i.test(node.name)) opaque.push([node.from, node.to, true]);
      else if (/keyword|number|atom|bool|null/i.test(node.name)) opaque.push([node.from, node.to, false]);
    },
  });

  const lines: number[] = [];
  for (let n = 1; n <= doc.lines; n++) lines.push(/^[ \t]*/.exec(doc.line(n).text)![0].replace(/\t/g, '    ').length);
  const step = view.state.facet(indentUnit);
  const unit = step === '\t' ? 4 : step.length;

  const out = new RangeSetBuilder<Decoration>();
  let depth = 0;
  let skip = 0;
  for (let n = 1; n <= doc.lines; n++) {
    const line = doc.line(n);
    // A blank line keeps the guides of the block it sits in.
    let width = lines[n - 1];
    if (!line.text.trim()) width = Math.min(lines.slice(0, n - 1).reverse().find((w) => w > 0) ?? 0, lines.slice(n).find((w) => w > 0) ?? 0);
    const levels = Math.floor(width / unit);
    if (levels > 0 && line.length) {
      out.add(line.from, line.from, Decoration.line({ attributes: { class: 'cfs-guides', style: `--cfs-guide-step:${unit}ch;--cfs-guide-width:${levels * unit}ch` } }));
    }
    for (const found of line.text.matchAll(TOKEN)) {
      const text = found[0];
      const from = line.from + found.index;
      while (skip < opaque.length && opaque[skip][1] <= from) skip++;
      const hidden = skip < opaque.length && opaque[skip][0] <= from ? opaque[skip] : null;
      if (hidden?.[2]) continue;
      if (!colour) break;
      let deco: Decoration | null = null;
      if ('([{'.includes(text)) deco = BRACKETS[depth++ % BRACKETS.length];
      else if (')]}'.includes(text)) deco = BRACKETS[(depth = Math.max(0, depth - 1)) % BRACKETS.length];
      else if (hidden) continue;
      else if (/^[A-Za-z_]/.test(text)) {
        if (TYPES.has(text)) deco = MARKS.type;
        else if (/^\s*\(/.test(line.text.slice(found.index + text.length)) && !NOT_CALLS.has(text)) deco = MARKS.fn;
        else if (/^[A-Z][A-Z0-9_]+$/.test(text)) deco = MARKS.const;
      } else if (!/^\d/.test(text)) deco = MARKS.op;
      if (deco) out.add(from, from + text.length, deco);
    }
  }
  return out.finish();
}

const plugin = (colour: boolean) =>
  ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(view: EditorView) {
        this.decorations = build(view, colour);
      }
      update(u: ViewUpdate) {
        // The tree also changes when parsing catches up or a grammar arrives.
        if (u.docChanged || syntaxTree(u.startState) !== syntaxTree(u.state)) this.decorations = build(u.view, colour);
      }
    },
    { decorations: (value) => value.decorations },
  );

export const decorations = plugin(true);
/** Indentation guides alone, for when Tree-sitter does the colouring. */
export const guides = plugin(false);
