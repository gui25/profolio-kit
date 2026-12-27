import { test } from 'node:test';
import assert from 'node:assert/strict';
import { indexPage, sitemap } from '../sync/search-index.js';

const origin = 'https://portfolio.example';
const page = (lang, slug, day = 1) => ({
  lang,
  slug,
  title: slug,
  body: 'Text',
  draft: false,
  date: '2026-01-0' + day,
});
const data = {
  lang: 'en',
  translations: { 'pt-BR': { lang: 'pt-BR' }, ar: { lang: 'ar' } },
  posts: [
    { ...page('en', 'grid'), page: 'grid', title: 'Revised & clearer' },
    { ...page('en', 'grid', 3), title: '<script>bad()</script>', description: 'New & improved' },
    page('en', 'today', 4),
    page('en', 'older', 2),
    page('pt-BR', 'today'),
    { ...page('ar', 'today'), draft: true },
    { ...page('en', 'secret'), draft: true },
  ],
};
const shell =
  '<!doctype html><html><head><meta name="robots" content="noindex,follow"><script type="application/ld+json">{"@type":"CollectionPage"}</script></head><body><div class="list-filter"><output>1 / 1</output></div><div id="results"><a class="story" data-tags="[]" href="/en/blog/grid/"><img src="/grid.svg"><time></time><h2>Original</h2><p>Original</p></a></div></body></html>';
test('Static blog listing links standalone posts independently from source revisions and escapes authored text', () => {
  const result = indexPage(shell, data, 'en', 'blog', origin);
  assert.doesNotMatch(result, /noindex|secret|<script>bad|pt-BR|Original/);
  assert.match(result, /Revised &amp; clearer/);
  assert.match(result, /New &amp; improved/);
  assert.match(result, /&lt;script&gt;bad/);
  assert.match(result, /<img src="\/grid.svg">/);
  assert.match(result, /<output>4 \/ 4<\/output>/);
  assert.match(result, /"numberOfItems":4/);
  const urls = (html) => [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
  const expected = [
    '/en/blog/posts/today/',
    '/en/blog/posts/grid/',
    '/en/blog/posts/older/',
    '/en/blog/grid/',
  ];
  assert.deepEqual(urls(result), expected);
  assert.deepEqual(urls(indexPage(result, data, 'en', 'blog', origin)), expected);
  assert.equal(indexPage(shell, data, 'ar', 'blog', origin), shell);
  assert.match(indexPage(shell, { posts: [data.posts[0]] }, 'en', 'blog', origin), /noindex/);
});
test('Home offers the top three articles while preserving other sections', () => {
  const html =
    '<main><section id="portfolio"><div class="story-list">Other</div></section><section id="blog" data-nosnippet><div class="story-list"></div><a href="/en/blog/">More</a></section></main>';
  const out = indexPage(html, data, 'en', '', origin);
  assert.match(out, /Other/);
  assert.match(out, /More/);
  assert.equal(out.match(/<h3 /g).length, 3);
  assert.doesNotMatch(out, /data-nosnippet|secret/);
});
test('Only published standalone articles and their listings expand the sitemap with reciprocal language alternates', () => {
  const xml = '<urlset><url><loc>' + origin + '/en/blog/</loc></url></urlset>';
  const out = sitemap(xml, data, origin);
  assert.equal(out.match(/<loc>/g).length, 6);
  assert.equal(out.match(/<loc>https:\/\/portfolio.example\/en\/blog\/<\/loc>/g).length, 1);
  assert.equal(
    out.match(/hreflang="pt-BR" href="https:\/\/portfolio.example\/pt-BR\/blog\/posts\/today\/"/g)
      .length,
    2,
  );
  assert.doesNotMatch(out, /secret|\/ar\/|\/blog\/grid\//);
  assert.equal(sitemap(out, data, origin), out);
  assert.equal(sitemap(xml, { posts: [] }, origin), xml);
});
