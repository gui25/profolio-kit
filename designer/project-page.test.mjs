import { parse } from 'parse5';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { projectPage, projectRoutes, projectCover } from '../sync/article-page.js';

const origin = 'https://portfolio.example';
const picker =
  '<a hreflang="en" href="/en/portfolio/">English</a><a hreflang="it" href="/it/portfolio/">Italiano</a>';
const shell = `<!doctype html><html lang="pt-BR"><head><title>Projetos</title>
<link rel="canonical" href="${origin}/pt-BR/portfolio/"><meta name="robots" content="noindex,follow">
<meta property="og:image" content="${origin}/share.png">
<script type="application/ld+json">{"@type":"CollectionPage"}</script>
<script type="module" src="/live.js"></script></head>
<body><header><a href="/pt-BR/#home">Início</a></header>
<main><h1 id="list-title">Projetos</h1></main>
<noscript>${picker}</noscript><dialog id="languages">${picker}</dialog></body></html>`;
const project = {
  id: 'abc',
  slug: 'cores',
  title: 'Cores',
  description: 'Exemplo',
  seo: { title: 'Paletas', description: 'Uma coleção de paletas' },
  image: 'data:image/webp;base64,UklGRg==',
  url: 'https://example.org/?x=1&y=2',
};
const data = {
  lang: 'pt-BR',
  name: 'Alex',
  projects: [project],
  translations: {
    en: { projects: [{ ...project, slug: 'colors' }] },
    fr: { projects: [{ ...project, id: 'def' }] },
    it: { projects: [{ ...project, page: 'colors' }] },
    ar: { projects: [{ ...project, title: '' }] },
    es: { projects: [project], sections: [{ id: 'portfolio', hidden: true }] },
  },
};
const path = '/pt-BR/portfolio/projects/cores/';
const ld = (html) =>
  JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);

test('Project HTML has its own localized preview, cover URL, canonical and CreativeWork', () => {
  const html = projectPage(shell, data, project, 'pt-BR', origin, '<h2>Corpo do projeto</h2>');
  assert.ok(html.includes('<title>Paletas</title>'));
  assert.ok(html.includes('<link rel="canonical" href="' + origin + path + '">'));
  assert.ok(html.includes('<meta name="twitter:image" content="' + origin + path + 'cover.webp">'));
  assert.ok(html.includes('<meta property="og:title" content="Paletas">'));
  assert.ok(html.includes('<meta property="og:locale" content="pt_BR">'));
  assert.ok(html.includes('<meta name="description" content="Uma coleção de paletas">'));
  assert.ok(html.includes('<img src="' + origin + path + 'cover.webp"'));
  assert.ok(html.includes('data-studio-project'));
  assert.ok(html.includes('<h1 id="entry-title" dir="auto">Cores</h1>'));
  assert.ok(html.includes('<p class="deck" dir="auto">Exemplo</p>'));
  assert.ok(html.includes('href="https://example.org/?x=1&amp;y=2"'));
  assert.ok(html.includes('href="/pt-BR/portfolio/"'));
  assert.ok(html.includes('<h2>Corpo do projeto</h2>'));
  assert.doesNotMatch(
    html,
    /data:image|<time|article:|BlogPosting|datePublished|noindex|CollectionPage/,
  );
  assert.equal(ld(html)['@type'], 'CreativeWork');
  assert.equal(ld(html).name, 'Cores');
  assert.equal(ld(html).url, origin + path);
  assert.equal(ld(html).image, origin + path + 'cover.webp');
  assert.equal(ld(html).inLanguage, 'pt-BR');
  assert.deepEqual(
    ld(html).mainEntityOfPage.breadcrumb.itemListElement.map((i) => i.name),
    ['Início', 'Projetos', 'Cores'],
  );
  assert.equal(html.match(/href="\/en\/portfolio\/projects\/colors\/"/g).length, 2);
  assert.equal(html.match(/href="\/it\/portfolio\/"/g).length, 2);
});

test('Translations match original IDs first and link same-slug editions reciprocally without cross-linking collisions', () => {
  const routes = projectRoutes(data, project, 'pt-BR');
  assert.deepEqual([...routes.keys()], ['en', 'fr', 'pt-BR', 'x-default']);
  assert.equal(routes.get('en'), '/en/portfolio/projects/colors/');
  assert.equal(routes.get('x-default'), routes.get('en'));
  for (const lang of ['en', 'fr'])
    assert.deepEqual(projectRoutes(data, data.translations[lang].projects[0], lang), routes);
  const conflicting = {
    ...data,
    translations: {
      en: { projects: [...data.translations.en.projects, { ...project, id: 'other' }] },
    },
  };
  assert.equal(projectRoutes(conflicting, project, 'pt-BR').get('en'), routes.get('en'));
  assert.equal(
    projectRoutes(conflicting, conflicting.translations.en.projects[1], 'en').has('pt-BR'),
    false,
  );
  for (const value of [
    { ...project, page: 'demo' },
    { ...project, title: ' ' },
    { ...project, id: '' },
  ])
    assert.throws(() => projectPage(shell, data, value, 'pt-BR', origin, ''));
});

test('Project title and body are safe fallbacks for missing metadata and invalid external links', () => {
  const entry = {
    id: 'abc',
    title: 'Example </title><script>bad()</script>',
    image: 'data:image/svg+xml;base64,Qg==',
    url: 'javascript:alert(1)',
  };
  const html = projectPage(
    shell,
    { ...data, projects: [entry] },
    entry,
    'pt-BR',
    origin,
    '<p>Resumo</p>',
  );
  assert.equal(ld(html).description, 'Resumo');
  assert.equal(ld(html).image, origin + '/share.png');
  assert.equal(ld(html).url, origin + '/pt-BR/portfolio/projects/abc/');
  assert.doesNotMatch(html, /data-project-url|javascript:|svg\+xml/);
  const head = parse(html)
    .childNodes.find((n) => n.tagName === 'html')
    .childNodes.find((n) => n.tagName === 'head');
  assert.equal(head.childNodes.filter((n) => n.tagName === 'script').length, 3);
  assert.equal(head.childNodes.filter((n) => n.tagName === 'title').length, 1);
  assert.equal(projectCover({ image: 'data:image/jpeg;base64,UQ==' }), 'cover.jpg');
  assert.equal(projectCover({ image: 'data:image/png;base64,UQ==' }), 'cover.png');
});
