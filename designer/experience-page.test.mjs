import { parse } from 'parse5';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { experiencePage, experienceRoutes } from '../sync/article-page.js';

const origin = 'https://portfolio.example';
const picker = '<a hreflang="en" href="/en/experience/">English</a>';
const shell = `<!doctype html><html lang="pt-BR"><head>
<title>Experiências</title><link rel="canonical" href="${origin}/pt-BR/experience/">
<meta name="robots" content="noindex,follow">
<script type="application/ld+json">{"@type":"CollectionPage"}</script>
</head><body><header><a href="/pt-BR/#home">Início</a></header>
<main><h1 id="list-title">Experiências</h1></main>
<noscript>${picker}</noscript><dialog>${picker}</dialog></body></html>`;
const job = {
  id: 'role1',
  slug: 'produto',
  title: 'Design',
  company: 'A & B',
  description: 'Produto',
  seo: { title: 'Design de produto', description: 'Pesquisa e criação' },
  icon: 'data:image/png;base64,UQ==',
};
const data = {
  lang: 'pt-BR',
  name: 'Ana',
  jobs: [job],
  translations: {
    en: { jobs: [{ ...job, slug: 'product' }] },
    es: { jobs: [{ ...job, id: 'otro' }] },
    it: { jobs: [job], sections: [{ id: 'experience', hidden: true }] },
    fr: { jobs: [{ ...job, company: '', title: ' ' }] },
    de: { jobs: [{ ...job, example: true }] },
    ar: { jobs: [{ ...job, draft: true }] },
  },
};
const ld = (html) =>
  JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);

test('Experience links resolve localized slugs reciprocally and exclude unavailable or sample editions', () => {
  const paths = experienceRoutes(data, job, 'pt-BR');
  assert.deepEqual(
    [...paths],
    [
      ['en', '/en/experience/product/'],
      ['es', '/es/experience/produto/'],
      ['pt-BR', '/pt-BR/experience/produto/'],
      ['x-default', '/en/experience/product/'],
    ],
  );
  for (const lang of ['en', 'es'])
    assert.deepEqual(experienceRoutes(data, data.translations[lang].jobs[0], lang), paths);
  for (const lang of ['it', 'fr', 'ar'])
    assert.equal(experienceRoutes(data, data.translations[lang].jobs[0], lang).size, 0);
});
test('Experience detail replaces listing metadata and renders a localized accessible page', () => {
  const html = experiencePage(shell, data, job, 'pt-BR', origin, '<h2>Pesquisa</h2>');
  const url = origin + '/pt-BR/experience/produto/';
  assert.ok(html.includes('<link rel="canonical" href="' + url + '">'));
  assert.ok(html.includes('<meta property="og:url" content="' + url + '">'));
  assert.ok(html.includes('<meta property="og:title" content="Design de produto">'));
  assert.ok(html.includes('<meta name="twitter:description" content="Pesquisa e criação">'));
  assert.ok(html.includes('<h1 id="entry-title" dir="auto">Design — A &amp; B</h1>'));
  assert.ok(html.includes('<p class="deck" dir="auto">Produto</p>'));
  assert.ok(html.includes('<img src="' + job.icon + '"'));
  assert.match(html, /data-studio-experience/);
  assert.equal(html.split('<h2>Pesquisa</h2>').length, 2);
  assert.equal(html.split('href="/en/experience/product/"').length, 3);
  assert.doesNotMatch(html, /noindex|CollectionPage|JobPosting|datePublished|<time|article:/);
  const page = ld(html);
  assert.equal(page['@type'], 'WebPage');
  assert.equal(page.inLanguage, 'pt-BR');
  assert.equal(page.url, url);
  assert.deepEqual(
    page.breadcrumb.itemListElement.map((i) => i.name),
    ['Início', 'Experiências', 'Design — A & B'],
  );
});
test('Examples remain noindex with a safe title, body summary and no employer claims', () => {
  const sample = {
    id: 'sample',
    slug: 'demo',
    example: true,
    company: 'Demo </title><script>oops()</script>',
    icon: 'javascript:bad()',
  };
  const html = experiencePage(
    shell,
    { ...data, jobs: [sample] },
    sample,
    'pt-BR',
    origin,
    '<p>Texto da página</p>',
  );
  assert.match(html, /<meta name="robots" content="noindex,follow">/);
  assert.doesNotMatch(html, /worksFor|employee|JobPosting|javascript:/);
  const head = parse(html)
    .childNodes.find((node) => node.tagName === 'html')
    .childNodes.find((node) => node.tagName === 'head');
  assert.equal(head.childNodes.filter((node) => node.tagName === 'script').length, 2);
  assert.ok(
    html.includes('<title>Demo &lt;/title&gt;&lt;script&gt;oops()&lt;/script&gt; — Ana</title>'),
  );
  assert.equal(ld(html).description, 'Texto da página');
  assert.equal(ld(html).headline, sample.company);
});
