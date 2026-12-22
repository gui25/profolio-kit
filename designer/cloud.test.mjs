import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { defaults } from './state.js';

test('Protected Studio separates draft revisions and public content', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'studio-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  execFileSync(process.execPath, ['sync/package-site.mjs', dir]);
  const { handle } = await import(pathToFileURL(join(dir, 'server.js')));
  const env = {
    VERCEL_ENV: 'preview',
    VERCEL_URL: 'studio.example',
    BLOB_STORE_ID: 'drafts',
    PUBLISHED_STORE_ID: 'live',
  };
  let draft, live;
  const store = {
    async get(path, o) {
      assert.equal(o.storeId, 'drafts');
      assert.equal(o.useCache, false);
      if (!draft) return null;
      if (o.ifNoneMatch === 'v1') return { statusCode: 304 };
      return { stream: draft, blob: { etag: 'v1' } };
    },
    async put(path, content, o) {
      if (o.access === 'private') {
        assert.equal(o.storeId, 'drafts');
        if (draft && (!o.allowOverwrite || o.ifMatch !== 'v1')) throw Error('precondition failed');
        draft = content;
        return { etag: 'v1' };
      }
      assert.equal(path, 'portfolio.json');
      assert.equal(o.storeId, 'live');
      live = JSON.parse(content);
      return { url: 'https://example.org/portfolio.json' };
    },
  };
  const request = (body, headers = {}, overrides = {}) =>
    handle(
      new Request('https://studio.example/api/studio', {
        method: body ? 'POST' : 'GET',
        body: JSON.stringify(body),
        headers: {
          'x-profolio': 'studio',
          'sec-fetch-site': 'same-origin',
          'content-type': 'application/json',
          ...headers,
        },
      }),
      store,
      { ...env, ...overrides },
    );
  const data = {
    ...defaults(),
    hero: 'text',
    grid: 'compact',
    image: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB',
  };
  data.projects[0].image = data.image;
  const save = { action: 'save', revision: null, data };
  assert.equal((await request(save, {}, { VERCEL_ENV: 'production' })).status, 403);
  assert.equal((await request(save, { origin: 'https://other.example' })).status, 403);
  assert.equal((await request(undefined, { 'sec-fetch-site': 'cross-site' })).status, 403);
  assert.equal((await request({ ...save, data: 'x'.repeat(4000001) })).status, 413);
  assert.equal((await (await request()).json()).data, null);
  assert.equal((await request(save)).status, 200);
  assert.equal((await request(save)).status, 409);
  assert.equal((await request({ ...save, revision: 'stale' })).status, 409);
  assert.equal((await (await request()).json()).data.image, data.image);
  assert.equal((await (await request(undefined, { 'x-revision': 'v1' })).json()).unchanged, true);
  assert.equal((await request({ action: 'publish', revision: 'old' })).status, 409);
  assert.equal(live, undefined);
  assert.equal((await request({ action: 'publish', revision: 'v1' })).status, 200);
  assert.equal(live.image, '');
  assert.equal(live.projects[0].image, '');
  execFileSync(process.execPath, ['build.js'], {
    cwd: dir,
    env: { VERCEL_ENV: 'production', PUBLIC_STORE_NAME: 'store_example' },
  });
  assert.deepEqual(readdirSync(join(dir, 'public')).sort(), [
    'index.html',
    'page.js',
    'render.js',
    'state.js',
  ]);
});
