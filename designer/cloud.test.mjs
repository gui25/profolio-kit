import { createHash } from 'node:crypto';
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
      return {
        stream: draft,
        blob: { etag: o.headers?.['accept-encoding'] === 'identity' ? '"v1"' : 'W/"v1"' },
      };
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
  const release = await request({ action: 'publish', revision: '"v1"' });
  assert.equal(release.status, 200);
  assert.equal(
    (await release.json()).edition,
    createHash('sha256').update(JSON.stringify(live)).digest('hex'),
  );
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

test('A publication removes drafts and hidden images in every language, preserving the private workspace', async () => {
  const { normalize, publicContent, labels } = await import('./state.js');
  const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB';
  const fr = {
    ...defaults(),
    lang: 'fr',
    labels: labels('fr'),
    hero: 'text',
    grid: 'compact',
    image,
  };
  fr.projects[0].image = image;
  const article = {
    lang: 'en',
    title: 'Testing',
    slug: 'testing',
    date: '2026-12-22',
    body: 'Plain text',
    draft: false,
  };
  const data = {
    ...defaults(),
    translations: { fr },
    posts: [article, { ...article, lang: 'fr', body: 'private', draft: true }],
  };
  const before = JSON.stringify(data);
  const out = publicContent(data);
  assert.equal(JSON.stringify(data), before);
  assert.equal(out.translations.fr.image, '');
  assert.equal(out.translations.fr.projects[0].image, '');
  assert.deepEqual(out.posts, [article]);
  assert.equal(JSON.stringify(out).includes('private'), false);
  assert.deepEqual(publicContent(out), out);
  assert.deepEqual(normalize(data), data);
  for (const change of [
    { date: '2026-02-29' },
    { draft: undefined },
    { draft: 0 },
    { slug: '../test' },
    { lang: 'ar' },
    { title: ' ' },
    { body: 'x'.repeat(30001) },
  ]) {
    assert.throws(() => normalize({ ...data, posts: [{ ...article, ...change }] }));
  }
  assert.throws(() => normalize({ ...data, posts: [article, article] }));
  assert.throws(() => normalize({ ...data, translations: { de: fr } }));
  assert.throws(() => normalize({ ...data, translations: { fr: { ...fr, posts: [] } } }));
  assert.throws(() => normalize({ ...data, translations: { en: defaults() } }));
});

test('Local migration covers the template languages and strips MDX components', async () => {
  const { convert } = await import('../sync/import.mjs');
  const { languages } = await import('./state.js');
  const page = await convert('pt-BR');
  assert.equal(page.lang, 'pt-BR');
  assert.equal(Object.keys(page.translations).length + 1, Object.keys(languages).length);
  assert.ok(page.posts.every((post) => !post.body.includes('<GridLab')));
  await assert.rejects(convert('xx'));
});

test('individual release cannot leak profile changes, other pages or drafts, and checks both revisions', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'studio-partial-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  execFileSync(process.execPath, ['sync/package-site.mjs', dir]);
  const { handle } = await import(pathToFileURL(join(dir, 'server.js')));
  const env = {
    VERCEL_ENV: 'preview',
    VERCEL_URL: 'test.example',
    BLOB_STORE_ID: 'draft',
    PUBLISHED_STORE_ID: 'live',
  };
  let live = defaults();
  const draft = structuredClone(live);
  draft.name = 'Private change';
  draft.email = 'hidden@example.org';
  draft.projects[0].title = 'Changed project';
  draft.projects[1].title = 'Hidden update';
  const post = {
    lang: 'en',
    title: 'Article',
    body: 'Text',
    slug: 'article',
    date: '2026-12-22',
    draft: false,
  };
  draft.posts = [post, { ...post, slug: 'private', draft: true, title: 'Secret' }];
  const store = {
    async get(path, o) {
      const pub = path === 'portfolio.json';
      assert.equal(o.access, pub ? 'public' : 'private');
      assert.equal(o.storeId, pub ? 'live' : 'draft');
      return {
        stream: JSON.stringify(pub ? live : draft),
        blob: {
          etag:
            o.headers?.['accept-encoding'] === 'identity'
              ? pub
                ? 'released'
                : 'saved'
              : 'W/"compressed"',
        },
      };
    },
    async put(path, raw, options) {
      assert.equal(path, 'portfolio.json');
      assert.equal(options.ifMatch, 'released');
      live = JSON.parse(raw);
      return { url: 'https://test.example/portfolio.json' };
    },
  };
  const request = (action, data) =>
    handle(
      new Request('https://test.example/api/studio', {
        method: 'POST',
        headers: {
          'x-profolio': 'studio',
          'sec-fetch-site': 'same-origin',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ revision: 'saved', action, data }),
      }),
      store,
      env,
    );
  assert.deepEqual((await (await request('live')).json()).data, live);
  const selection = { kind: 'post', key: 'post/article', lang: 'en', etag: 'released' };
  assert.equal((await request('publish', { ...selection, etag: 'old' })).status, 409);
  assert.equal((await request('publish', { ...selection, key: 'post/private' })).status, 400);
  assert.equal((await request('publish', selection)).status, 200);
  assert.deepEqual(live.posts, [post]);
  assert.equal(live.email, '');
  assert.equal(live.projects[0].title, defaults().projects[0].title);
  assert.equal(
    (await request('publish', { ...selection, kind: 'project', key: draft.projects[0].url }))
      .status,
    200,
  );
  assert.equal(live.projects[0].title, 'Changed project');
  assert.equal(live.projects[1].title, defaults().projects[1].title);
  assert.equal(live.name, defaults().name);
});
