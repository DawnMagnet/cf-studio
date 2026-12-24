// Interface text. Messages are keyed by their Simplified Chinese wording; {0}, {1} are filled in.
import de from './locales/de.json';
import en from './locales/en.json';
import es from './locales/es.json';
import fr from './locales/fr.json';
import hi from './locales/hi.json';
import it from './locales/it.json';
import ja from './locales/ja.json';
import ko from './locales/ko.json';
import pt from './locales/pt.json';
import ru from './locales/ru.json';
import zhHans from './locales/zh-Hans.json';
import zhHant from './locales/zh-Hant.json';

export const LANGS = {
  'zh-Hans': '简体中文', 'zh-Hant': '繁體中文', en: 'English', ja: '日本語', ko: '한국어', ru: 'Русский',
  de: 'Deutsch', es: 'Español', fr: 'Français', pt: 'Português', it: 'Italiano', hi: 'हिन्दी',
} as const;
export type Lang = keyof typeof LANGS;

export interface Locale {
  ui: Record<string, string>;
  /** Codeforces' own English wording, translated. */
  site: Record<string, string>;
}

export const LOCALES: Record<Lang, Locale> = { 'zh-Hans': zhHans, 'zh-Hant': zhHant, en, ja, ko, ru, de, es, fr, pt, it, hi };

/** The closest supported language to a BCP 47 tag; English when there is none. */
export function matchLang(tag: string): Lang {
  if (/^zh\b/i.test(tag)) return /hant|tw|hk|mo/i.test(tag) ? 'zh-Hant' : 'zh-Hans';
  const base = tag.slice(0, 2).toLowerCase();
  return Object.hasOwn(LANGS, base) ? (base as Lang) : 'en';
}

export let lang: Lang = matchLang(navigator.language);

export function setLang(choice: Lang | 'auto') {
  lang = choice !== 'auto' && Object.hasOwn(LANGS, choice) ? choice : matchLang(navigator.language);
}

export const fill = (text: string, args: unknown[]) => text.replace(/\{(\d+)\}/g, (_, i) => String(args[Number(i)]));

export function t(source: string, ...args: unknown[]): string {
  const text = lang === 'zh-Hans' ? source : (LOCALES[lang].ui[source] ?? LOCALES.en.ui[source] ?? source);
  return fill(text, args);
}
