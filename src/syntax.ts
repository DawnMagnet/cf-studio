// Tree-sitter: loads a parser on demand, colours the code from its tree and underlines syntax errors.
import { t } from './lang';
import { RangeSetBuilder, type Extension } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from '@codemirror/view';
import type { Node, Parser } from 'web-tree-sitter';
import grammars from './grammars.json';
import { grammarUrl, runtime, runtimeWasm } from './ts-loader';

let started: Promise<typeof import('web-tree-sitter')> | undefined;
const pending = new Map<string, Promise<Parser | null>>();
const ready = new Map<string, Parser>();

async function start() {
  const module = await runtime();
  await module.Parser.init({ locateFile: () => runtimeWasm() });
  return module;
}

export const parserFor = (family: string) => ready.get(family);

/** Null when there is no grammar for the language or it cannot be loaded right now. */
export function loadParser(family: string): Promise<Parser | null> {
  if (!(family in grammars)) return Promise.resolve(null);
  let parser = pending.get(family);
  if (!parser) {
    parser = (started ??= start()).then(async ({ Parser, Language }) => {
      const p = new Parser();
      p.setLanguage(await Language.load(grammarUrl(family)));
      ready.set(family, p);
      return p;
    }).catch((e) => {
      // Offline: the simple highlighting stays, and the next editor tries again.
      console.warn('CF Studio: Tree-sitter unavailable', e);
      started = undefined;
      pending.delete(family);
      return null;
    });
    pending.set(family, parser);
  }
  return parser;
}

interface Token {
  from: number;
  to: number;
  kind: string;
}
interface Problem {
  from: number;
  to: number;
  message: string;
}

const STRING = /^(string_literal|raw_string_literal|char_literal|system_lib_string|string|template_string|interpreted_string_literal|interpolated_string_expression|verbatim_string_literal|rune_literal|character_literal|concatenated_string|regex|encapsed_string|string_double_quoted|string_single_quoted|heredoc|char)$/;
const NUMBER = /^(number_literal|integer|float|number|int_literal|float_literal|imaginary_literal|real_literal|true|false|null|none|nil|nullptr|undefined|boolean_literal|null_literal|decimal_integer_literal|decimal_floating_point_literal|hex_integer_literal|integer_literal)$/;
const TYPE = /^(primitive_type|type_identifier|namespace_identifier|integral_type|floating_point_type|boolean_type|void_type|predefined_type|implicit_type|user_type|type_constructor|module_name|module_id)$/;
const NAME = /^(identifier|field_identifier|property_identifier|shorthand_property_identifier|simple_identifier|name|constant|variable|variable_name|value_name|value_pattern|scalar_variable|array_variable|hash_variable)$/;
const WORD_NODE = /^(this|self|super|auto|mutable_specifier|modifier)$/;
const CALL = /^(call_expression|call|method_invocation|invocation_expression|macro_invocation|function_call_expression|member_call_expression|scoped_call_expression|apply|application_expression|call_expression_with_bareword|call_expression_with_args_with_brackets|call_expression_with_spaced_args|method_call_expression)$/;
const DEFINES = /^(function_declarator|function_definition|function_declaration|method_declaration|local_function_statement|function_item|template_function|template_method|method|singleton_method|function|signature)$/;
const MEMBER = /^(field_expression|attribute|member_expression|member_access_expression|selector_expression|field_access|qualified_identifier|scoped_identifier|navigation_expression|value_path)$/;
// Calls in these grammars do not name the field: the callee is simply the first child.
const CALLEE_FIRST = /^(call_expression|application_expression)$/;
const isCallee = (call: Node, node: Node) =>
  ['function', 'name', 'macro', 'method', 'function_name'].some((field) => same(call.childForFieldName(field), node)) ||
  (CALLEE_FIRST.test(call.type) && same(call.child(0), node));

const same = (a: Node | null | undefined, b: Node) => !!a && a.startIndex === b.startIndex && a.endIndex === b.endIndex;

// `REP (i, n) {` reads to the parser like a function taking two nameless parameters of types i and n.
const macroArgument = (node: Node) =>
  node.text.length <= 2 && node.parent?.type === 'parameter_declaration' && !node.parent.childForFieldName('declarator');

function nameKind(node: Node): string {
  const parent = node.parent;
  if (parent) {
    const t = parent.type;
    if (t === 'preproc_def') return 'const';
    if (t === 'preproc_function_def' && same(parent.childForFieldName('name'), node)) return 'fn';
    if (CALL.test(t) && isCallee(parent, node)) return 'fn';
    // let gcd a b = …  is a function; let n = …  is not.
    if (t === 'let_binding' && same(parent.childForFieldName('pattern'), node) && parent.children.some((c) => c?.type === 'parameter')) return 'fn';
    if (DEFINES.test(t) && (same(parent.childForFieldName('declarator'), node) || same(parent.childForFieldName('name'), node))) return 'fn';
    // obj.method(…) and ns::function(…): the last part of the thing being called.
    const call = parent.parent;
    if (MEMBER.test(t) && call && CALL.test(call.type) && isCallee(call, parent) && node.endIndex === parent.endIndex) return 'fn';
  }
  if (/^[A-Z][A-Z0-9_]+$/.test(node.text)) return 'const';
  // Haskell, Ruby and PHP write types and classes as capitalised names.
  if ((node.type === 'name' || node.type === 'constant') && /^[A-Z]/.test(node.text)) return 'type';
  return /^(field_identifier|property_identifier|shorthand_property_identifier)$/.test(node.type) ? 'prop' : 'plain';
}

