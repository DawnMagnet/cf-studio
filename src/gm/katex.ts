// The userscript loads KaTeX with @require (cached by the manager) instead of bundling it.
declare const katex: typeof import('katex').default;
export default katex;
