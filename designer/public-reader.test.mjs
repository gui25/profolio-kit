import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaults, publicContent } from './state.js';
import { readPage, routeFor } from '../sync/public-reader.js';

const origin = 'https://portfolio.example';
const post = {
  lang: 'en',
  title: 'New name',
  slug: 'hello',
  body: '## Heading\n\nNew content',
  mdx: true,
  date: '2026-12-27',
  draft: false,
};
const page = {
  ...defaults(),
  name: 'Author',
  jobs: [],
  about: '',
  contactTitle: '',
  contactText: '',
  seo: { title: 'Personal title', description: 'New description' },
};
const listing =
  '<!doctype html><html lang="en"><head><title>Blog · Sample</title><meta name="robots" content="noindex,follow"><link rel="canonical" href="' +
  origin +
  '/en/blog/"></head><body><main><section class="listing"><h1 id="list-title">Blog</h1><div id="results"></div></section></main></body></html>';
const options = {
  origin,
  template: (path) =>
    path === '/sitemap.xml' ? '<urlset></urlset>' : path === '/en/blog/' ? listing : null,
};
const get = (path, data) => readPage(new URL(path, origin), { ...options, snapshot: () => data });
test('The same reader serves a new edition, edits and removal without another build', async () => {
  const release = publicContent({
    ...page,
    posts: [post, { ...post, draft: true, slug: 'private', title: 'Secret draft' }],
  });
  const path = '/en/blog/posts/hello/';
  const result = await get(path, release);
  assert.equal(result.status, 200);
  assert.match(result.body, /<h1[^>]*>New name<\/h1>/);
  assert.match(result.body, /<p>New content<\/p>/);
  assert.ok(result.body.includes(origin + path));
  assert.doesNotMatch(result.body, /Secret draft|noindex/);
  assert.ok((await get('/en/blog/', release)).body.includes(path));
  assert.ok((await get('/sitemap.xml', release)).body.includes(origin + path));
  assert.equal((await get('/en/blog/posts/private/', release)).status, 404);
  const next = publicContent({ ...page, posts: [{ ...post, title: 'Revised' }] });
  assert.match((await get(path, next)).body, /<h1[^>]*>Revised<\/h1>/);
  const removed = publicContent({ ...page, posts: [{ ...post, draft: true }] });
  assert.equal((await get(path, removed)).status, 404);
  assert.ok(!(await get('/sitemap.xml', removed)).body.includes(path));
  assert.equal((await get(path, undefined)).status, 503);
  assert.equal((await get(path, null)).status, 404);
});
test('Reader redirects legacy links and keeps original templates available to Studio', async () => {
  const redirect = await get('/en/blog/?post=hello');
  assert.equal(redirect.status, 308);
  assert.equal(redirect.location, '/en/blog/posts/hello/');
  assert.equal((await get('/en/blog/?studio-template=1', page)).body, listing);
  for (const path of [
    '/api/studio',
    '/designer/',
    '/en/blog/posts/test/extra/',
    '/de/experience/no/extra/',
    '/xx/',
    '/en/blog/posts/%2e/',
  ])
    assert.equal(routeFor(path), undefined);
});
test('Public head and profile text change together and hydration data cannot break out of the script', async () => {
  const source =
    '<!doctype html><html lang="en"><head><title>Old</title><link rel="canonical" href="' +
    origin +
    '/en/"><meta name="description" content="Old"></head><body><h1 id="name">Old</h1><p class="intro">Old</p></body></html>';
  const result = await readPage(new URL('/en/', origin), {
    origin,
    template: () => source,
    snapshot: () => publicContent({ ...page, bio: 'Intro </script><script>bad()</script>' }),
  });
  assert.match(result.body, /<title>Personal title<\/title>/);
  assert.match(result.body, /<h1 id="name">Author<\/h1>/);
  assert.match(result.body, /content="New description"/);
  assert.ok(!result.body.includes('<script>bad()'));
});

test('Hero punctuation is selectable text independent of the profile name', async () => {
  const { splitHeading } = await import('../sync/native.js');
  const source =
    '<html lang="en"><head><title>Old</title><link rel="canonical" href="' +
    origin +
    '/en/"></head><body><h1 id="name">Old<span class="cursor" aria-hidden="true"></span></h1></body></html>';
  for (const [fields, mark] of [
    [{}, '.'],
    [splitHeading('Author'), ''],
    [splitHeading('Author!'), '!'],
    [splitHeading('Author。'), '。'],
  ]) {
    const snapshot = publicContent({ ...page, ...fields });
    assert.equal(snapshot.name, 'Author');
    const result = await readPage(new URL('/en/', origin), {
      origin,
      template: () => source,
      snapshot: () => snapshot,
    });
    const heading = result.body.match(/<h1 id="name">(.*?)<\/h1>/)[1];
    assert.equal(
      heading,
      'Author' + (mark ? '<span style="color:var(--accent)">' + mark + '</span>' : ''),
    );
  }
  assert.throws(() => publicContent({ ...page, nameSuffix: '<script>' }));
});

test('Published colors and initial mode are present before scripts run across locales', async () => {
  const { defaultAppearance } = await import('../sync/native.js');
  const appearance = defaultAppearance();
  appearance.initial = 'light';
  appearance.light.bg = '#fafafa';
  const source =
    '<html data-theme="dark" lang="en"><head><title>Old</title><link rel="canonical" href="' +
    origin +
    '/en/"><meta name="theme-color" content="#000000"></head><body></body></html>';
  for (const path of ['/en/', '/en/blog/', '/pt-BR/', '/en/portfolio/', '/en/experience/']) {
    const result = await readPage(new URL(path, origin), {
      origin,
      template: () => source,
      snapshot: () => publicContent({ ...page, appearance }),
    });
    assert.match(result.body, /<html[^>]*data-theme="light"/);
    assert.match(result.body, /<meta name="theme-color" content="#fafafa">/);
    assert.match(result.body, /<style id="portfolio-appearance">[^<]*#fafafa/);
  }
});
