import { put } from '@vercel/blob';
import { stores } from './access.js';
import { execFileSync } from 'node:child_process';
import { rename, copyFile, rm } from 'node:fs/promises';
const env = process.env;
if (env.VERCEL_ENV !== 'production') throw Error('Only production can run this standalone Studio.');
if (!env.STUDIO_PASSWORD || env.STUDIO_PASSWORD.trim().length < 20)
  throw Error('Choose a random STUDIO_PASSWORD with at least 20 characters.');
const { DRAFT, LIVE } = stores(env);
// Validate access modes with empty marker files. Never overwrite an existing portfolio.
await put('profolio/connected.txt', 'ok', {
  ...DRAFT,
  access: 'private',
  addRandomSuffix: false,
  allowOverwrite: true,
});
const marker = await put('profolio/connected.txt', 'ok', {
  ...LIVE,
  access: 'public',
  addRandomSuffix: false,
  allowOverwrite: true,
});
const id = new URL(marker.url).hostname.match(
  /^([a-z0-9]+)\.public\.blob\.vercel-storage\.com$/,
)?.[1];
if (!id) throw Error('Invalid public store URL.');
function build(settings) {
  execFileSync(process.execPath, ['build.js'], { env: settings });
}
build({ VERCEL_ENV: 'production', PUBLIC_STORE_NAME: id });
await rename('public', 'site');
build({ VERCEL_ENV: 'preview', BLOB_STORE_ID: 'draft', PUBLISHED_STORE_ID: 'live' });
await rename('public/designer', 'site/designer');
const dir = 'site/designer/';
await copyFile('login.js', dir + 'login.js');
await rm('public/index.html');
