// Single-file build: the same modules the extension loads separately, in the same order.
export {};

async function boot() {
  // On DeepL the script only reads back translations it asked for.
  if (location.hostname === 'www.deepl.com') return (await import('./gm/deepl-worker')).work();
  await import('./gm/ui');
  await import('./early');
  await import('./background');
  await import('./gm/menu');
  await import('./bridge');
  await import('./main');
}

// At document-start even <html> may not exist yet.
if (document.documentElement) boot();
else {
  new MutationObserver((_, observer) => {
    if (!document.documentElement) return;
    observer.disconnect();
    boot();
  }).observe(document, { childList: true });
}
