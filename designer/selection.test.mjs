import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaults, publishItem, publicContent } from './state.js';
import { publishItem as fromTemplate } from '../one-click/designer/state.js';
import { releaseRows, releaseChecks } from '../sync/editorial.js';
import { parse } from '../sync/rich.js';

const article = {
  lang: 'en',
  title: 'Article',
  slug: 'article',
  draft: false,
  body: 'Content',
  date: '2026-12-22',
};
const prev = defaults();
prev.translations = { 'pt-BR': { ...defaults(), lang: 'pt-BR' } };
prev.posts = [article];
const next = structuredClone(prev);
next.email = 'unreleased@example.org';
next.posts.push({ ...article, slug: 'secret', draft: true, body: 'Unpublished' });
next.posts[0].title = 'New title';
next.projects[0].title = 'Hidden project edit';
next.translations['pt-BR'].projects[1].title = 'Novo projeto';
const batch = {
  kind: 'batch',
  items: [
    { kind: 'post', lang: 'en', key: 'post/article' },
    { kind: 'project', lang: 'pt-BR', key: next.translations['pt-BR'].projects[1].url },
  ],
};
test('One selection publishes several languages without changing other pages or private content', () => {
  const output = publishItem(prev, next, batch);
  assert.deepEqual(fromTemplate(prev, next, batch), output);
  assert.equal(output.projects[0].title, prev.projects[0].title);
  assert.equal(output.translations['pt-BR'].projects[1].title, 'Novo projeto');
  assert.equal(output.email, prev.email);
  assert.deepEqual(output.posts, [next.posts[0]]);
  assert.equal(prev.posts[0].title, 'Article');
  assert.equal(next.posts.length, 2);
});
test('Incomplete or duplicate selections fail as a unit and leave existing content unchanged', () => {
  const before = structuredClone(prev);
  for (const items of [
    [],
    [batch.items[0], batch.items[0]],
    [...batch.items, { kind: 'post', lang: 'en', key: 'post/secret' }],
    [batch],
  ])
    assert.throws(() => publishItem(prev, next, { kind: 'batch', items }));
  assert.deepEqual(prev, before);
});
test('Review omits draft articles, marks deletions and excludes them from selectable updates', () => {
  const page = publicContent(next);
  page.projects.pop();
  const rows = releaseRows(publicContent(prev), page);
  assert.equal(rows.filter((r) => r.selectable).length, 3);
  assert.equal(rows.filter((r) => r.change === 'removed' && !r.selectable).length, 1);
  assert.ok(!JSON.stringify(rows).includes('secret'));
});
test('Checklist highlights empty image labels and placeholder links without parsing code samples', () => {
  const page = publicContent(next);
  Object.assign(page.posts[0], {
    body: '![](/image.png) [link](#)\n\n`![](/sample.png)`',
    mdx: true,
  });
  const notices = releaseChecks(page, (en) => en, parse);
  assert.equal(notices.filter((entry) => entry.includes('alt text')).length, 1);
  assert.ok(notices.some((entry) => entry.includes('destination')));
  assert.ok(notices.some((entry) => entry.includes('Translation')));
});
