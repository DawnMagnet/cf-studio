// Editor look: font, size, line height and colour theme, changed live from a popover.
import { t } from './lang';
import { h, toast } from './dom';
import { CDN_FONTS, canScanAll, detectFonts, resolveFont, scanAllFonts } from './fonts';
import { saveSettings, type Settings } from './shared';

// Order: background, text, gutter text, borders/selection base, keyword, string, number, comment, type, function, preprocessor.
const THEMES: Record<string, [string, string[]]> = {
  'github-light': ['GitHub Light', ['#ffffff', '#1f2328', '#8c959f', '#eaeef2', '#cf222e', '#0a3069', '#0550ae', '#6e7781', '#953800', '#8250df', '#116329']],
  'solarized-light': ['Solarized Light', ['#fdf6e3', '#586e75', '#93a1a1', '#eee8d5', '#859900', '#2aa198', '#d33682', '#93a1a1', '#b58900', '#268bd2', '#cb4b16']],
  'github-dark': ['GitHub Dark', ['#0d1117', '#e6edf3', '#6e7681', '#21262d', '#ff7b72', '#a5d6ff', '#79c0ff', '#8b949e', '#ffa657', '#d2a8ff', '#7ee787']],
  'one-dark': ['One Dark', ['#282c34', '#abb2bf', '#636d83', '#3a3f4b', '#c678dd', '#98c379', '#d19a66', '#7f848e', '#e5c07b', '#61afef', '#56b6c2']],
  dracula: ['Dracula', ['#282a36', '#f8f8f2', '#6272a4', '#44475a', '#ff79c6', '#f1fa8c', '#bd93f9', '#6272a4', '#8be9fd', '#50fa7b', '#ffb86c']],
  monokai: ['Monokai', ['#272822', '#f8f8f2', '#90908a', '#3e3d32', '#f92672', '#e6db74', '#ae81ff', '#75715e', '#66d9ef', '#a6e22e', '#fd971f']],
  nord: ['Nord', ['#2e3440', '#d8dee9', '#616e88', '#3b4252', '#81a1c1', '#a3be8c', '#b48ead', '#616e88', '#8fbcbb', '#88c0d0', '#d08770']],
};

const VARS = ['--card', '--fg', '--muted-fg', '--muted', '--cfs-syn-keyword', '--cfs-syn-string', '--cfs-syn-number', '--cfs-syn-comment', '--cfs-syn-type', '--cfs-syn-func', '--cfs-syn-meta', '--cfs-syn-op', '--cfs-br-1', '--cfs-br-2', '--cfs-br-3', '--cfs-br-4', '--cfs-br-5', '--cfs-br-6'];

async function apply(host: HTMLElement, s: Settings, remeasure: () => void) {
  const colors = THEMES[s.editorTheme]?.[1];
  // Without a theme the variables are inherited, so the editor follows the site.
  // Operators and brackets are not listed per theme: they follow its light or dark kind.
  const light = /light/.test(s.editorTheme);
  const all = colors && [...colors, ...(light ? ['#0184bc','#b8860b','#c2399c','#1673d1','#2e8b3d','#d9480f','#7048c6'] : ['#56b6c2','#ffd700','#da70d6','#179fff','#4ade80','#ff8c42','#a78bfa'])];
  VARS.forEach((name, i) => (all ? host.style.setProperty(name, all[i]) : host.style.removeProperty(name)));
  if (colors) host.style.setProperty('--border', colors[3]);
  else host.style.removeProperty('--border');
  host.style.setProperty('--cfs-code-size', `${s.fontSize}px`);
  host.style.setProperty('--cfs-code-lh', String(s.lineHeight));
  host.style.setProperty('--cfs-code-lig', s.ligatures ? 'normal' : 'none');
  try {
    host.style.setProperty('--cfs-code-font', await resolveFont(s.editorFont));
  } catch {
    toast(t('字体下载失败，已保留原字体'), 'error');
  }
  remeasure();
}

