// Single file, so nothing to download; the editor's code still runs only when first needed.
import type { ProblemRef } from '../cf';
import type { Settings } from '../shared';

export const preloadWorkspace = () => import('../workspace');

export async function openWorkspace(ref: ProblemRef, settings: Settings) {
  (await preloadWorkspace()).openWorkspace(ref, settings);
}
