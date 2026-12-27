import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readLocales } from '../src/locales.ts';
import { defaults, resolveLocale } from '../src/site/content.ts';
import { collectionMetadata, metadata, origin, sitemap } from '../src/meta.ts';
import { documentSchema, selectEntries } from '../src/publishing/content.ts';
import { entryMetadata } from '../src/publishing/metadata.ts';

const site = defaults(readLocales());
const [en, pt, ar] = ['en', 'pt-BR', 'ar'].map((id) => resolveLocale(site, id));
const locales = [en, pt, ar];
const blog = documentSchema.parse({
  kind: 'blog',
  locale: 'pt-BR',
  slug: 'layout',
  date: '2026-04-01',
  title: 'Estrutura',
  description: 'Estrutura adaptativa',
  tags: [],
  cover: '',
  body: '',
  status: 'published',
});
const docs = [
  blog,
  { ...blog, locale: 'en', status: 'draft' as const },
  { ...blog, locale: 'ar', title: 'تخطيط' },
  { ...blog, locale: 'en', kind: 'portfolio' as const },
  { ...blog, status: 'sample' as const, slug: 'sample' },
];
const xml = sitemap(locales, docs);
function cluster(path: string) {
  const url = xml
    .split('<url>')
    .find((part) => part.startsWith('\n<loc>' + origin + path + '</loc>'));
  assert.ok(url, path);
  return url.split('</url>')[0];
}
function links(source: string) {
  return new Map(
    [...source.matchAll(/hreflang="([^"]+)" href="([^"]+)"/g)].map(([, lang, url]) => [lang, url]),
  );
}
function structured(source: string) {
  const data = source.match(/<script type="application\/ld\+json">(.+?)<\/script>/);
  assert.ok(data);
  return JSON.parse(data[1]);
}

test('HTML and XML share reciprocal published translations by collection and slug', () => {
  const expected = new Map([
    ['pt-BR', origin + '/pt-BR/blog/layout/'],
    ['ar', origin + '/ar/blog/layout/'],
    ['x-default', origin + '/pt-BR/blog/layout/'],
  ]);
  for (const entry of [blog, docs[2]]) {
    const locale = resolveLocale(site, entry.locale);
    const html = entryMetadata(locale, entry, docs);
    assert.deepEqual(links(html), expected);
    assert.deepEqual(links(cluster('/' + entry.locale + '/blog/layout/')), expected);
    assert.ok(html.includes('property="article:published_time" content="' + blog.date + '"'));
    const trail = structured(html).mainEntityOfPage.breadcrumb.itemListElement;
    assert.deepEqual(
      trail.map((item: { name: string }) => item.name),
      [locale.copy.home, locale.copy.blog, entry.title],
    );
  }
  assert.doesNotMatch(xml, /\/sample\/|\/en\/blog\/layout\//);
  const fallback = entryMetadata(en, blog, docs);
  assert.match(fallback, /noindex,follow/);
  assert.match(fallback, /property="og:locale" content="pt_BR"/);
  assert.doesNotMatch(fallback, /application\/ld\+json|hreflang="en"/);
});

test('profiles and listings expose localized social tags and lists link to the canonical translation', () => {
  const html = collectionMetadata(en, locales, 'blog', {
    blog: selectEntries(docs, 'en', 'blog'),
    portfolio: [],
  });
  const profile = metadata(en, locales);
  for (const [path, source] of [
    ['/en/', profile],
    ['/en/blog/', html],
  ]) {
    assert.deepEqual(links(source), links(cluster(path)));
    assert.match(source, /property="og:locale" content="en_US"/);
    assert.match(source, /property="og:locale:alternate" content="pt_BR"/);
    assert.doesNotMatch(source, /property="og:locale:alternate" content="en_US"/);
    for (const name of ['title', 'description', 'image', 'image:alt'])
      assert.ok(source.includes('name="twitter:' + name + '"'));
  }
  assert.equal(links(profile).get('x-default'), origin + '/');
  assert.equal(links(html).get('x-default'), origin + '/en/blog/');
  const collection = structured(html);
  assert.equal(collection.mainEntity.itemListElement[0].url, origin + '/pt-BR/blog/layout/');
  assert.equal(collection.breadcrumb.itemListElement[1].name, en.copy.blog);
});

test('a hidden collection leaves no dangling links in article breadcrumbs', () => {
  const hidden = structuredClone(pt);
  hidden.site.hidden = ['blog'];
  const html = entryMetadata(hidden, blog, docs);
  const trail = structured(html).mainEntityOfPage.breadcrumb.itemListElement;
  assert.equal(trail.length, 2);
  assert.equal(trail[1].item, origin + '/pt-BR/blog/layout/');
  assert.doesNotMatch(sitemap([hidden], [blog]), /\/blog\/<\/loc>/);
});
