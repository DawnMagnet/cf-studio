// The extension ships the parsers as files and reads one only when its language is first used.
// The userscript swaps this for gm/ts-loader.ts.
export const runtime = () => import('web-tree-sitter');
export const runtimeWasm = () => chrome.runtime.getURL('grammars/tree-sitter.wasm');
export const grammarUrl = (family: string) => chrome.runtime.getURL(`grammars/${family}.wasm`);
