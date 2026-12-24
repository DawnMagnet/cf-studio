// templates/<language>/<kind>.* -> src/templates.json: bundled with both builds and attached to
// every release, from where installed copies pick up newer templates.
import { readdir, readFile, writeFile } from 'node:fs/promises';

export async function packTemplates() {
  const templates = {};
  for (const family of (await readdir('templates')).sort()) {
    templates[family] = {};
    for (const file of (await readdir(`templates/${family}`)).sort()) {
      templates[family][file.split('.')[0]] = (await readFile(`templates/${family}/${file}`, 'utf8')).replace(/\r\n/g, '\n');
    }
  }
  await writeFile('src/templates.json', JSON.stringify({ format: 1, templates }, null, 1) + '\n');
}
