// A userscript is one file, so the Tree-sitter runtime and grammars come from jsDelivr, at pinned
// versions. The CDN marks those immutable, so each is downloaded once.
import grammars from '../grammars.json';

declare const __TREE_SITTER_VERSION__: string;

const cdn = 'https://cdn.jsdelivr.net/npm';
const base = `${cdn}/web-tree-sitter@${__TREE_SITTER_VERSION__}`;

export const runtime = (): Promise<typeof import('web-tree-sitter')> => {
  const url = `${base}/web-tree-sitter.js`;
  return import(url);
};
export const runtimeWasm = () => `${base}/web-tree-sitter.wasm`;
export const grammarUrl = (family: string) => {
  const g = grammars[family as keyof typeof grammars];
  return `${cdn}/${g.pkg}@${g.version}/${g.file}`;
};
