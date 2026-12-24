// A userscript is one file, so the rarer grammars come from jsDelivr, pinned to the version
// this script was built with. Each is a small module with no imports of its own.
import type { StreamParser } from '@codemirror/language';

declare const __MODES_VERSION__: string;

const from = (file: string, name: string) => async () => {
  const url = `https://cdn.jsdelivr.net/npm/@codemirror/legacy-modes@${__MODES_VERSION__}/mode/${file}.js`;
  return (await import(url))[name] as StreamParser<unknown>;
};

export const loaders: Record<string, () => Promise<StreamParser<unknown>>> = {
  go: from('go', 'go'),
  javascript: from('javascript', 'javascript'),
  pascal: from('pascal', 'pascal'),
  haskell: from('haskell', 'haskell'),
  ruby: from('ruby', 'ruby'),
  ocaml: from('mllike', 'oCaml'),
  perl: from('perl', 'perl'),
  d: from('d', 'd'),
};
