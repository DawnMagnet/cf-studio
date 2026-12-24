import { t } from '../lang';
// Page fetch is bound by CORS; GM_xmlhttpRequest is not.
declare function GM_xmlhttpRequest(details: Record<string, unknown>): void;

export function http(url: string, init: { method: string; headers?: Record<string, string>; body?: string | URLSearchParams; anonymous?: boolean }) {
  const form = init.body instanceof URLSearchParams;
  return new Promise<{ ok: boolean; status: number; json: () => Promise<any>; text: () => Promise<string> }>((resolve, reject) => {
    GM_xmlhttpRequest({
      url,
      method: init.method,
      anonymous: init.anonymous,
      headers: { ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' } : {}), ...init.headers },
      data: init.body?.toString(),
      timeout: 30_000,
      onload: (r: { status: number; responseText: string }) =>
        resolve({ ok: r.status >= 200 && r.status < 300, status: r.status, json: async () => JSON.parse(r.responseText), text: async () => r.responseText }),
      onerror: () => reject(new Error(t('网络请求失败'))),
      ontimeout: () => reject(new Error(t('请求超时'))),
    });
  });
}
