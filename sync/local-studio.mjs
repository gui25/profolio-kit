// Offline editing assets. No deployment credentials or private API in a static build.
import { bundleDocuments } from './bundle.mjs';
import { copyFile, readFile, writeFile } from 'node:fs/promises';
const dir = 'dist/designer/';
await bundleDocuments(dir, true);
await copyFile('sync/native.js', dir + 'native.js');
await copyFile('sync/live.css', 'dist/live.css');
const html = await readFile(dir + 'index.html', 'utf8');
await writeFile(dir + 'index.html', html.replace('<html ', '<html data-local-studio="true" '));
