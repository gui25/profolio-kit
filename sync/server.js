import { createHash } from 'node:crypto';
// Blob GET uses HTTP entity tags. Conditional writes use the storage API representation.
function tag(value) {
  return typeof value === 'string' ? value.replace(/^"([^"]+)"$/, '$1') : value;
}
import { normalize, publicContent, publishItem } from './designer/state.js';
const reply = (value, status = 200) =>
  Response.json(value, {
    status,
    headers: { 'Cache-Control': 'private,no-store', 'X-Content-Type-Options': 'nosniff' },
  });
export const visible = publicContent;
// Authentication is enforced by Vercel Deployment Protection on this dedicated preview.
// Never expose this endpoint in production or connect untrusted preview branches.
export async function handle(req, storage, env) {
  const privateID = env.BLOB_STORE_ID,
    publicID = env.PUBLISHED_STORE_ID;
  if (
    env.VERCEL_ENV !== 'preview' ||
    !env.VERCEL_URL ||
    !privateID ||
    !publicID ||
    privateID === publicID
  )
    return reply({ error: 'disabled' }, 403);
  if (
    req.headers.get('x-profolio') !== 'studio' ||
    req.headers.get('sec-fetch-site') !== 'same-origin'
  )
    return reply({ error: 'origin' }, 403);
  if (!['GET', 'POST'].includes(req.method)) return reply({ error: 'method' }, 405);
  const read = { access: 'private', storeId: privateID, useCache: false };
  const write = {
    access: 'private',
    storeId: privateID,
    contentType: 'application/json',
    addRandomSuffix: false,
  };
  const path = 'workspace/v1.json';
  let writingLive = false;
  async function writeBlob(key, content, options) {
    if (options.ifMatch && storage.head && options.ifMatch.startsWith('"')) {
      const metadata = await storage.head(
        key,
        options.access === 'private' ? { storeId: privateID } : { storeId: publicID },
      );
      if (!metadata.etag || tag(metadata.etag) !== tag(options.ifMatch))
        throw Error('precondition failed');
      options.ifMatch = metadata.etag;
    }
    return storage.put(key, content, options);
  }
  try {
    if (req.method === 'GET') {
      const tag = req.headers.get('x-revision');
      const result = await storage.get(path, { ...read, ...(tag ? { ifNoneMatch: tag } : {}) });
      if (result?.statusCode === 304) return reply({ unchanged: true });
      if (!result) return reply({ revision: null, data: null });
      return reply({
        data: normalize(await new Response(result.stream).json()),
        revision: result.blob.etag,
      });
    }
    if (
      (req.headers.has('origin') && req.headers.get('origin') !== new URL(req.url).origin) ||
      req.headers.get('content-type') !== 'application/json'
    )
      return reply({ error: 'origin' }, 403);
    const raw = await req.text();
    if (Buffer.byteLength(raw) > 4000000) return reply({ error: 'size' }, 413);
    let body;
    try {
      body = JSON.parse(raw);
    } catch {
      return reply({ error: 'json' }, 400);
    }
    const revision = body?.revision;
    if (
      revision !== null &&
      (typeof revision !== 'string' || !revision || revision.length > 200 || revision.includes('*'))
    )
      return reply({ error: 'revision' }, 400);
    async function readLive() {
      const result = await storage.get('portfolio.json', {
        access: 'public',
        storeId: publicID,
        useCache: false,
      });
      if (!result) return { data: null, etag: null };
      return { data: visible(await new Response(result.stream).json()), etag: result.blob.etag };
    }
    if (body.action === 'live') return reply(await readLive());
    if (body.action === 'save') {
      let data;
      try {
        data = normalize(body.data);
      } catch {
        return reply({ error: 'content' }, 400);
      }
      // First writes must never overwrite an existing draft.
      const options = revision
        ? { allowOverwrite: true, ifMatch: revision }
        : { allowOverwrite: false };
      const result = await writeBlob(path, JSON.stringify(data), { ...write, ...options });
      return reply({ revision: result.etag });
    }
    if (body.action !== 'publish' || !revision) return reply({ error: 'action' }, 400);
    const current = await storage.get(path, read);
    if (!current || !tag(revision) || tag(current.blob.etag) !== tag(revision))
      return reply({ error: 'conflict' }, 409);
    let page = visible(await new Response(current.stream).json());
    let guard = {};
    if (body.data !== undefined) {
      const live = await readLive();
      // Only the explicit null ETag returned by an empty public store permits creation.
      if (tag(live.etag) !== tag(body.data?.etag) || (live.data && !live.etag))
        return reply({ error: 'stale-live' }, 409);
      try {
        page = publishItem(live.data, page, body.data);
      } catch {
        return reply({ error: 'content' }, 400);
      }
      guard = live.data ? { ifMatch: live.etag } : { allowOverwrite: false };
    }
    writingLive = true;
    const result = await writeBlob('portfolio.json', JSON.stringify(page), {
      access: 'public',
      storeId: publicID,
      contentType: 'application/json',
      allowOverwrite: true,
      addRandomSuffix: false,
      cacheControlMaxAge: 60,
      ...guard,
    });
    return reply({
      published: true,
      url: result.url,
      revision,
      edition: createHash('sha256').update(JSON.stringify(page)).digest('hex'),
    });
  } catch (e) {
    if (
      /precondition|already exists|alreadyexists|condition failed/i.test(e.name + ' ' + e.message)
    )
      return reply({ error: writingLive ? 'stale-live' : 'conflict' }, 409);
    return reply({ error: 'storage' }, 503);
  }
}
