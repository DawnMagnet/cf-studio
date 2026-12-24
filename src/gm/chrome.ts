// The slice of the chrome.* API the extension uses, backed by userscript storage.
// esbuild injects this wherever the sources mention `chrome`.
declare function GM_getValue(key: string): unknown;
declare function GM_setValue(key: string, value: unknown): void;
declare function GM_openInTab(url: string, options: { active: boolean }): void;

type Listener = (msg: any, sender: { id: string }, reply: (r: unknown) => void) => boolean | void;
type Changes = Record<string, { newValue: unknown }>;

const messageListeners: Listener[] = [];
const changeListeners: ((changes: Changes) => void)[] = [];
let openOptions = () => {};

export const setOptionsOpener = (fn: () => void) => (openOptions = fn);

export const chrome = {
  storage: {
    local: {
      async get(keys: string | string[]) {
        const out: Record<string, unknown> = {};
        for (const key of Array.isArray(keys) ? keys : [keys]) {
          const value = GM_getValue(key);
          if (value !== undefined) out[key] = value;
        }
        return out;
      },
      async set(items: Record<string, unknown>) {
        const changes: Changes = {};
        for (const [key, value] of Object.entries(items)) {
          GM_setValue(key, value);
          changes[key] = { newValue: value };
        }
        changeListeners.forEach((fn) => fn(changes));
      },
    },
    onChanged: { addListener: (fn: (changes: Changes) => void) => changeListeners.push(fn) },
  },
  tabs: { create: async ({ url, active }: { url: string; active: boolean }) => GM_openInTab(url, { active }) },
  // Extension-only APIs: callers use them with ?.
  alarms: undefined,
  action: undefined,
  runtime: {
    onStartup: undefined,
    id: 'cf-studio',
    onMessage: { addListener: (fn: Listener) => messageListeners.push(fn) },
    sendMessage(msg: unknown): Promise<any> {
      return new Promise((resolve) => {
        const async = messageListeners.map((fn) => fn(msg, { id: 'cf-studio' }, resolve)).includes(true);
        if (!async) resolve(undefined);
      });
    },
    openOptionsPage: () => openOptions(),
  },
  // Tampermonkey asks the user itself (@connect) when a new host is contacted.
  permissions: { request: async (_: unknown) => true },
};
