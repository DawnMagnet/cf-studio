import * as esbuild from 'esbuild';
import { cp, mkdir, rm } from 'node:fs/promises';
import { packTemplates } from './tools/pack-templates.mjs';

const watch = process.argv.includes('--watch');
await packTemplates();
await rm('dist', { recursive: true, force: true });
await mkdir('dist', { recursive: true });
await cp('static', 'dist', { recursive: true });
await cp('node_modules/katex/dist/katex.min.css', 'dist/katex/katex.min.css', { recursive: true });
// Tree-sitter: the runtime and one parser per language, each read only when first used.
await cp('vendor', 'dist/grammars', { recursive: true });
await cp('node_modules/web-tree-sitter/web-tree-sitter.wasm', 'dist/grammars/tree-sitter.wasm');
await cp('node_modules/katex/dist/fonts', 'dist/katex/fonts', { recursive: true, filter: (f) => !/\.(ttf|woff)$/.test(f) });

// The editor bundle is an ES module that main.js imports on demand.
await esbuild.build({
  entryPoints: ['src/workspace.ts'],
  outdir: 'dist',
  // Rarely used grammars become chunks that load only when asked for.
  splitting: true,
  // Only reached when web-tree-sitter runs under Node.
  external: ['module', 'fs/promises'],
  chunkNames: 'chunks/[name]-[hash]',
  bundle: true,
  format: 'esm',
  target: 'chrome120',
  charset: 'utf8',
  minify: !watch,
  legalComments: 'eof',
  logLevel: 'info',
});

const ctx = await esbuild.context({
  entryPoints: {
    early: 'src/early.ts',
    main: 'src/main.ts',
    bridge: 'src/bridge.ts',
    background: 'src/background.ts',
    options: 'src/options.ts',
  },
  outdir: 'dist',
  bundle: true,
  format: 'iife',
  target: 'chrome120',
  minify: !watch,
  legalComments: 'eof',
  logLevel: 'info',
});

if (watch) await ctx.watch();
else {
  await ctx.rebuild();
  await ctx.dispose();
}
