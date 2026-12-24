// Translation runs here: no page CORS, one shared cache, and the API key never enters the page.
import { t } from './lang';
import './cph-router';
import { deeplWeb } from './deepl-web';
import { http } from './net';
import { loadSettings, type Settings, type TranslateRequest, type TranslateResponse } from './shared';

async function hash(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf).slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join('');
}

async function request(url: string, init: Parameters<typeof http>[1]): Promise<any> {
  const res = await http(url, init);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function chunk(texts: string[], maxItems: number, maxChars: number): string[][] {
  const out: string[][] = [];
  let size = 0;
  for (const t of texts) {
    const last = out.at(-1);
    if (!last || last.length >= maxItems || size + t.length > maxChars) {
      out.push([t]);
      size = t.length;
    } else {
      last.push(t);
      size += t.length;
    }
  }
  return out;
}

async function microsoft(texts: string[], s: Settings): Promise<string[]> {
  const data = await request(
    `https://edge.microsoft.com/translate/translatetext?from=&to=${encodeURIComponent(s.targetLang)}&isEnterpriseClient=false`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(texts) },
  );
  return data.map((d: any) => d.translations[0].text);
}

async function google(texts: string[], s: Settings): Promise<string[]> {
  const tl = s.targetLang === 'zh-Hans' ? 'zh-CN' : s.targetLang === 'zh-Hant' ? 'zh-TW' : s.targetLang;
  return Promise.all(
    texts.map(async (q) => {
      const data = await request(
        `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${tl}&dt=t`,
        { method: 'POST', body: new URLSearchParams({ q }) },
      );
      return data[0].map((seg: any[]) => seg[0]).join('');
    }),
  );
}

async function openai(texts: string[], s: Settings): Promise<string[]> {
  if (!s.openaiKey || !s.openaiModel) throw new Error(t('请先在设置中填写 API Key 和模型名'));
  const data = await request(`${s.openaiBase.replace(/\/+$/, '')}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.openaiKey}` },
    body: JSON.stringify({
      model: s.openaiModel,
      messages: [
        {
          role: 'system',
          content: `Translate competitive programming statement fragments into ${s.targetLang}. Keep every {{n}} placeholder exactly. Reply with only a JSON array of strings, same length and order as the input.`,
        },
        { role: 'user', content: JSON.stringify(texts) },
      ],
    }),
  });
  const raw: string = data.choices[0].message.content;
  const arr = JSON.parse(raw.slice(raw.indexOf('['), raw.lastIndexOf(']') + 1));
  if (!Array.isArray(arr) || arr.length !== texts.length) throw new Error(t('模型返回的段落数量不一致'));
  return arr.map(String);
}

