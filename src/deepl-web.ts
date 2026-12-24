// Translating through the DeepL website needs to open tabs, which only the userscript build does.
// The userscript swaps this for gm/deepl-web.ts.
export const deeplWeb = null as ((texts: string[], target: string) => Promise<string[]>) | null;
