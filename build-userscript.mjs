import * as esbuild from 'esbuild';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { packTemplates } from './tools/pack-templates.mjs';

await packTemplates();

const katexVersion = JSON.parse(await readFile('node_modules/katex/package.json', 'utf8')).version;

const modesVersion = JSON.parse(await readFile('node_modules/@codemirror/legacy-modes/package.json', 'utf8')).version;

const treeSitterVersion = JSON.parse(await readFile('node_modules/web-tree-sitter/package.json', 'utf8')).version;

const banner = `// ==UserScript==
// @name         CF Studio — Codeforces enhanced
// @namespace    cf-studio
// @version      0.14.4
// @author       DawnMagnet
// @license      MIT
// @homepageURL  https://github.com/DawnMagnet/cf-studio
// @supportURL   https://github.com/DawnMagnet/cf-studio/issues
// @updateURL    https://cdn.jsdelivr.net/gh/DawnMagnet/cf-studio@dist/cf-studio.user.js
// @downloadURL  https://cdn.jsdelivr.net/gh/DawnMagnet/cf-studio@dist/cf-studio.user.js
// @icon         https://cdn.jsdelivr.net/gh/DawnMagnet/cf-studio@main/static/icons/icon-128.png
// @description  Modern interface, split-screen code editor, problem preloading and fast translation.
// @name:ja   CF Studio — Codeforces 拡張
// @description:ja   モダンな UI、分割コードエディタ、問題の先読みと高速翻訳。
// @name:ko   CF Studio — Codeforces 확장
// @description:ko   현대적 UI, 분할 코드 편집기, 문제 미리 불러오기와 빠른 번역.
// @name:ru   CF Studio — улучшенный Codeforces
// @description:ru   Современный интерфейс, редактор в разделённом экране, предзагрузка задач и быстрый перевод.
// @name:de   CF Studio — Codeforces erweitert
// @description:de   Moderne Oberfläche, Split-Screen-Editor, Vorladen und schnelle Übersetzung.
// @name:es   CF Studio — Codeforces mejorado
// @description:es   Interfaz moderna, editor a pantalla dividida, precarga y traducción rápida.
// @name:fr   CF Studio — Codeforces amélioré
// @description:fr   Interface moderne, éditeur en écran partagé, préchargement et traduction rapide.
// @name:pt   CF Studio — Codeforces aprimorado
// @description:pt   Interface moderna, editor em tela dividida, pré-carregamento e tradução rápida.
// @name:it   CF Studio — Codeforces potenziato
// @description:it   Interfaccia moderna, editor a schermo diviso, precaricamento e traduzione rapida.
// @name:hi   CF Studio — Codeforces संवर्धित
// @description:hi   आधुनिक इंटरफ़ेस, स्प्लिट-स्क्रीन कोड एडिटर, प्रश्न प्रीलोड और तेज़ अनुवाद।
// @name:zh-CN   CF Studio — Codeforces 增强
// @description:zh-CN   现代化界面、分屏代码编辑器、题目预加载与快速翻译。
// @name:zh-TW   CF Studio — Codeforces 增強
// @description:zh-TW   現代化介面、分割畫面程式編輯器、題目預先載入與快速翻譯。
// @match        https://codeforces.com/*
// @match        https://*.codeforces.com/*
// @match        https://www.deepl.com/*
// @run-at       document-start
// @require      https://cdn.jsdelivr.net/npm/katex@${katexVersion}/dist/katex.min.js
// @noframes
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_openInTab
// @grant        GM_xmlhttpRequest
// @grant        GM_registerMenuCommand
// @grant        GM_unregisterMenuCommand
// @grant        unsafeWindow
// @connect      edge.microsoft.com
// @connect      translate.googleapis.com
// @connect      api.deepl.com
// @connect      api-free.deepl.com
// @connect      localhost
// @connect      cdn.jsdelivr.net
// @connect      github.com
// @connect      githubusercontent.com
// @connect      *
// ==/UserScript==
`;

await esbuild.build({
  entryPoints: ['src/userscript.ts'],
  outfile: 'dist-userscript/cf-studio.user.js',
  bundle: true,
  format: 'iife',
  target: 'chrome120',
  charset: 'utf8',
  minify: true,
  legalComments: 'eof',
  banner: { js: banner },
  loader: { '.css': 'text', '.html': 'text' },
  inject: ['src/gm/chrome.ts'],
  define: { __KATEX_VERSION__: JSON.stringify(katexVersion), __MODES_VERSION__: JSON.stringify(modesVersion), __TREE_SITTER_VERSION__: JSON.stringify(treeSitterVersion) },
  plugins: [{
    name: 'gm-net',
    setup(b) {
      b.onResolve({ filter: /^katex$/ }, () => ({ path: resolve('src/gm/katex.ts') }));
      b.onResolve({ filter: /^\.\/katex-css$/ }, () => ({ path: resolve('src/gm/katex-css.ts') }));
      b.onResolve({ filter: /^\.\/mode-loader$/ }, () => ({ path: resolve('src/gm/mode-loader.ts') }));
      b.onResolve({ filter: /^\.\/ts-loader$/ }, () => ({ path: resolve('src/gm/ts-loader.ts') }));
      b.onResolve({ filter: /^\.\/deepl-web$/ }, () => ({ path: resolve('src/gm/deepl-web.ts') }));
      b.onResolve({ filter: /^\.\/net$/ }, () => ({ path: resolve('src/gm/net.ts') }));
      b.onResolve({ filter: /^\.\/load-workspace$/ }, () => ({ path: resolve('src/gm/load-workspace.ts') }));
      b.onLoad({ filter: /\.css$/ }, async (args) => ({
        contents: (await esbuild.transform(await readFile(args.path, 'utf8'), { loader: 'css', minify: true })).code,
        loader: 'text',
      }));
    },
  }],
  logLevel: 'info',
});
