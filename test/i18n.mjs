// Every interface string must be wrapped in t() and translated into every language,
// with the same {n} placeholders.
import { readdir, readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const files = (await readdir('src', { recursive: true })).filter((f) => f.endsWith('.ts'));
const used = new Set();
const unwrapped = [];
for (const file of files) {
  // families.ts keeps one label that is translated where it is shown.
  const code = (await readFile(`src/${file}`, 'utf8')).replace(/\/\*[\s\S]*?\*\/|(?<=^|\s)\/\/.*$/gm, '');
  for (const m of code.matchAll(/\bt\(\s*'((?:[^'\\]|\\.)*)'/g)) if (/[\u4e00-\u9fff]/.test(m[1])) used.add(m[1]);
  const rest = code.replace(/\bt\(\s*'(?:[^'\\]|\\.)*'/g, '');
  if (file === 'families.ts' || file === 'lang.ts') continue;
  for (const line of rest.split('\n')) if (/[\u4e00-\u9fff]/.test(line)) unwrapped.push(`${file}: ${line.trim()}`);
}
// The options page words its own text nodes.
const html = (await readFile('static/options.html', 'utf8')).replace(/<(style|script)[\s\S]*?<\/\1>|<title>.*?<\/title>/g, '');
for (const text of html.split(/<[^>]*>/).map((s) => s.trim())) if (/[\u4e00-\u9fff]/.test(text)) used.add(text);
used.add('其他语言').add('现代化界面、分屏代码编辑器、题目预加载与快速翻译。');

assert.deepEqual(unwrapped, [], 'text that bypasses t()');

const marks = (s) => (s.match(/\{\d+\}/g) ?? []).sort().join();
const codes = (await readdir('src/locales')).map((f) => f.replace('.json', ''));
const locales = Object.fromEntries(await Promise.all(codes.map(async (c) => [c, JSON.parse(await readFile(`src/locales/${c}.json`, 'utf8'))])));
const problems = [];
for (const code of codes.filter((c) => c !== 'zh-Hans')) {
  for (const key of used) {
    const value = locales[code].ui[key];
    if (!value) problems.push(`${code} lacks: ${key}`);
    else if (marks(value) !== marks(key)) problems.push(`${code} placeholders differ: ${key}`);
  }
}
const siteKeys = Object.keys(locales['zh-Hans'].site);
for (const code of codes.filter((c) => c !== 'en' && c !== 'ru')) {
  for (const key of siteKeys) if (!locales[code].site[key]) problems.push(`${code} lacks site word: ${key}`);
}
assert.deepEqual(problems, []);
console.log(`PASS: ${used.size} strings, ${siteKeys.length} site words, ${codes.length} languages`);
