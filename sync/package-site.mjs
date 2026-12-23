// Prepare an isolated upload folder. No Git integration or cloud credentials required.
import { mkdir, copyFile, writeFile } from 'node:fs/promises';
import { bundleDocuments } from './bundle.mjs';
import { resolve } from 'node:path';
const out = resolve(process.argv[2] || 'dist-sync');
for (const path of ['api', 'designer']) await mkdir(resolve(out, path), { recursive: true });
for (const file of [
  'reader.js',
  'native.js',
  'server.js',
  'api/studio.js',
  'package.json',
  'vercel.json',
  'build.js',
])
  await copyFile(new URL('./' + file, import.meta.url), resolve(out, file));
for (const file of [
  'app.js',
  'render.js',
  'state.js',
  'index.html',
  'style.css',
  'publish.js',
  'sync.js',
])
  await copyFile(new URL('../designer/' + file, import.meta.url), resolve(out, 'designer', file));

if (process.argv[3]) await bundleDocuments(out, true);
if (process.argv[3])
  await writeFile(resolve(out, 'portfolio-origin.txt'), new URL(process.argv[3]).origin);
