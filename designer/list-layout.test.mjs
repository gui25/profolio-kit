import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readPage } from '../sync/public-reader.js';
import { indexPage } from '../sync/search-index.js';
import { defaults } from './state.js';

const origin = 'https://portfolio.example';
const story = (slug, tag = 'h2') =>
  '<a class="story" href="/en/blog/' +
  slug +
  '/" data-tags="[]"><time></time><' +
  tag +
  '>' +
  slug +
  '</' +
  tag +
  '><p>Summary</p></a>';
const shell = (lang, section) =>
  '<!doctype html><html lang="' +
  lang +
  '"><head><title>Default · Portfolio</title><link rel="canonical" href="' +
  origin +
  '/' +
  lang +
  '/' +
  section +
  '/"><meta name="description" content="Original"><script type="application/ld+json">{"@type":"CollectionPage"}</script></head><body><main><section class="listing"><div class="list-heading"><h1 id="list-title">Default</h1><nav>Links</nav></div><div class="list-filter"><output></output></div><div id="results" class="' +
  (section === 'experience' ? 'timeline' : 'story-list') +
  '">' +
  (section === 'blog' ? story('one') + story('two') : '') +
  '</div></section></main></body></html>';
const edition = () => ({ ...defaults(), name: 'Author', jobs: [], projects: [] });
const hrefs = (html) => Array.from(html.matchAll(/<a [^>]*href="([^"]+)"/g), (m) => m[1]);

test('Listing headings, descriptions and social metadata follow the requested locale without changing filters or shells', async () => {
  for (const section of ['experience', 'portfolio', 'blog']) {
    const local = {
      ...edition(),
      lang: 'pt-BR',
      listings: { [section]: { title: 'A & B', description: 'Text <script>alert(1)</script>' } },
    };
    const data = { ...edition(), translations: { 'pt-BR': local } };
    const get = async (lang) =>
      (
        await readPage(new URL('/' + lang + '/' + section + '/', origin), {
          origin,
          template: () => shell(lang, section),
          snapshot: () => data,
        })
      ).body;
    const out = await get('pt-BR');
    assert.match(out, /<title>A &amp; B — Author<\/title>/);
    assert.match(out, /<h1 id="list-title">A &amp; B<\/h1><nav>Links<\/nav>/);
    assert.match(
      out,
      /<p class="listing-intro" dir="auto">Text &lt;script&gt;alert\(1\)&lt;\/script&gt;<\/p><div class="list-filter">/,
    );
    assert.doesNotMatch(out.split('<body>')[1], /<script>alert/);
    assert.equal(
      JSON.parse(out.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]).description,
      local.listings[section].description,
    );
    assert.equal(
      indexPage(out, data, 'pt-BR', section, origin).match(/class="listing-intro"/g).length,
      1,
    );
    assert.doesNotMatch(await get('en'), /listing-intro|A &amp; B/);
  }
});
test('Blog ordering includes source articles and standalones sharing a slug and excludes drafts before truncating the homepage', () => {
  const data = {
    ...edition(),
    listings: { blog: { order: ['page/two', 'post/one', 'post/private', 'page/one'] } },
    posts: ['one', 'extra', 'private'].map((slug) => ({
      lang: 'en',
      slug,
      title: slug,
      body: '',
      date: '2026-01-01',
      draft: slug === 'private',
    })),
  };
  const listing = indexPage(shell('en', 'blog'), data, 'en', 'blog', origin);
  const expected = [
    '/en/blog/two/',
    '/en/blog/posts/one/',
    '/en/blog/one/',
    '/en/blog/posts/extra/',
  ];
  assert.deepEqual(hrefs(listing), expected);
  assert.doesNotMatch(listing, /private/);
  const schema = JSON.parse(
    listing.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1],
  );
  assert.deepEqual(
    schema.mainEntity.itemListElement.map((item) => item.url),
    expected.map((url) => origin + url),
  );
  const home =
    '<main><section id="blog"><div class="story-list">' +
    story('one', 'h3') +
    story('two', 'h3') +
    '</div></section></main>';
  assert.deepEqual(hrefs(indexPage(home, data, 'en', '', origin)), expected.slice(0, 3));
  assert.deepEqual(hrefs(indexPage(home, { ...data, posts: [] }, 'en', '', origin)), [
    expected[0],
    expected[2],
  ]);
});
test('The public project list never unhides a removed featured panel', () => {
  const html =
    '<a class="hero-project" hidden><div class="art"></div></a><section id="portfolio"><div class="story-list"></div></section>';
  const data = {
    ...edition(),
    introBlocks: [{ id: 'feature', hidden: true }],
    projects: [{ id: 'item', title: 'Active project' }],
  };
  const out = indexPage(html, data, 'en', '', origin);
  assert.match(out, /<a class="hero-project" [^>]*hidden/);
  assert.match(out, /Active project/);
});

test('Localized button and navigation labels keep URLs, icons, and accessible context in the public HTML', () => {
  const labels = {
    homeNav: 'Start',
    experienceNav: 'Career',
    portfolioNav: 'Work',
    blogNav: 'Updates',
    aboutNav: 'Profile',
    contactNav: 'Message',
    print: 'My CV',
    featured: 'Inspect',
    experienceMore: 'All roles',
    portfolioMore: 'All projects',
    blogMore: 'All <articles>',
    detailsOpen: 'Expand',
    detailsClose: 'Collapse',
    back: 'Back home',
  };
  const links = ['home', 'experience', 'portfolio', 'blog', 'about', 'contact']
    .map((id) => '<a href="/pt-BR/#' + id + '">Old</a>')
    .join('');
  const controls =
    '<nav class="wide-nav">' +
    links +
    '</nav><dialog id="navigation"><div class="modal"><nav>' +
    links +
    '</nav></div></dialog><button data-print aria-label="Old"><svg></svg>Old</button><a class="hero-project"><div class="art"></div><div><span>Title</span><span>Old<svg></svg></span></div></a><summary><span class="when-closed">Old</span><span class="when-open">Old</span><span class="sr-only">Company</span></summary>' +
    ['experience', 'portfolio', 'blog']
      .map(
        (section) =>
          '<div class="browse"><a href="/pt-BR/' +
          section +
          '/">Old<span class="sr-only">Context</span><span class="go">→</span></a></div>',
      )
      .join('');
  const data = { lang: 'en', translations: { 'pt-BR': { lang: 'pt-BR', uiText: labels } } };
  const html = indexPage(controls, data, 'pt-BR', '', origin);
  for (const key of Object.keys(labels).filter((k) => k !== 'back' && k !== 'blogMore'))
    assert.ok(html.includes(labels[key]), key);
  assert.equal((html.match(/href="\/pt-BR\/#home">Start/g) || []).length, 2);
  assert.match(html, /aria-label="My CV"><svg><\/svg>My CV/);
  assert.match(html, /All &lt;articles&gt;<span class="sr-only">Context<\/span><span class="go">→/);
  assert.match(html, /Collapse<\/span><span class="sr-only">Company/);
  assert.doesNotMatch(html, /Old/);
  assert.equal(indexPage(controls, data, 'en', '', origin), controls);
  const list =
    '<section class="listing"><a class="list-back" href="/pt-BR/#blog"><span class="go">←</span>Old</a><nav class="list-links"><a href="/pt-BR/blog/"><svg></svg>Old</a></nav></section>';
  const output = indexPage(list, data, 'pt-BR', 'blog', origin);
  assert.match(output, /←<\/span>Back home/);
  assert.match(output, /<svg><\/svg>Updates/);
});
