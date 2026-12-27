import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from 'parse5';
import { defaults } from './state.js';
import { publicSnapshot, staticHead } from '../sync/public-head.mjs';
import { editionMetadata } from '../sync/metadata.js';

function sample(lang = 'en') {
  return {
    ...defaults(),
    lang,
    jobs: [],
    about: '',
    contactTitle: '',
    contactText: '',
    name: 'Alex',
    seo: { title: 'Portfolio', description: 'Interfaces' },
  };
}
const site = 'https://portfolio.example';
const url = 'https://example.public.blob.vercel-storage.com/portfolio.json';
test('Production metadata uses only the anonymous public snapshot, filters drafts and falls back safely', async () => {
  const data = {
    ...sample(),
    posts: [
      {
        title: 'Hidden',
        slug: 'hidden',
        lang: 'en',
        date: '2026-10-02',
        body: 'Private text',
        draft: true,
      },
    ],
  };
  let reads = 0;
  const load = async (source, options) => {
    reads++;
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'error');
    assert.equal(source.href, url);
    return Response.json(data);
  };
  assert.equal(await publicSnapshot(url.replace('.public.', '.private.'), load), undefined);
  assert.equal(await publicSnapshot(url + '?token=example', load), undefined);
  assert.equal(
    await publicSnapshot(url, async () => new Response(null, { status: 404 })),
    undefined,
  );
  const result = await publicSnapshot(url, load);
  assert.deepEqual(result.posts, []);
  assert.equal(reads, 1);
});
test('Static localized SEO is readable without JavaScript and text cannot inject markup', () => {
  const title = 'مثال </title><script>bad()</script> & "';
  const description = 'لغة </script><link rel="external">';
  const data = {
    ...sample(),
    translations: { ar: { ...sample('ar'), seo: { title, description } } },
  };
  const html =
    '<!doctype html><html lang="ar"><head><title>Sample</title><link rel="canonical" href="' +
    site +
    '/ar/"><meta property="og:title" content="Sample"><meta name="description" content="Sample"><link rel="alternate" hreflang="en" href="' +
    site +
    '/en/"></head><body>Text</body></html>';
  const output = staticHead(html, '/ar/', data);
  const head = parse(output).childNodes[1].childNodes[0].childNodes;
  assert.equal(head.filter((n) => n.tagName === 'script').length, 1);
  assert.equal(head.filter((n) => n.tagName === 'link').length, 2);
  assert.equal(head.find((n) => n.tagName === 'title').childNodes[0].value, title);
  const content = head
    .filter((n) => n.tagName === 'meta')
    .map((n) => n.attrs.find((a) => a.name === 'content').value);
  assert.deepEqual(content, [title, description]);
  const schema = JSON.parse(head.find((n) => n.tagName === 'script').childNodes[0].value);
  assert.equal(schema.inLanguage, 'ar');
  assert.equal(schema.name, title);
  assert.equal(schema.description, description);
  assert.ok(output.endsWith('</head><body>Text</body></html>'));
  assert.equal(staticHead(html, '/ar/', sample()), html);
  assert.equal(staticHead(html, '/ar/'), html);
});
test('Live details get an independent canonical without tracking or unrelated locale aliases', () => {
  const data = {
    ...sample(),
    posts: [
      {
        title: 'Release',
        slug: 'test',
        lang: 'en',
        draft: false,
        date: '2026-12-10',
        description: 'How it works',
      },
    ],
  };
  const path = '/en/blog/';
  const info = editionMetadata(data, path, site + path, 'Blog', '?utm_campaign=foo&post=test');
  assert.equal(info.canonical, site + path + '?post=test');
  assert.equal(info.meta['twitter:title'], 'Release — Alex');
  assert.equal(info.structured['@type'], 'BlogPosting');
  assert.equal(info.meta['og:description'], 'How it works');
  assert.equal(editionMetadata(data, path, site + '/ar/blog/', 'Blog'), undefined);
  assert.equal(editionMetadata(data, path, site + path, 'Blog', '?post=unknown'), undefined);
  assert.equal(
    editionMetadata(data, path, site + path, 'Blog').structured['@type'],
    'CollectionPage',
  );
});
