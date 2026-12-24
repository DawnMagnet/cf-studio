// The editor is most of the code, so ordinary pages never load it: it is fetched on
// problem pages only. The userscript build swaps in gm/load-workspace.ts.
import type { ProblemRef } from './cf';
import type { Settings } from './shared';

let module: Promise<typeof import('./workspace')> | undefined;

/** Call when the page is idle so that opening the editor feels instant. */
export function preloadWorkspace() {
  return (module ??= import(chrome.runtime.getURL('workspace.js')));
}

export async function openWorkspace(ref: ProblemRef, settings: Settings) {
  (await preloadWorkspace()).openWorkspace(ref, settings);
}
