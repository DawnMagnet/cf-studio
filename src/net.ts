/** Cross-origin requests for translation. The userscript build swaps in gm/net.ts. */
export async function http(url: string, init: { method: string; headers?: Record<string, string>; body?: string | URLSearchParams; anonymous?: boolean }) {
  const { anonymous, ...rest } = init;
  const res = await fetch(url, { ...rest, ...(anonymous ? { credentials: 'omit' as const } : {}), signal: AbortSignal.timeout(30_000) });
  return { ok: res.ok, status: res.status, json: () => res.json(), text: () => res.text() };
}
