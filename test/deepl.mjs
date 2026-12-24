// Runs the real background worker against a fake network: what is sent to DeepL, what comes back,
// and which service is used with no key. Run from the project folder.
import * as esbuild from 'esbuild';
import { rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const out = resolve('dist-userscript/_bg.mjs');
await esbuild.build({
  entryPoints: ['src/background.ts'], outfile: out, bundle: true, format: 'esm', platform: 'node',
  plugins: [{ name: 'fake-net', setup: (b) => [b.onResolve({ filter: /^\.\/cph-router$/ }, () => ({ path: 'cph', namespace: 'none' })), b.onLoad({ filter: /.*/, namespace: 'none' }, () => ({ contents: '' })), b.onResolve({ filter: /^\.\/net$/ }, () => ({ path: 'net', namespace: 'fake' })),
    b.onLoad({ filter: /.*/, namespace: 'fake' }, () => ({ contents: 'export const http = (...a) => globalThis.fakeHttp(...a);' }))] }],
});
try {
  const store = {};
  let listener;
  globalThis.chrome = {
    storage: { local: {
      get: async (k) => Object.fromEntries([k].flat().filter((x) => x in store).map((x) => [x, store[x]])),
      set: async (o) => Object.assign(store, o),
    } },
    runtime: { id: 'me', openOptionsPage() {}, onMessage: { addListener: (f) => (listener = f) } },
  };
  const sent = [];
  globalThis.fakeHttp = async (url, init) => {
    sent.push({ url, init });
    const body = JSON.parse(init.body);
    const json = url.includes('deepl')
      ? { translations: body.text.map((t) => ({ text: `译:${t}` })) }
      : body.map((t) => ({ translations: [{ text: `微软:${t}` }] }));
    return { ok: true, status: 200, json: async () => json };
  };
  await import(pathToFileURL(out).href);
  const ask = (texts) => new Promise((done) => listener({ type: 'translate', texts }, { id: 'me' }, done));

  // Settings saved by an older version, no key: DeepL is selected but Microsoft answers.
  store.settings = { provider: 'microsoft', targetLang: 'zh-Hans' };
  assert.deepEqual((await ask(['a < b'])).texts, ['微软:a < b']);

  store.settings = { provider: 'microsoft', targetLang: 'zh-Hans', deeplKey: 'k:fx' };
  assert.deepEqual((await ask(['x'])).texts, ['微软:x'], 'an explicit choice is kept');

  store.settings = { provider: 'deepl', targetLang: 'zh-Hans', deeplKey: 'k:fx' };
  const text = 'If {{1}} < {{2}} & "n" > 0';
  assert.deepEqual((await ask([text])).texts, [`译:${text}`]);
  const { url, init } = sent.at(-1);
  assert.equal(url, 'https://api-free.deepl.com/v2/translate');
  assert.equal(init.headers.Authorization, 'DeepL-Auth-Key k:fx');
  assert.equal(JSON.parse(init.body).text[0], 'If <x>1</x> &lt; <x>2</x> &amp; "n" &gt; 0');

  // DeepLX: the server's address, its optional auth, and one request for several paragraphs.
  const seen = [];
  globalThis.fakeHttp = async (url, init) => {
    seen.push({ url, init });
    return { ok: true, status: 200, json: async () => ({ code: 200, data: JSON.parse(init.body).text.split('\n').map((l) => 'x:' + l).join('\n') }) };
  };
  store.settings = { provider: 'deeplx', targetLang: 'zh-Hans', deeplxUrl: 'https://deeplx.example' };
  assert.deepEqual((await ask(['one {{1}}', 'two'])).texts, ['x:one {{1}}', 'x:two']);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].url, 'https://deeplx.example/translate');
  assert.equal(seen[0].init.headers.Authorization, undefined);
  assert.equal(JSON.parse(seen[0].init.body).target_lang, 'ZH');
  for (const [auth, name, value] of [['abc', 'Authorization', 'Bearer abc'], ['X-Token: abc', 'X-Token', 'abc']]) {
    store.settings = { provider: 'deeplx', targetLang: 'de', deeplxUrl: 'https://deeplx.example/v1/translate', deeplxAuth: auth };
    await ask(['auth ' + auth]);
    assert.equal(seen.at(-1).url, 'https://deeplx.example/v1/translate');
    assert.equal(seen.at(-1).init.headers[name], value);
  }
  store.settings = { provider: 'deepl', targetLang: 'zh-Hans', deeplKey: 'k:fx' };

  globalThis.fakeHttp = async () => ({ ok: false, status: 456, json: async () => ({}) });
  assert.match((await ask(['new'])).error, /额度|quota/);
  console.log('deepl checks passed');
} finally {
  await rm(out, { force: true });
}