function analyse(parser: Parser, code: string): { tokens: Token[]; problems: Problem[] } {
  const tree = parser.parse(code)!;
  const tokens: Token[] = [];
  const problems: Problem[] = [];
  let depth = 0;
  const add = (node: Node, kind: string) => {
    if (node.endIndex > node.startIndex) tokens.push({ from: node.startIndex, to: node.endIndex, kind });
  };

  function visit(node: Node) {
    const type = node.type;
    if (node.isMissing) {
      let at = node.startIndex;
      while (at > 0 && /\s/.test(code[at - 1])) at--;
      if (at > 0) problems.push({ from: at - 1, to: at, message: t('语法错误：缺少 “{0}”', type) });
      return;
    }
    if (node.isError) {
      const end = code.indexOf('\n', node.startIndex);
      const to = Math.min(node.endIndex, end < 0 ? code.length : end);
      if (to > node.startIndex) problems.push({ from: node.startIndex, to, message: t('语法错误') });
    }
    if (node.isNamed) {
      if (/comment/.test(type)) return add(node, 'com');
      if (STRING.test(type)) return add(node, 'str');
      if (NUMBER.test(type)) return add(node, 'num');
      if (TYPE.test(type)) return add(node, macroArgument(node) ? 'plain' : 'type');
      if (NAME.test(type)) return add(node, nameKind(node));
      if (WORD_NODE.test(type) && node.childCount === 0) return add(node, 'kw');
      if (type === 'preproc_directive' || type === 'php_tag') return add(node, 'directive');
      if (/(^|_)operator$/.test(type) && node.childCount === 0) return add(node, 'op');
      // D names its keyword nodes after the keyword itself.
      if (node.childCount === 0 && /^[a-z]+$/.test(type) && node.text === type) return add(node, node.parent?.type === 'type' ? 'type' : 'kw');
    } else if (/^[([{]$/.test(type)) add(node, `br-${(depth++ % 6) + 1}`);
    else if (/^[)\]}]$/.test(type)) add(node, `br-${((depth = Math.max(0, depth - 1)) % 6) + 1}`);
    else if (type[0] === '#') add(node, 'directive');
    else if (/^[A-Za-z_]+$/.test(type)) add(node, 'kw');
    else if (/^[+\-*/%=<>!&|^~?:]+$/.test(type)) add(node, 'op');
    const count = node.childCount;
    for (let i = 0; i < count; i++) visit(node.child(i)!);
  }
  visit(tree.rootNode);
  tree.delete();
  return { tokens, problems: withoutMacroNoise(code, problems).slice(0, 8) };
}

/** A parser cannot expand macros, so `REP (i, n) {` looks broken to it. Lines using one are not reported. */
function withoutMacroNoise(code: string, problems: Problem[]): Problem[] {
  const macros = [...code.matchAll(/^\s*#\s*define\s+([A-Za-z_]\w*)/gm)].map((m) => m[1]);
  if (!macros.length) return problems;
  const uses = new RegExp(`\\b(${macros.join('|')})\\b`);
  return problems.filter((p) => {
    const start = code.lastIndexOf('\n', p.from - 1) + 1;
    const end = code.indexOf('\n', p.from);
    return !uses.test(code.slice(start, end < 0 ? code.length : end));
  });
}

const marks = new Map<string, Decoration>();
const markOf = (kind: string) => marks.get(kind) ?? marks.set(kind, Decoration.mark({ class: `cfs-${kind}` })).get(kind)!;

/** Colours at once; errors only after a pause, since half-typed code is always wrong. */
export function treeSitter(parser: Parser): Extension {
  return ViewPlugin.fromClass(
    class {
      colours: DecorationSet = Decoration.none;
      errors: DecorationSet = Decoration.none;
      private found: Problem[] = [];
      private timer: ReturnType<typeof setTimeout> | undefined;
      constructor(private view: EditorView) {
        this.run();
        this.later();
      }
      update(u: ViewUpdate) {
        if (!u.docChanged) return;
        clearTimeout(this.timer);
        this.run();
        this.errors = Decoration.none;
        this.later();
      }
      run() {
        const { doc } = this.view.state;
        if (doc.length > 100_000) {
          this.colours = Decoration.none;
          this.found = [];
          return;
        }
        const { tokens, problems } = analyse(parser, doc.toString());
        const out = new RangeSetBuilder<Decoration>();
        for (const t of tokens) out.add(t.from, t.to, markOf(t.kind));
        this.colours = out.finish();
        this.found = problems;
      }
      later() {
        this.timer = setTimeout(() => {
          this.errors = Decoration.set(this.found.map((p) => Decoration.mark({ class: 'cfs-syntax-error', attributes: { title: p.message } }).range(p.from, p.to)), true);
          this.view.dispatch({});
        }, 700);
      }
      destroy() {
        clearTimeout(this.timer);
      }
    },
    {
      provide: (plugin) => [
        // Two layers, so an error keeps its underline whatever colour the token has.
        EditorView.decorations.of((view) => view.plugin(plugin)?.colours ?? Decoration.none),
        EditorView.decorations.of((view) => view.plugin(plugin)?.errors ?? Decoration.none),
      ],
    },
  );
}
