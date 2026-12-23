import { put } from '@vercel/blob';
import { stores } from './access.js';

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
export const url = marker.url;
