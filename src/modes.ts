// Syntax definitions by language family. The common ones are built in; the rest are fetched
// the first time they are needed. The userscript swaps the loader for gm/mode-loader.ts.
import { c, cpp, csharp, java, kotlin, scala } from '@codemirror/legacy-modes/mode/clike';
import { python } from '@codemirror/legacy-modes/mode/python';
import { rust } from '@codemirror/legacy-modes/mode/rust';
import type { StreamParser } from '@codemirror/language';
import { loaders } from './mode-loader';

const ready: Record<string, StreamParser<unknown>> = { c, cpp, csharp, java, kotlin, scala, python, rust };

/** The parser if it is already here, a promise if it has to be fetched, null if there is none. */
export function modeFor(family: string): StreamParser<unknown> | Promise<StreamParser<unknown> | null> | null {
  if (ready[family]) return ready[family];
  const load = loaders[family];
  if (!load) return null;
  // Offline or blocked: plain text now, and another try next time.
  return load().then((parser) => (ready[family] = parser), () => null);
}
