// Coding fonts: what is installed on this machine, plus web fonts loaded on demand.
// A font id is '' (default), 'local:<family>' or 'cdn:<fontsource id>'.

export const CDN_FONTS: Record<string, string> = {
  'jetbrains-mono': 'JetBrains Mono',
  'fira-code': 'Fira Code',
  'cascadia-code': 'Cascadia Code',
  'source-code-pro': 'Source Code Pro',
  'ibm-plex-mono': 'IBM Plex Mono',
  'geist-mono': 'Geist Mono',
  'roboto-mono': 'Roboto Mono',
  'ubuntu-mono': 'Ubuntu Mono',
  inconsolata: 'Inconsolata',
  'victor-mono': 'Victor Mono',
};

const KNOWN = [
  // Maple's builds install under separate family names.
  'Maple Mono NF CN', 'Maple Mono Normal NF CN', 'Maple Mono CN', 'Maple Mono Normal CN',
  'Maple Mono NF', 'Maple Mono Normal NF', 'Maple Mono', 'Maple Mono Normal', 'Maple Mono SC NF',
  'Cascadia Code', 'Cascadia Mono', 'Consolas', 'JetBrains Mono', 'JetBrainsMono Nerd Font', 'Fira Code', 'FiraCode Nerd Font',
  'CaskaydiaCove Nerd Font', 'Source Code Pro', 'Hack', 'Iosevka', 'Sarasa Mono SC', 'IBM Plex Mono',
  'Roboto Mono', 'Ubuntu Mono', 'DejaVu Sans Mono', 'Inconsolata', 'Victor Mono', 'MonoLisa', 'Operator Mono', 'Dank Mono',
  'Geist Mono', 'Menlo', 'Monaco', 'SF Mono', 'Lucida Console', 'Courier New',
];

const context = document.createElement('canvas').getContext('2d')!;
const width = (font: string, text: string) => {
  context.font = `72px ${font}`;
  return context.measureText(text).width;
};

/** A family is installed if it renders differently from at least one generic fallback. No permission needed. */
function installed(family: string): boolean {
  const sample = 'mmmmmmmmmmlli10O@#';
  return ['monospace', 'serif'].some((base) => width(`"${family}", ${base}`, sample) !== width(base, sample));
}

export const detectFonts = () => KNOWN.filter(installed);

export const canScanAll = () => 'queryLocalFonts' in window;

/** Every installed monospace family. Chromium asks for permission; must run from a click. */
export async function scanAllFonts(): Promise<string[]> {
  const fonts: { family: string }[] = await (window as any).queryLocalFonts();
  return [...new Set(fonts.map((f) => f.family))].filter((family) => {
    const font = `"${family}", serif`;
    return width(font, 'iiiiiiiiii') === width(font, 'WWWWWWWWWW');
  });
}

const loaded = new Map<string, Promise<unknown>>();

function loadCdnFont(id: string): Promise<unknown> {
  let job = loaded.get(id);
  if (!job) {
    job = Promise.all(
      ['400', '700'].map(async (weight) => {
        const url = `https://cdn.jsdelivr.net/fontsource/fonts/${id}@latest/latin-${weight}-normal.woff2`;
        const face = new FontFace(`cfs-${id}`, `url(${url})`, { weight });
        document.fonts.add(await face.load());
      }),
    );
    job.catch(() => loaded.delete(id));
    loaded.set(id, job);
  }
  return job;
}

/** CSS font-family for an id, after any download it needs. */
export async function resolveFont(id: string): Promise<string> {
  const [kind, name] = [id.slice(0, id.indexOf(':')), id.slice(id.indexOf(':') + 1)];
  if (kind === 'cdn' && CDN_FONTS[name]) {
    await loadCdnFont(name);
    return `"cfs-${name}", monospace`;
  }
  return kind === 'local' ? `"${name.replace(/["\\]/g, '')}", monospace` : 'var(--mono)';
}
