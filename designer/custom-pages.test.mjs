import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaults, publicContent, publishItem, sectionOrder } from './state.js';
import * as template from '../one-click/designer/state.js';
import { readPage, routeFor } from '../sync/public-reader.js';
import { articleLink } from '../sync/native.js';
import { releaseRows } from '../sync/editorial.js';

const origin = 'https://test.example';
const article = {
  lang: 'en',
  slug: 'team',
  title: 'Our team',
  body: '## People\n\nNew team',
  mdx: true,
  date: '2026-12-01',
  draft: false,
  standalone: true,
  description: 'All members',
};
const draft = {
  ...defaults(),
  projects: [],
  translations: { 'pt-BR': { ...defaults(), lang: 'pt-BR', projects: [] } },
  posts: [
    article,
    { ...article, lang: 'pt-BR', title: 'Nossa equipe' },
    { ...article, slug: 'private', title: 'Secret', draft: true },
  ],
};
const data = publicContent(draft);
const get = (path, release = data) =>
  readPage(new URL(path, origin), {
    origin,
    template: (path) =>
      path === '/sitemap.xml'
        ? '<urlset></urlset>'
        : path.endsWith('/blog/')
          ? '<html lang="' +
            path.split('/')[1] +
            '"><head><title>Blog</title><link rel="canonical" href="https://test.example/en/blog/"></head><body><main><section class="listing"><h1 id="list-title">Blog</h1><div id="results"></div></section></main></body></html>'
          : null,
    snapshot: () => release,
  });
test('Custom pages have a localized URL and WebPage metadata with no article byline', async () => {
  assert.deepEqual(data, template.publicContent(draft));
  assert.equal(articleLink(article), '/en/pages/team/');
  const { status, body } = await get(articleLink(article));
  assert.equal(status, 200);
  assert.match(body, /<h1[^>]*>Our team<\/h1>/);
  assert.match(body, /<p>New team<\/p>/);
  assert.ok(body.includes('rel="canonical" href="' + origin + '/en/pages/team/"'));
  assert.ok(body.includes('hreflang="pt-BR" href="' + origin + '/pt-BR/pages/team/"'));
  assert.match(body, /"@type":"WebPage"/);
  assert.match(body, /property="og:type" content="website"/);
  assert.doesNotMatch(body, /BlogPosting|<time|Secret|article:published_time/);
  const sitemap = (await get('/sitemap.xml')).body;
  assert.ok(sitemap.includes('/en/pages/team/') && sitemap.includes('/pt-BR/pages/team/'));
  assert.doesNotMatch(sitemap, /blog|private/);
  assert.doesNotMatch((await get('/en/blog/')).body, /Our team|pages\/team/);
  assert.equal((await get('/en/blog/posts/team/')).status, 404);
  assert.equal((await get('/en/pages/private/')).status, 404);
  for (const path of [
    '/en/pages/',
    '/en/pages/posts/team/',
    '/xx/pages/team/',
    '/en/pages/team/cover.webp',
  ])
    assert.equal(routeFor(path), undefined);
});
test('Custom pages publish independently of blog visibility and retain their own scope', () => {
  const site = defaults();
  site.sections = sectionOrder(site).map((item) =>
    item.id === 'blog' ? { ...item, hidden: true } : item,
  );
  const before = publicContent(site);
  const after = publicContent({
    ...site,
    posts: [article, { ...article, standalone: undefined, slug: 'blog' }],
  });
  assert.deepEqual(after.posts, [article]);
  const [selection] = releaseRows(before, after);
  assert.ok(selection.selectable);
  assert.equal(selection.kind, 'standalone');
  assert.deepEqual(publishItem(before, after, selection).posts, [article]);
  assert.throws(() => publishItem(before, after, { kind: 'post', key: 'post/team', lang: 'en' }));
  assert.throws(() => publicContent({ ...site, posts: [{ ...article, page: 'team' }] }));
});
