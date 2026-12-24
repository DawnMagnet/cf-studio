// Runs on deepl.com, and only in a tab that gm/deepl-web.ts opened: waits for the translation to
// settle and hands it back. Anyone else's visit to DeepL is left alone.
declare function GM_setValue(key: string, value: unknown): void;

export function work() {
  const id = new URLSearchParams(location.search).get('cfs-job');
  if (!id) return;
  let last = '';
  let since = 0;
  const timer = setInterval(() => {
    const text = document.querySelector<HTMLElement>('[data-testid="translator-target-input"]')?.innerText.trim() ?? '';
    if (text !== last) {
      last = text;
      since = Date.now();
    } else if (text && !text.includes('[...]') && Date.now() - since >= 1500) {
      clearInterval(timer);
      GM_setValue(`deepl-result:${id}`, text);
    }
  }, 300);
}
