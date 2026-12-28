import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaults, normalize, publicContent, publishItem } from './state.js';

function archived(kind, item) {
  return {
    key: crypto.randomUUID(),
    kind,
    index: 0,
    lang: item.lang || 'en',
    at: Date.now(),
    item,
  };
}
const item = {
  lang: 'en',
  title: 'Deleted article',
  body: '# Archived',
  mdx: true,
  slug: 'removed',
  date: '2026-12-21',
  draft: false,
};
const trash = [
  archived('blog', item),
  archived('pages', { ...item, lang: 'pt-BR', standalone: true }),
  archived('experience', {
    company: 'Deleted company',
    title: 'Developer',
    description: 'Archived experience',
  }),
  archived('portfolio', {
    ...defaults().projects[0],
    title: 'Deleted project',
    cardBlock: { mdx: true, body: 'Archived snapshot' },
  }),
];
test('Trash round trips in the private draft, never a public release or partial update', () => {
  const draft = {
    ...defaults(),
    posts: [{ ...item, title: 'Active article', body: 'Current content' }],
    trash,
  };
  const synced = normalize(JSON.parse(JSON.stringify(draft)));
  assert.deepEqual(synced.trash, trash);
  assert.deepEqual(synced, normalize(synced));
  const clean = publicContent({ ...draft, trash: undefined });
  assert.deepEqual(publicContent(synced), clean);
  const selected = publishItem(defaults(), synced, {
    kind: 'post',
    key: 'post/removed',
    lang: 'en',
  });
  assert.equal(selected.trash, undefined);
  assert.equal(selected.posts[0].body, 'Current content');
  assert.doesNotMatch(JSON.stringify(selected), /Archived|Deleted/);
  assert.deepEqual(synced.trash, trash);
});
test('Trash validates addresses, collection boundaries, duplicate IDs, nested private data and malformed records', () => {
  for (const invalid of [
    null,
    {},
    [trash[0], trash[0]],
    [{ ...trash[0], index: 100 }],
    [{ ...trash[0], at: -1 }],
    [{ ...trash[0], key: 'bad-key' }],
    [{ ...trash[0], kind: 'pages' }],
    [{ ...trash[0], lang: 'fr' }],
    [{ ...trash[1], kind: 'blog' }],
    [archived('blog', { ...item, slug: '../bad' })],
    [archived('portfolio', { ...trash[3].item, url: 'javascript:alert(0)' })],
    [archived('experience', { ...trash[2].item, extra: 'bad' })],
    [
      archived('portfolio', {
        ...trash[3].item,
        cardBlock: { ...trash[3].item.cardBlock, libraryId: crypto.randomUUID() },
      }),
    ],
  ])
    assert.throws(() => normalize({ ...defaults(), trash: invalid }));
  assert.throws(() =>
    normalize({ ...defaults(), translations: { fr: { ...defaults(), lang: 'fr', trash } } }),
  );
  assert.deepEqual(normalize({ ...defaults(), trash: [] }), normalize(defaults()));
});
