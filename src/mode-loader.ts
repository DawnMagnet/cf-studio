// Each import() becomes its own small file in the extension build.
import type { StreamParser } from '@codemirror/language';

export const loaders: Record<string, () => Promise<StreamParser<any>>> = {
  go: () => import('@codemirror/legacy-modes/mode/go').then((m) => m.go),
  javascript: () => import('@codemirror/legacy-modes/mode/javascript').then((m) => m.javascript),
  pascal: () => import('@codemirror/legacy-modes/mode/pascal').then((m) => m.pascal),
  haskell: () => import('@codemirror/legacy-modes/mode/haskell').then((m) => m.haskell),
  ruby: () => import('@codemirror/legacy-modes/mode/ruby').then((m) => m.ruby),
  ocaml: () => import('@codemirror/legacy-modes/mode/mllike').then((m) => m.oCaml),
  perl: () => import('@codemirror/legacy-modes/mode/perl').then((m) => m.perl),
  d: () => import('@codemirror/legacy-modes/mode/d').then((m) => m.d),
};
