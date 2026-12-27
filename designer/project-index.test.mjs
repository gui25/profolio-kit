import assert from 'node:assert/strict';
import { test } from 'node:test';
import { indexPage, sitemap } from '../sync/search-index.js';

const origin = 'https://portfolio.example';
const featured = {
  id: '11111111-1111-1111-1111-111111111111',
  slug: 'building',
  title: 'Build <script>bad()</script>',
  description: 'A & B',
  url: 'https://external.example/',
};
const data = {
  lang: 'en',
  projects: [
    featured,
    { title: 'Studio', page: 'studio', body: 'Custom case study.' },
    { title: 'Contact', url: 'https://my.example.org/' },
    { title: 'Another project', id: '22222222-2222-2222-2222-222222222222' },
  ],
  translations: {
    'pt-BR': {
      lang: 'pt-BR',
      projects: [
        { ...featured, slug: 'construcao', title: 'Construção' },
        { title: 'Estúdio', page: 'studio', seo: { title: 'Meu estúdio' } },
      ],
    },
    es: { lang: 'es', projects: [{ title: 'Demo', page: 'studio' }] },
  },
};
const shell =
  '<!doctype html><html><head><meta name="robots" content="noindex,follow"><script type="application/ld+json">{"@type":"CollectionPage"}</script></head><body><div class="list-filter"><output>1 / 1</output></div><div id="results"><a class="story" data-tags="[]" href="/en/portfolio/studio/"><div class="art"><img src="/studio.webp"><span class="art-title">Demo</span></div><h2>Original</h2><p>Original</p></a></div></body></html>';
const home =
  '<main><a class="hero-project" href="/old"><div class="art">Old</div><div><bdi>Old</bdi></div></a><section id="portfolio" data-nosnippet><div class="story-list"></div><a href="/en/portfolio/">More</a></section><section id="blog"><div class="story-list">Blog cards</div></section></main>';
test('Portfolio listing links to localized case studies, preserves source art, and updates the ItemList', () => {
  const out = indexPage(shell, data, 'en', 'portfolio', origin);
  assert.match(out, /src="\/studio.webp"/);
  assert.match(out, /Build &lt;script&gt;bad/);
  assert.match(out, /A &amp; B/);
  assert.doesNotMatch(out, /noindex|<script>bad|Original|external.example|Demo/);
  assert.match(out, /<output>4 \/ 4<\/output>/);
  const schema = JSON.parse(out.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
  assert.deepEqual(
    schema.mainEntity.itemListElement.map((item) => item.url),
    [
      origin + '/en/portfolio/projects/building/',
      origin + '/en/portfolio/studio/',
      'https://my.example.org/',
      origin + '/en/portfolio/projects/' + data.projects[3].id + '/',
    ],
  );
  assert.equal(schema.mainEntity.itemListElement[0].name, featured.title);
  assert.match(
    indexPage(shell, data, 'pt-BR', 'portfolio', origin),
    /href="\/pt-BR\/portfolio\/projects\/construcao\/"/,
  );
  assert.match(indexPage(shell, data, 'es', 'portfolio', origin), /noindex/);
  assert.doesNotMatch(
    indexPage(
      shell,
      { lang: 'en', projects: [{ title: 'Not safe', url: 'javascript:alert(1)' }] },
      'en',
      'portfolio',
      origin,
    ),
    /javascript:|\/undefined/,
  );
});

test('The home hero links to the first project and the first three project cards leave blog cards intact', () => {
  const out = indexPage(home, data, 'en', '', origin);
  assert.equal((out.match(/href="\/en\/portfolio\/projects\/building\/"/g) || []).length, 2);
  assert.match(out, /<bdi>Build &lt;script&gt;/);
  assert.match(out, /Blog cards/);
  assert.match(out, /More/);
  assert.doesNotMatch(out, /data-nosnippet|Old|Another project/);
  assert.equal(out.match(/<h3 /g).length, 3);
  const empty = indexPage(home, { lang: 'en', projects: [] }, 'en', '', origin);
  assert.doesNotMatch(empty, /Old|href="\/old"/);
});

test('Portfolio sitemap includes only published case studies, their translations and listings', () => {
  const xml = '<urlset><url><loc>' + origin + '/en/portfolio/</loc></url></urlset>';
  const out = sitemap(xml, data, origin);
  assert.equal(out.match(/<loc>/g).length, 7);
  assert.equal(
    out.match(
      /hreflang="pt-BR" href="https:\/\/portfolio.example\/pt-BR\/portfolio\/projects\/construcao\/"/g,
    ).length,
    2,
  );
  assert.equal(
    out.match(/hreflang="pt-BR" href="https:\/\/portfolio.example\/pt-BR\/portfolio\/studio\/"/g)
      .length,
    2,
  );
  assert.doesNotMatch(out, /\/es\/|external.example|my.example.org/);
  assert.equal(sitemap(out, data, origin), out);
  assert.equal(sitemap(xml, { lang: 'en', projects: [] }, origin), xml);
});
