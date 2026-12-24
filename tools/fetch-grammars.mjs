// Downloads the prebuilt Tree-sitter grammars (only the .wasm files) into vendor/, at the versions
// pinned in src/grammars.json. The npm packages also carry tens of MB of native builds and C sources.
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';

const pinned = JSON.parse(await readFile('src/grammars.json', 'utf8'));
await mkdir('vendor', { recursive: true });
for (const [family, { pkg, version, file }] of Object.entries(pinned)) {
  // Already there: delete vendor/ after changing a version.
  if (await access(`vendor/${family}.wasm`).then(() => true, () => false)) continue;
  const res = await fetch(`https://cdn.jsdelivr.net/npm/${pkg}@${version}/${file}`);
  if (!res.ok) throw new Error(`${pkg}@${version}: HTTP ${res.status}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  await writeFile(`vendor/${family}.wasm`, bytes);
  console.log(`${family}: ${pkg}@${version} ${(bytes.length / 1024).toFixed(0)} KB`);
}
