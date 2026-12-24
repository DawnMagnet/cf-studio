import { setLang, type Lang } from './lang';

export interface Settings {
  modernUi: boolean;
  /** Language of everything CF Studio adds, and of Codeforces' own menus and labels. */
  uiLang: 'auto' | Lang;
  theme: 'auto' | 'light' | 'dark';
  autoWorkspace: boolean;
  preload: boolean;
  pretranslate: boolean;
  autoTranslate: boolean;
  targetLang: string;
  provider: 'deepl' | 'deeplx' | 'microsoft' | 'google' | 'openai';
  /** Set once the default became Microsoft: from then on a saved 'deepl' is a choice. */
  providerDefault: number;
  deeplKey: string;
  /** A DeepLX server the user runs. */
  deeplxUrl: string;
  /** A token (sent as Bearer) or a whole "Header: value"; empty for a server without one. */
  deeplxAuth: string;
  openaiBase: string;
  openaiKey: string;
  openaiModel: string;
  fontSize: number;
  lineHeight: number;
  /** '' default, 'local:<family>' or 'cdn:<fontsource id>'. */
  editorFont: string;
  editorTheme: string;
  /** Font ligatures in the code editor. */
  ligatures: boolean;
  /** Accept submit requests from cph-ng. */
  cphListen: boolean;
  /** Click Codeforces' submit button after filling the form. */
  cphAutoSubmit: boolean;
  cphPort: number;
}

export const DEFAULTS: Settings = {
  modernUi: true,
  uiLang: 'auto',
  theme: 'auto',
  autoWorkspace: false,
  preload: true,
  pretranslate: false,
  autoTranslate: false,
  targetLang: 'zh-Hans',
  provider: 'microsoft',
  providerDefault: 2,
  deeplKey: '',
  deeplxUrl: '',
  deeplxAuth: '',
  openaiBase: 'https://api.openai.com/v1',
  openaiKey: '',
  openaiModel: '',
  fontSize: 14,
  lineHeight: 1.6,
  editorFont: '',
  editorTheme: 'auto',
  ligatures: true,
  cphListen: true,
  cphAutoSubmit: true,
  cphPort: 27121,
};

export async function loadSettings(): Promise<Settings> {
  const { settings } = await chrome.storage.local.get('settings');
  const saved = settings as Partial<Settings> | undefined;
  const merged = { ...DEFAULTS, ...saved };
  // DeepL used to be the default, and without a key it means the slow website route.
  if (saved && saved.providerDefault === undefined && merged.provider === 'deepl' && !merged.deeplKey) merged.provider = 'microsoft';
  // Older versions had a site language of its own, with Chinese as the only translation.
  if (saved && saved.uiLang === undefined && (saved as { siteLang?: string }).siteLang === 'zh') merged.uiLang = 'zh-Hans';
  setLang(merged.uiLang);
  return merged;
}

export async function saveSettings(patch: Partial<Settings>): Promise<Settings> {
  const next = { ...(await loadSettings()), ...patch };
  await chrome.storage.local.set({ settings: next });
  setLang(next.uiLang);
  return next;
}

export interface TranslateRequest {
  type: 'translate';
  texts: string[];
  /** Ahead-of-time translation: never worth opening a tab for. */
  background?: boolean;
}
export type TranslateResponse = { ok: true; texts: string[]; notice?: string } | { ok: false; error: string };

/** The problem format of Competitive Companion, which cph-ng's router accepts. */
export interface CompanionProblem {
  name: string;
  group: string;
  url: string;
  interactive: boolean;
  /** MB */
  memoryLimit: number;
  /** ms */
  timeLimit: number;
  tests: { input: string; output: string }[];
  testType: 'single';
  input: { type: 'stdin' } | { type: 'file'; fileName: string };
  output: { type: 'stdout' } | { type: 'file'; fileName: string };
  languages: { java: { mainClass: string; taskClass: string } };
}

/** What cph-ng asks the browser to submit. */
export interface CphSubmission {
  url: string;
  sourceCode: string;
}

export interface CphStatus {
  enabled: boolean;
  connected: boolean;
  /** The router sends submissions to one browser only. */
  active: boolean;
  error: string;
}

export type CphRequest = { type: 'cph-wake' | 'cph-status' | 'cph-light' | 'cph-activate' } | { type: 'cph-send'; problems: CompanionProblem[] };