async function deepl(texts: string[], s: Settings): Promise<string[]> {
  const targets: Record<string, string> = { 'zh-Hans': 'ZH-HANS', 'zh-Hant': 'ZH-HANT', en: 'EN-US', pt: 'PT-BR' };
  const escape = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const unescape = (t: string) => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  // Free-plan keys end in ":fx" and have their own host.
  const host = s.deeplKey.endsWith(':fx') ? 'api-free.deepl.com' : 'api.deepl.com';
  const res = await http(`https://${host}/v2/translate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `DeepL-Auth-Key ${s.deeplKey}` },
    body: JSON.stringify({
      // Formulas travel as <x>n</x>, which DeepL is told to leave alone.
      text: texts.map((t) => escape(t).replace(/\{\{(\d+)\}\}/g, '<x>$1</x>')),
      target_lang: targets[s.targetLang] ?? s.targetLang.toUpperCase(),
      tag_handling: 'xml',
      ignore_tags: ['x'],
      // Free of charge, and steers words such as "array" or "tree" to their programming sense.
      context: 'A competitive programming problem statement about algorithms and data structures.',
      model_type: 'prefer_quality_optimized',
    }),
  });
  if (res.status === 403) throw new Error(t('DeepL Key 无效，请到设置中检查'));
  if (res.status === 456) throw new Error(t('DeepL 本月额度已用完，可在设置中换成其他翻译服务'));
  if (!res.ok) throw new Error(t('DeepL 返回 HTTP {0}', res.status));
  const data = await res.json();
  return data.translations.map((d: any) => unescape(d.text.replace(/<x>(\d+)<\/x>/g, '{{$1}}')));
}

function authHeader(auth: string): Record<string, string> {
  const named = /^([\w-]+):\s*(.+)$/.exec(auth);
  if (named) return { [named[1]]: named[2] };
  return auth ? { Authorization: /\s/.test(auth) ? auth : `Bearer ${auth}` } : {};
}

async function deeplx(texts: string[], s: Settings): Promise<string[]> {
  if (!s.deeplxUrl) throw new Error(t('请先在设置中填写 DeepLX 地址'));
  const url = new URL(s.deeplxUrl);
  if (url.pathname === '/') url.pathname = '/translate';
  const targets: Record<string, string> = { 'zh-Hans': 'ZH', 'zh-Hant': 'ZH-HANT', pt: 'PT-BR' };
  const one = async (text: string): Promise<string> => {
    const res = await http(url.href, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeader(s.deeplxAuth) },
      body: JSON.stringify({ text, source_lang: 'auto', target_lang: targets[s.targetLang] ?? s.targetLang.toUpperCase() }),
    });
    const data = res.ok ? await res.json() : undefined;
    if (typeof data?.data !== 'string' || !data.data) throw new Error(t('DeepLX 返回 HTTP {0}', data?.code ?? res.status));
    return data.data;
  };
  // One request for the lot, a paragraph per line: fewer requests, fewer refusals.
  const lines = (await one(texts.join('\n'))).split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length === texts.length) return lines;
  const out: string[] = [];
  for (const text of texts) out.push(await one(text));
  return out;
}

const PROVIDERS = {
  deeplx: { run: deeplx, items: 50, chars: 2000 },
  // Splits and queues its visits itself.
  deeplweb: { run: (texts: string[], s: Settings) => deeplWeb!(texts, s.targetLang), items: 1000, chars: 1_000_000 },
  deepl: { run: deepl, items: 50, chars: 20000 },
  microsoft: { run: microsoft, items: 50, chars: 8000 },
  google: { run: google, items: 6, chars: 4000 },
  openai: { run: openai, items: 20, chars: 5000 },
};

const inflight = new Map<string, Promise<string>>();
let notice: string | undefined;

async function translate(texts: string[], background = false): Promise<string[]> {
  const s = await loadSettings();
  // With a key DeepL means its API; without one, its website where tabs can be opened.
  const service = s.provider !== 'deepl' || s.deeplKey ? s.provider : deeplWeb ? 'deeplweb' : 'microsoft';
  if (service === 'deeplweb' && background) return [];
  const provider = PROVIDERS[service];
  const prefix = `t:${service}:${s.provider === 'openai' ? s.openaiModel : ''}:${s.targetLang}:`;
  const keys = await Promise.all(texts.map(async (t) => prefix + (await hash(t))));
  const cached = (await chrome.storage.local.get(keys)) as Record<string, string>;

  const missing = new Map<string, string>();
  keys.forEach((k, i) => {
    if (cached[k] === undefined && !inflight.has(k)) missing.set(k, texts[i]);
  });

  if (missing.size) {
    const todoKeys = [...missing.keys()];
    let offset = 0;
    // Batches are independent, so they go out in parallel.
    for (const batch of chunk([...missing.values()], provider.items, provider.chars)) {
      const batchKeys = todoKeys.slice(offset, (offset += batch.length));
      const job = provider.run(batch, s).then(
        async (result) => {
          await chrome.storage.local.set(Object.fromEntries(batchKeys.map((k, i) => [k, result[i]])));
          return result;
        },
        (e) => {
          if (service !== 'deeplweb') throw e;
          // Not cached, so DeepL is tried again next time.
          notice = t('{0}，这次改用微软翻译', e?.message ?? e);
          return microsoft(batch, s);
        },
      );
      batchKeys.forEach((k, i) => {
        const one = job.then((r) => r[i]).finally(() => inflight.delete(k));
        one.catch(() => {});
        inflight.set(k, one);
      });
    }
  }

  return Promise.all(keys.map((k) => cached[k] ?? inflight.get(k) ?? chrome.storage.local.get(k).then((r) => r[k] as string)));
}

/** A template link. No cookies are sent, and the result is only ever shown as editor text. */
async function fetchText(url: string): Promise<string> {
  await loadSettings();
  const res = await http(url, { method: 'GET', anonymous: true }).catch(() => {
    throw new Error(t('读取失败：请检查链接，或改用 GitHub / Gist 的 Raw 链接'));
  });
  if (!res.ok) throw new Error(t('链接返回 HTTP {0}', res.status));
  return res.text();
}

chrome.runtime.onMessage.addListener((msg: TranslateRequest | { type: 'options' | 'warm' } | { type: 'fetch-text'; url: string }, sender, reply) => {
  if (sender.id !== chrome.runtime.id) return;
  if (msg.type === 'options') {
    chrome.runtime.openOptionsPage();
    return;
  }
  // Open the connection before the first real request: DNS + TLS dominate its latency.
  if (msg.type === 'warm') {
    loadSettings().then((s) => {
      if (s.provider === 'microsoft' || (s.provider === 'deepl' && !s.deeplKey)) http('https://edge.microsoft.com/translate/translatetext', { method: 'HEAD' }).catch(() => {});
    });
    return;
  }
  if (msg.type === 'fetch-text') {
    fetchText(msg.url).then(
      (text) => reply({ ok: true, text }),
      (e) => reply({ ok: false, error: String(e?.message ?? e) }),
    );
    return true;
  }
  if (msg.type !== 'translate') return;
  translate(msg.texts, msg.background).then(
    (texts) => {
      reply({ ok: true, texts, notice } satisfies TranslateResponse);
      notice = undefined;
    },
    (e) => reply({ ok: false, error: String(e?.message ?? e) } satisfies TranslateResponse),
  );
  return true;
});
