import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { resolveReader } from '../sync/reader.js';
import { defaults, languages, labels } from './state.js';

test('The static reader preserves links across all supported locales and filters drafts', () => {
  const codes = Object.keys(languages);
  const translations = Object.fromEntries(
    codes
      .filter((lang) => lang !== 'en')
      .map((lang) => [lang, { ...defaults(), lang, labels: labels(lang) }]),
  );
  const posts = codes.map((lang) => ({
    lang,
    slug: 'notes',
    date: '2026-01-02',
    title: 'Notes',
    body: 'Hello',
    draft: false,
  }));
  const site = {
    ...defaults(),
    translations,
    posts: [
      ...posts,
      { ...posts[0], slug: 'secret', draft: true },
      { ...posts[0], slug: 'update', date: '2026-01-31' },
    ],
  };
  const start = resolveReader(site, '?lang=en&post=notes');
  assert.deepEqual(
    start.posts.map((p) => p.slug),
    ['update', 'notes'],
  );
  for (const code of codes) {
    const target = resolveReader(site, start.languageLink(code));
    assert.equal(target.profile.lang, code);
    assert.equal(target.post.lang, code);
    assert.equal(target.post.slug, 'notes');
  }
  const stale = resolveReader(site, '?lang=en&post=secret');
  assert.equal(stale.blog, true);
  assert.equal(stale.post, undefined);
  assert.equal(resolveReader(site, '?lang=constructor').profile.lang, 'en');
  assert.equal(
    resolveReader(site, resolveReader(site, '?lang=en&post=update').languageLink('ar')).blog,
    true,
  );
  assert.equal(resolveReader(defaults(), '?lang=de&blog').blog, false);
});

test('Preview includes the reader and production rejects a reused Studio staging directory', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'profolio-reader-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  execFileSync(process.execPath, ['sync/package-site.mjs', cwd]);
  execFileSync(process.execPath, ['build.js'], {
    cwd,
    env: { VERCEL_ENV: 'preview', BLOB_STORE_ID: 'draft', PUBLISHED_STORE_ID: 'public' },
  });
  assert.ok(existsSync(join(cwd, 'public/designer/reader.js')));
  assert.throws(
    () =>
      execFileSync(process.execPath, ['build.js'], {
        cwd,
        stdio: 'pipe',
        env: { VERCEL_ENV: 'production', PUBLIC_STORE_NAME: 'store_example' },
      }),
    /fresh directory/,
  );
});
