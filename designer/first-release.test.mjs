import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { defaults, publishItem, publicContent } from './state.js';
import { releaseRows } from '../sync/editorial.js';
import { handle as template } from '../one-click/server.js';

const record = {
  lang: 'pt-BR',
  title: 'Published page',
  body: 'Page body',
  date: '2026-12-24',
  draft: false,
  slug: 'selected',
  standalone: true,
};
const profile = {
  ...defaults(),
  name: 'private owner',
  role: 'private role',
  email: 'private@example.org',
  jobs: [],
  about: 'private about',
  contactTitle: 'private heading',
  contactText: 'private contact',
};
profile.projects[1].title = 'private project';
const draft = {
  ...profile,
  jobs: [{ id: 'job-1', title: 'Work', description: 'My role', company: 'Studio' }],
  translations: { 'pt-BR': { ...profile, lang: 'pt-BR' }, es: { ...profile, lang: 'es' } },
  posts: [
    record,
    { ...record, slug: 'private', draft: true },
    { ...record, slug: 'private-article', standalone: undefined },
  ],
};
const page = { kind: 'standalone', key: 'pages/selected', lang: 'pt-BR' };
const job = { kind: 'experience', key: 'job-1', lang: 'en' };
const selection = { kind: 'batch', items: [page, job], etag: null };
test('First selective release creates only selected editions and never seeds a profile from the draft', () => {
  const rows = releaseRows(null, publicContent(draft));
  for (const item of selection.items)
    assert.ok(rows.some((row) => row.selectable && row.key === item.key && row.lang === item.lang));
  const published = publishItem(null, draft, selection);
  assert.equal(published.lang, 'en');
  assert.deepEqual(Object.keys(published.translations), ['pt-BR']);
  assert.deepEqual(published.posts, [record]);
  assert.equal(published.jobs[0].title, 'Work');
  assert.deepEqual(published.projects, []);
  assert.doesNotMatch(JSON.stringify(published), /private/);
  const single = publishItem(null, draft, page);
  assert.equal(single.lang, 'pt-BR');
  assert.equal(single.translations, undefined);
  const later = publishItem(single, draft, job);
  assert.equal(later.lang, 'pt-BR');
  assert.deepEqual(later.posts, [record]);
  assert.equal(later.translations.en.jobs[0].title, 'Work');
  assert.doesNotMatch(JSON.stringify(later), /private/);
  assert.throws(() => publishItem(null, draft, { ...page, key: 'pages/private' }));
  assert.throws(() => publishItem(null, draft, { ...job, lang: 'zz' }));
});
test('Both Studio endpoints require an explicit empty live revision and create-only writes for a first selection', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'studio-empty-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  execFileSync(process.execPath, ['sync/package-site.mjs', dir]);
  const { handle } = await import(pathToFileURL(join(dir, 'server.js')));
  for (const api of [handle, template]) {
    const env = {
      VERCEL_ENV: api === template ? 'production' : 'preview',
      VERCEL_URL: 'example.test',
      BLOB_STORE_ID: 'private',
      PUBLISHED_STORE_ID: 'public',
      LIVE_STORE_ID: 'public',
      DRAFT_STORE_ID: 'private',
      STUDIO_PASSWORD: 'isolated-studio-fixture',
    };
    let writes = 0,
      conflict = false,
      live;
    const storage = {
      async get(path) {
        if (path === 'portfolio.json' && !live) return null;
        const isDraft = path !== 'portfolio.json';
        return {
          stream: JSON.stringify(isDraft ? draft : live),
          blob: { etag: isDraft ? 'saved' : 'existing' },
        };
      },
      async put(path, raw, options) {
        writes++;
        assert.equal(path, 'portfolio.json');
        assert.equal(options.allowOverwrite, false);
        assert.ok(!Object.hasOwn(options, 'ifMatch'));
        if (conflict) throw new Error('Blob already exists');
        live = JSON.parse(raw);
        return { url: 'https://example.test/portfolio.json' };
      },
    };
    const send = (data, revision = 'saved') =>
      api(
        new Request('https://example.test/api/studio', {
          method: 'POST',
          headers: {
            'x-profolio': 'studio',
            'sec-fetch-site': 'same-origin',
            'content-type': 'application/json',
            'x-studio-key': env.STUDIO_PASSWORD,
          },
          body: JSON.stringify({ revision, action: 'publish', data }),
        }),
        storage,
        env,
      );
    assert.equal((await send(selection, 'older')).status, 409);
    assert.equal((await send({ ...selection, etag: undefined })).status, 409);
    assert.equal((await send({ ...selection, etag: 'deleted' })).status, 409);
    assert.equal(
      (await send({ ...selection, items: [page, { ...page, key: 'pages/private' }] })).status,
      400,
    );
    assert.equal(writes, 0);
    conflict = true;
    assert.equal((await send(selection)).status, 409);
    conflict = false;
    assert.equal((await send(selection)).status, 200);
    assert.deepEqual(live, publishItem(null, draft, selection));
    assert.equal((await send(selection)).status, 409);
    assert.equal(writes, 2);
  }
});
test('Theme-only release preserves live content and omits private languages and edits', async () => {
  const { defaultAppearance } = await import('../sync/native.js');
  const live = publicContent({
    ...defaults(),
    translations: { 'pt-BR': { ...defaults(), lang: 'pt-BR' } },
  });
  const selection = { kind: 'theme', etag: 'v1' };
  const updated = { ...draft, appearance: defaultAppearance() };
  updated.appearance.initial = 'light';
  updated.translations = {
    ...draft.translations,
    'pt-BR': {
      ...draft.translations['pt-BR'],
      appearance: { ...defaultAppearance('#224477'), initial: 'light' },
    },
  };
  const result = publishItem(live, updated, selection);
  assert.equal(result.appearance.initial, 'light');
  assert.equal(result.translations['pt-BR'].appearance.dark.accent, '#224477');
  delete result.appearance;
  delete result.translations['pt-BR'].appearance;
  assert.deepEqual(result, live);
  assert.throws(() => publishItem(null, updated, selection));
  assert.throws(() => publishItem(live, draft, selection));
});
