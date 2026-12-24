// Runs in the page's own world: typesets with the site's MathJax and sends requests
// through the site's jQuery, so they carry everything Codeforces' own requests do.
export {};
// A userscript sandbox sees the page's globals only through unsafeWindow.
declare const unsafeWindow: any;
const page = () => (typeof unsafeWindow === 'undefined' ? window : unsafeWindow) as any;

document.addEventListener('cfs:typeset', () => {
  const nodes = document.querySelectorAll('[data-cfs-typeset]');
  const MathJax = page().MathJax;
  if (!MathJax?.Hub) return;
  nodes.forEach((n) => {
    n.removeAttribute('data-cfs-typeset');
    MathJax.Hub.Queue(['Typeset', MathJax.Hub, n]);
  });
});

document.addEventListener('cfs:post', (event) => {
  const { id, url, body, multipart } = JSON.parse((event as CustomEvent<string>).detail);
  const win = page();
  const data: URLSearchParams | FormData = multipart ? new win.FormData() : new URLSearchParams();
  new URLSearchParams(body).forEach((value, key) => data.append(key, value));
  // A browser sends an untouched file input as an empty, unnamed file.
  if (multipart) data.append('sourceFile', new win.File([], ''));
  if (win._ftaa) data.set('ftaa', win._ftaa);
  if (win._bfaa) data.set('bfaa', win._bfaa);
  let tta: unknown;
  try {
    tta = win.Codeforces?.tta?.();
  } catch {
    // tta() throws when its cookie is absent; the request still goes out without it.
  }
  if (tta) data.set('_tta', String(tta));
  const reply = (status: number, text: string, finalUrl = '') =>
    document.dispatchEvent(new CustomEvent('cfs:posted', { detail: JSON.stringify({ id, status, text, finalUrl }) }));
  if (win.jQuery && !multipart) {
    // Codeforces' own ajax hooks add the CSRF token and headers.
    win.jQuery.ajax({
      url,
      type: 'POST',
      data: data.toString(),
      dataType: 'text',
      complete: (xhr: { status: number; responseText: string }) => reply(xhr.status, xhr.responseText ?? ''),
    });
    return;
  }
  const headers: Record<string, string> = multipart
    ? {}
    : { 'X-Csrf-Token': String(data.get('csrf_token') ?? ''), 'X-Requested-With': 'XMLHttpRequest' };
  win.fetch(url, { method: 'POST', credentials: 'same-origin', headers, body: data }).then(
    async (r: Response) => reply(r.status, await r.text(), r.url),
    () => reply(0, ''),
  );
});

document.addEventListener('cfs:fill', () => {
  const root = document.documentElement;
  const source = root.getAttribute('data-cfs-source');
  if (source === null) return;
  root.removeAttribute('data-cfs-source');
  // Only when the page shows its ACE editor; otherwise the textarea is all there is.
  if (document.getElementById('editor')) page().ace?.edit('editor').setValue(source, -1);
});

document.dispatchEvent(new Event('cfs:bridge-ready'));