export function createAppearance(host: HTMLElement, settings: Settings, remeasure: () => void) {
  let local = detectFonts();
  const update = (patch: Partial<Settings>) => {
    Object.assign(settings, patch);
    saveSettings(patch);
    apply(host, settings, remeasure);
  };

  const font = h('select', { class: 'cfs-select', onchange: () => update({ editorFont: font.value }) });
  const fillFonts = () => {
    const option = (value: string, label: string) => h('option', { value }, label);
    const saved = settings.editorFont;
    if (saved.startsWith('local:') && !local.includes(saved.slice(6))) local.push(saved.slice(6));
    font.replaceChildren(
      option('', t('默认（浏览器等宽字体）')),
      h('optgroup', { label: t('本机字体') }, ...local.map((f) => option(`local:${f}`, f))),
      h('optgroup', { label: t('在线字体（jsDelivr CDN）') }, ...Object.entries(CDN_FONTS).map(([id, name]) => option(`cdn:${id}`, name))),
    );
    font.value = saved;
  };
  fillFonts();

  const theme = h('select', { class: 'cfs-select', onchange: () => update({ editorTheme: theme.value }) },
    h('option', { value: 'auto' }, t('跟随网站')),
    ...Object.entries(THEMES).map(([id, [name]]) => h('option', { value: id }, name)));
  theme.value = settings.editorTheme;

  // While a slider moves, the popover steps out of the way so the code under it shows.
  let peekTimer = 0;
  const peek = (row: HTMLElement) => {
    clearTimeout(peekTimer);
    row.parentElement!.classList.add('cfs-peek');
    row.classList.add('cfs-peeking');
    peekTimer = window.setTimeout(() => {
      row.parentElement!.classList.remove('cfs-peek');
      row.classList.remove('cfs-peeking');
    }, 900);
  };

  const slider = (key: 'fontSize' | 'lineHeight', label: string, min: number, max: number, step: number) => {
    const value = h('output', {}, String(settings[key]));
    const input = h('input', {
      type: 'range', min, max, step, value: settings[key], 'aria-label': label,
      oninput: () => {
        value.textContent = input.value;
        update({ [key]: Number(input.value) });
        peek(input.parentElement!);
      },
    });
    return h('label', {}, h('span', {}, label), input, value);
  };

  const scan = h('button', {
    type: 'button', class: 'cfs-btn',
    onclick: async () => {
      try {
        const found = await scanAllFonts();
        local = [...new Set([...local, ...found])].sort((a, b) => a.localeCompare(b));
        fillFonts();
        toast(found.length ? t('找到 {0} 个等宽字体', found.length) : t('没有读到字体，请检查浏览器权限'), found.length ? 'ok' : 'error');
      } catch {
        toast(t('浏览器拒绝了读取本机字体'), 'error');
      }
    },
  }, t('扫描全部本机字体'));

  const ligatures = h('input', { type: 'checkbox', checked: settings.ligatures, onchange: () => update({ ligatures: ligatures.checked }) });

  const panel = h('div', { class: 'cfs-popover', role: 'dialog', 'aria-label': t('编辑器外观') },
    h('label', {}, h('span', {}, t('字体')), font),
    canScanAll() ? scan : null,
    slider('fontSize', t('字号'), 11, 24, 1),
    slider('lineHeight', t('行高'), 1.2, 2.2, 0.1),
    h('label', {}, h('span', {}, t('主题')), theme),
    h('label', {}, h('span', {}, t('连字')), ligatures),
  );
  panel.hidden = true;
  const button = h('button', {
    type: 'button', class: 'cfs-btn', title: t('编辑器外观'), 'aria-expanded': 'false',
    onclick: () => {
      panel.hidden = !panel.hidden;
      button.setAttribute('aria-expanded', String(!panel.hidden));
    },
  }, t('Aa 外观'));

  apply(host, settings, remeasure);
  host.addEventListener('pointerdown', () => {
    panel.hidden = true;
    button.setAttribute('aria-expanded', 'false');
  });
  return { button, panel };
}
