// Code is never "unsaved". Every change goes to localStorage at once (synchronous, so it
// survives a reload, crash or closed tab) and to extension storage shortly after
// (durable, and shared between codeforces.com and its mirrors). Loading takes the newer one.
const LOCAL = 'cfs-draft:';
const DELAY = 400;

interface Draft {
  code: string;
  at: number;
}

export function createDrafts(onState: (saved: boolean) => void) {
  const queued = new Map<string, Draft>();
  let timer = 0;

  function flush() {
    clearTimeout(timer);
    if (!queued.size) return;
    const values: Record<string, unknown> = {};
    for (const [key, draft] of queued) {
      values[key] = draft.code;
      values[`at:${key}`] = draft.at;
    }
    queued.clear();
    chrome.storage.local.set(values).then(
      () => queued.size || onState(true),
      () => onState(false),
    );
  }

  function save(key: string, code: string) {
    const draft = { code, at: Date.now() };
    queued.set(key, draft);
    try {
      localStorage.setItem(LOCAL + key, JSON.stringify(draft));
    } catch {
      // Site storage is full: the delayed write still happens.
    }
    onState(false);
    clearTimeout(timer);
    timer = window.setTimeout(flush, DELAY);
  }

  async function load(key: string): Promise<string | undefined> {
    const stored = await chrome.storage.local.get([key, `at:${key}`]);
    let local: Draft | null = null;
    try {
      local = JSON.parse(localStorage.getItem(LOCAL + key) ?? 'null');
    } catch {
      /* unreadable: ignore */
    }
    const code = stored[key] as string | undefined;
    if (local && (code === undefined || local.at > ((stored[`at:${key}`] as number) ?? 0))) return local.code;
    return code;
  }

  return { save, load, flush };
}
