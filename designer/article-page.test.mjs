import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from 'parse5';
import { articleRoutes, articlePage } from '../sync/article-page.js';

const origin = 'https://portfolio.example';
const languages = ['ar', 'en', 'pt-BR', 'fr', 'it'];
const picker = languages
  .map((lang) => '<a hreflang="' + lang + '" href="/' + lang + '/blog/">' + lang + '</a>')
  .join('');
const shell = `<!doctype html>
<html lang="ar" dir="rtl"><head>
<meta charset="utf-8"><title>Blog</title>
<link rel="canonical" href="${origin}/ar/blog/">
<link rel="alternate" hreflang="fr" href="${origin}/fr/blog/">
<meta name="robots" content="noindex,follow">
<meta property="og:type" content="website">
<meta property="og:image" content="${origin}/share.png">
<meta name="twitter:title" content="Listing">
<script type="application/ld+json">{"@type":"CollectionPage"}</script>
<link rel="stylesheet" href="/listing.css">
<script src="/listing.js" defer></script>
<script type="module" src="/live.js" data-live="public"></script>
<link rel="stylesheet" href="/reader.css"></head>
<body><header><a href="/ar/#home">الرئيسية</a></header>
<main><section class="listing wrap"><h1 id="list-title">المدونة</h1><div id="results">Old items</div></section></main>
<noscript>${picker}</noscript><dialog id="languages">${picker}</dialog></body></html>`;
const post = {
  lang: 'ar',
  slug: 'motion',
  title: 'تجربة',
  date: '2026-01-02',
  draft: false,
  description: 'وصف',
};
const data = {
  lang: 'en',
  name: 'Alex',
  translations: { ar: { name: 'علي' }, 'pt-BR': { name: 'Alex' } },
  posts: [
    post,
    { ...post, lang: 'en' },
    { ...post, lang: 'pt-BR' },
    { ...post, lang: 'fr', draft: true },
    { ...post, lang: 'it', page: 'motion' },
    { ...post, lang: 'fr', slug: 'different' },
  ],
};
const schema = (html) =>
  JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);

test('A standalone article arrives as localized HTML with its own canonical and structured data', () => {
  const html = articlePage(shell, data, post, origin, '<h2>مقدمة</h2><p>المحتوى</p>');
  assert.match(html, /<article class="reading wrap"/);
  assert.match(html, /<h1 id="entry-title" dir="auto">تجربة<\/h1>/);
  assert.match(html, /<p class="deck" dir="auto">وصف<\/p>/);
  assert.match(
    html,
    /<div class="prose measure" lang="ar" dir="rtl"[^>]*><h2>مقدمة<\/h2><p>المحتوى<\/p>/,
  );
  assert.match(
    html,
    /<link rel="canonical" href="https:\/\/portfolio.example\/ar\/blog\/posts\/motion\/">/,
  );
  assert.match(html, /<meta property="og:locale" content="ar_EG">/);
  assert.match(html, /<meta name="twitter:title" content="تجربة — علي">/);
  assert.match(html, /<meta property="og:type" content="article">/);
  assert.doesNotMatch(html, /noindex|listing\.js|listing\.css|CollectionPage|Old items/);
  assert.equal(html.match(/reader\.css/g).length, 1);
  assert.ok(html.includes('/reader.js') && html.indexOf('/reader.js') < html.indexOf('/live.js'));
  const ld = schema(html);
  assert.equal(ld['@type'], 'BlogPosting');
  assert.equal(ld.author.name, 'علي');
  assert.equal(ld.datePublished, post.date);
  assert.deepEqual(
    ld.mainEntityOfPage.breadcrumb.itemListElement.map((item) => item.name),
    ['الرئيسية', 'المدونة', 'تجربة'],
  );
});
test('Translated posts share only real standalone destinations in alternate tags and both language menus', () => {
  const html = articlePage(shell, data, post, origin, '<p>Hello</p>');
  assert.deepEqual([...articleRoutes(data, post).keys()], ['ar', 'en', 'pt-BR', 'x-default']);
  assert.equal(html.match(/<link rel="alternate"/g).length, 4);
  assert.equal(html.match(/href="\/pt-BR\/blog\/posts\/motion\/"/g).length, 2);
  assert.equal(html.match(/href="\/fr\/blog\/"/g).length, 2);
  assert.doesNotMatch(html, /\/(it|fr)\/blog\/posts\//);
  assert.equal(
    articleRoutes({ ...data, posts: data.posts.filter((item) => item.lang !== 'en') }, post).get(
      'x-default',
    ),
    '/pt-BR/blog/posts/motion/',
  );
});
test('User text cannot create scripts or rewrite the head, and an empty description falls back to body text', () => {
  const changed = { ...post, title: '</title><script>alert(1)</script></script>', description: '' };
  const html = articlePage(
    shell,
    { ...data, posts: [changed] },
    changed,
    origin,
    '<p>First</p><p>Second</p>',
  );
  assert.equal(schema(html).description, 'First Second');
  assert.equal(schema(html).headline, changed.title);
  const head = parse(html)
    .childNodes.find((n) => n.tagName === 'html')
    .childNodes.find((n) => n.tagName === 'head');
  assert.equal(head.childNodes.filter((n) => n.tagName === 'script').length, 3);
  assert.equal(head.childNodes.filter((n) => n.tagName === 'title').length, 1);
});
test('The detail renderer refuses drafts, overrides and missing locale shells', () => {
  for (const item of [
    { ...post, page: 'motion' },
    { ...post, draft: true },
    { ...post, lang: 'en' },
  ])
    assert.throws(() => articlePage(shell, data, item, origin, ''));
});
