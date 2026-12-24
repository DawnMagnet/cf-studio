import { t } from './lang';
import { alignSamples, installSampleHighlight, shortenLimits } from './samples';
import { parseProblem, parseProblemUrl } from './cf';
import { cphButton, enhanceContestPage, sendProblem } from './cph';
import { fillFromCph } from './cph-submit';
import { installDropdowns } from './dropdown';
import { h } from './dom';
import { enhanceHeader } from './header';
import { enhanceProfile } from './profile';
import { localizeSite } from './i18n';
import { lang } from './lang';
import { loadSettings, type Settings } from './shared';
import { enablePrefetch, togglePalette } from './site';
import { addCopyButtons } from './markdown';
import { pretranslate, setView, toRaw, translateStatement, viewLabel, type ViewMode } from './statement';
import { openWorkspace, preloadWorkspace } from './load-workspace';


function enhanceProblemPage(settings: Settings) {
  const statement = document.querySelector('#pageContent .problem-statement');
  const ref = parseProblemUrl(location.pathname);
  if (!statement || !ref) return;

  requestIdleCallback(() => preloadWorkspace());
  let view: ViewMode = 'original';
  const translateBtn = h('button', {
    class: 'cfs-btn',
    onclick: async () => {
      const order: ViewMode[] = ['original', 'both', 'translated'];
      view = order[(order.indexOf(view) + 1) % order.length];
      translateBtn.textContent = view === 'original' ? t('翻译题面') : t('显示：{0}', viewLabel(view));
      setView(statement, view);
      if (view === 'original') return;
      translateBtn.classList.add('cfs-busy');
      await translateStatement(statement);
      translateBtn.classList.remove('cfs-busy');
    },
  }, t('翻译题面'));

  addCopyButtons(statement, () => toRaw(statement), location.origin + location.pathname);

  statement.before(h('div', { class: 'cfs-problem-actions' },
    h('button', { class: 'cfs-btn cfs-primary', onclick: () => openWorkspace(ref, settings) }, t('⌨ 打开编辑器'), h('kbd', {}, 'Alt E')),
    translateBtn,
    cphButton(t('发送到 cph-ng'), () => {
      const problem = parseProblem(document);
      if (problem) sendProblem(ref, problem);
    }).button,
  ));
  window.addEventListener('keydown', (e) => {
    if (e.altKey && e.code === 'KeyE') {
      e.preventDefault();
      openWorkspace(ref, settings);
    }
  });

  if (settings.autoTranslate) translateBtn.click();
  else if (settings.pretranslate) pretranslate(statement);
  if (settings.autoWorkspace && parseProblem(document)) openWorkspace(ref, settings);
}

const start = async () => {
  // The hidden submit iframe must stay untouched.
  if (window.top !== window) return;
  const settings = await loadSettings();
  installDropdowns();
  installSampleHighlight();
  if (settings.modernUi) {
    shortenLimits(document);
    alignSamples(document);
  }
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !(e.target as Element).closest?.('.cm-editor')) {
      e.preventDefault();
      togglePalette();
    }
  });
  if (settings.modernUi) {
    enhanceHeader();
    enhanceProfile();
  }
  localizeSite(lang);
  if (settings.preload) enablePrefetch();
  if (parseProblemUrl(location.pathname)) chrome.runtime.sendMessage({ type: 'warm' }).catch(() => {});
  enhanceProblemPage(settings);
  enhanceContestPage();
  chrome.runtime.sendMessage({ type: 'cph-wake' }).catch(() => {});
  fillFromCph();
  // Switching language reloads the page; an editor that was open comes back.
  const reopen = sessionStorage.getItem('cfs-reopen');
  sessionStorage.removeItem('cfs-reopen');
  const ref = parseProblemUrl(location.pathname);
  if (reopen === location.pathname && ref) openWorkspace(ref, settings);
};
// The userscript runs at document-start, the extension at document_end.
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
else start();
