// Follows the indentation the code already uses (2, 4, 8 spaces or tabs), and folds blocks as {…}.
import { indentUnit, matchBrackets } from '@codemirror/language';
import { Compartment, EditorState, type Extension } from '@codemirror/state';

/** The step between nesting levels, or null when the code does not show one yet. */
export function detectIndent(code: string): string | null {
  const steps = new Map<number, number>();
  let tabs = 0;
  let previous = 0;
  for (const line of code.split('\n', 600)) {
    if (!line.trim() || /^\s*(\/\/|\*|#)/.test(line)) continue;
    if (line[0] === '\t') {
      tabs++;
      continue;
    }
    const width = line.length - line.replace(/^ +/, '').length;
    const step = width - previous;
    if (step >= 2 && step <= 8) steps.set(step, (steps.get(step) ?? 0) + 1);
    previous = width;
  }
  const [best] = [...steps].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  if (tabs > (best?.[1] ?? 0)) return '\t';
  return best ? ' '.repeat(best[0]) : null;
}

const unit = new Compartment();

/** Indent setting for a fresh document, kept up to date while it is edited. */
export function autoIndent(code: string): Extension {
  return [
    unit.of(indentUnit.of(detectIndent(code) ?? '    ')),
    EditorState.transactionExtender.of((tr) => {
      if (!tr.docChanged) return null;
      const next = detectIndent(tr.newDoc.toString());
      return next && next !== tr.startState.facet(indentUnit) ? { effects: unit.reconfigure(indentUnit.of(next)) } : null;
    }),
  ];
}

/** Everything between a line's opening bracket and its partner: `f() {…}`. */
export function foldBrackets(state: EditorState, lineStart: number, lineEnd: number) {
  const line = state.doc.lineAt(lineStart);
  for (let pos = lineEnd - 1; pos >= line.from; pos--) {
    if (!'{[('.includes(state.sliceDoc(pos, pos + 1))) continue;
    const match = matchBrackets(state, pos, 1, { maxScanDistance: 200_000 });
    if (match?.matched && match.end && match.end.from > line.to) return { from: pos + 1, to: match.end.from };
  }
  return null;
}
