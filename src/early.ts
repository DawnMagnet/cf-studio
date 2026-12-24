// document_start: apply the theme classes before first paint. localStorage mirrors the
// extension settings because chrome.storage is async and would cause a flash.
import { loadSettings, type Settings } from './shared';

const dark = matchMedia('(prefers-color-scheme: dark)');

function apply(modernUi: boolean, theme: Settings['theme']) {
  const root = document.documentElement;
  root.classList.toggle('cfs-on', modernUi);
  root.classList.toggle('cfs-dark', theme === 'dark' || (theme === 'auto' && dark.matches));
}

let current: { modernUi: boolean; theme: Settings['theme'] } = { modernUi: true, theme: 'auto' };
try {
  current = { ...current, ...JSON.parse(localStorage.getItem('cfs-theme') ?? '{}') };
} catch {
  /* corrupted mirror: defaults apply until storage answers */
}
apply(current.modernUi, current.theme);

function sync(s: Settings) {
  current = { modernUi: s.modernUi, theme: s.theme };
  localStorage.setItem('cfs-theme', JSON.stringify(current));
  apply(s.modernUi, s.theme);
}

loadSettings().then(sync);
chrome.storage.onChanged.addListener((c) => {
  if (c.settings) loadSettings().then(sync);
});
dark.addEventListener('change', () => apply(current.modernUi, current.theme));
