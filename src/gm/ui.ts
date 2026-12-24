// What the manifest does for the extension: inject the CSS and provide a settings screen.
import { t } from '../lang';
import { loadSettings } from '../shared';
import theme from '../../static/theme.css';
import workspace from '../../static/workspace.css';
import optionsHtml from '../../static/options.html';
import { initOptions } from '../options-form';
import { setOptionsOpener } from './chrome';

declare function GM_registerMenuCommand(name: string, fn: () => void): void;

const style = document.createElement('style');
style.textContent = theme + workspace;
document.documentElement.append(style);
// Move after the site's stylesheets once they exist, so equal-specificity rules win.
document.addEventListener('DOMContentLoaded', () => document.head.append(style));

function openSettings() {
  if (document.getElementById('cfs-settings')) return;
  const page = new DOMParser().parseFromString(optionsHtml, 'text/html');
  const host = document.createElement('div');
  host.id = 'cfs-settings';
  // Shadow root keeps Codeforces' styles out of the form.
  const root = host.attachShadow({ mode: 'open' });
  const css = page.querySelector('style')!.textContent!.replace(/\bbody\b/, '.panel').replace(':root', ':host');
  root.innerHTML = `<style>${css}
    .backdrop { position: fixed; inset: 0; z-index: 100004; background: rgb(0 0 0 / .45); display: flex; align-items: center; justify-content: center; }
    .panel { background: Canvas; color: CanvasText; border-radius: 12px; max-height: 88vh; overflow: auto; text-align: left; }
  </style><div class="backdrop"><div class="panel">${page.body.innerHTML}<button type="button" class="close">${t('关闭')}</button></div></div>`;
  root.querySelector('script')?.remove();
  const backdrop = root.querySelector('.backdrop')!;
  backdrop.addEventListener('click', (e) => e.target === backdrop && host.remove());
  root.querySelector('.close')!.addEventListener('click', () => host.remove());
  document.body.append(host);
  initOptions(root);
}

setOptionsOpener(openSettings);
// Its label waits for the saved language.
loadSettings().then(() => GM_registerMenuCommand(t('CF Studio 设置'), openSettings));
