// The language picker in the top bar and in the editor.
import { h } from './dom';
import { lang, LANGS, t, type Lang } from './lang';
import { saveSettings } from './shared';

/**
 * One choice sets CF Studio's text, Codeforces' menus and the translation target.
 * Returns the locale Codeforces itself should render in underneath.
 */
export async function chooseLang(next: Lang): Promise<'en' | 'ru'> {
  await saveSettings({ uiLang: next, targetLang: next });
  return next === 'ru' ? 'ru' : 'en';
}

export function languageSelect(onpick: (next: Lang) => void, current: Lang = lang) {
  const select = h('select', { class: 'cfs-select cfs-lang', 'aria-label': t('界面语言'), title: t('界面语言'), onchange: () => onpick(select.value as Lang) },
    ...Object.entries(LANGS).map(([id, name]) => h('option', { value: id }, name)));
  select.value = current;
  return select;
}
