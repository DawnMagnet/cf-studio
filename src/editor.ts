import { closeBrackets, closeBracketsKeymap, autocompletion, completionKeymap, completeAnyWord } from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
// Stream parsers instead of full grammars: a few KB rather than ~300 KB.
import { bracketMatching, foldGutter, foldKeymap, foldService, HighlightStyle, indentOnInput, indentUnit, StreamLanguage, syntaxHighlighting } from '@codemirror/language';
import { highlightSelectionMatches, searchKeymap } from '@codemirror/search';
import { Compartment, EditorState, Prec, type Extension } from '@codemirror/state';
import { drawSelection, EditorView, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers } from '@codemirror/view';
import { tags as t } from '@lezer/highlight';
import { modeFor } from './modes';
import { decorations, guides } from './decor';
import { loadParser, parserFor, treeSitter } from './syntax';
import { autoIndent, foldBrackets } from './indent';

// Colours come from CSS variables, so the editor follows the theme without reconfiguring.
const highlight = HighlightStyle.define([
  { tag: [t.keyword, t.operatorKeyword, t.modifier], color: 'var(--cfs-syn-keyword)' },
  { tag: [t.string, t.character], color: 'var(--cfs-syn-string)' },
  { tag: [t.number, t.bool, t.null, t.atom], color: 'var(--cfs-syn-number)' },
  { tag: [t.comment], color: 'var(--cfs-syn-comment)', fontStyle: 'italic' },
  { tag: [t.typeName, t.className, t.namespace], color: 'var(--cfs-syn-type)' },
  { tag: [t.function(t.variableName), t.definition(t.variableName), t.standard(t.variableName)], color: 'var(--cfs-syn-func)' },
  { tag: [t.processingInstruction, t.meta], color: 'var(--cfs-syn-meta)' },
]);

/** Folding by indentation: a line ending in `{` or `:` owns the deeper-indented lines after it. */
function foldBlock(state: EditorState, from: number) {
  const line = state.doc.lineAt(from);
  if (!/:\s*$/.test(line.text)) return null;
  const depth = (text: string) => text.length - text.trimStart().length;
  let end = line;
  for (let n = line.number + 1; n <= state.doc.lines; n++) {
    const next = state.doc.line(n);
    if (!next.text.trim()) continue;
    if (depth(next.text) <= depth(line.text)) break;
    end = next;
  }
  return end.number > line.number ? { from: line.to, to: end.to } : null;
}

export function createEditor(parent: HTMLElement, onChange: (code: string) => void, onRun: () => void, onSubmit: () => void) {
  const grammar = new Compartment();
  const readOnly = new Compartment();
  const colouring = new Compartment();
  let family = 'cpp';
  let locked = false;
  const extensions: Extension[] = [
    Prec.highest(keymap.of([
      { key: 'Mod-Enter', run: () => (onRun(), true) },
      { key: 'Mod-Shift-Enter', run: () => (onSubmit(), true) },
    ])),
    lineNumbers(),
    foldService.of(foldBrackets),
    foldService.of(foldBlock),
    foldGutter(),
    history(),
    drawSelection(),
    indentOnInput(),
    EditorState.tabSize.of(4),
    bracketMatching(),
    closeBrackets(),
    autocompletion(),
    EditorState.languageData.of(() => [{ autocomplete: completeAnyWord }]),
    highlightActiveLine(),
    highlightActiveLineGutter(),
    highlightSelectionMatches(),
    syntaxHighlighting(highlight),
    keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...searchKeymap, ...historyKeymap, ...foldKeymap, ...completionKeymap, indentWithTab]),
    EditorView.updateListener.of((u) => u.docChanged && onChange(u.state.doc.toString())),
  ];
  const highlightAs = (mode: ReturnType<typeof modeFor>): Extension => (mode && !(mode instanceof Promise) ? StreamLanguage.define(mode) : []);
  // The quick scan until the parser is here, then Tree-sitter.
  const colours = (): Extension => {
    const parser = parserFor(family);
    return parser ? [guides, treeSitter(parser)] : decorations;
  };
  const upgrade = () => {
    const wanted = family;
    if (!parserFor(wanted)) {
      loadParser(wanted).then((parser) => parser && family === wanted && view.dispatch({ effects: colouring.reconfigure(colours()) }));
    }
  };
  const state = (doc: string, mode: ReturnType<typeof modeFor>) =>
    EditorState.create({ doc, extensions: [...extensions, grammar.of(highlightAs(mode)), colouring.of(colours()), autoIndent(doc), readOnly.of(EditorState.readOnly.of(locked))] });
  const view = new EditorView({ parent, state: state('', modeFor(family)) });

  return {
    get code() {
      return view.state.doc.toString();
    },
    /** Fresh state, so undo never reaches into another problem's code. */
    load(code: string, nextFamily: string) {
      family = nextFamily;
      const mode = modeFor(family);
      view.setState(state(code, mode));
      upgrade();
      // Text shows at once; colours follow when the grammar arrives.
      if (mode instanceof Promise) {
        mode.then((parser) => {
          if (parser && family === nextFamily) view.dispatch({ effects: grammar.reconfigure(StreamLanguage.define(parser)) });
        });
      }
    },
    setReadOnly(value: boolean) {
      locked = value;
      view.dispatch({ effects: readOnly.reconfigure(EditorState.readOnly.of(value)) });
    },
    /** Swaps the whole text as one undoable edit. */
    replace: (code: string) => view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: code } }),
    focus: () => view.focus(),
    /** Call after the font or line height changes. */
    // A plain re-measure keeps the old gutter heights; rebuilding the view from the same state does not.
    remeasure: () => view.setState(view.state),
  };
}
