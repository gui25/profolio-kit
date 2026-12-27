import assert from 'node:assert/strict';
import { test } from 'node:test';
import { indexPage, sitemap } from '../sync/search-index.js';

const origin = 'https://portfolio.example';
const job = {
  id: '11111111-1111-1111-1111-111111111111',
  slug: 'engineer',
  title: 'Dev <script>',
  company: 'A & B',
  description: 'Design',
};
const data = {
  lang: 'en',
  jobs: [job, { ...job, draft: true, slug: 'private' }],
  translations: {
    'pt-BR': { lang: 'pt-BR', jobs: [{ ...job, slug: 'engenharia' }] },
    ar: { lang: 'ar', jobs: [job], sections: [{ id: 'experience', hidden: true }] },
  },
};
const row =
  '<article class="position" data-tags="[1]"><div class="company"><h2><bdi>Demo</bdi></h2><p class="dates">Example</p></div><div class="description"><h3>Sample</h3><p>Text</p><details>Old details</details></div></article>';
const listing =
  '<meta name="robots" content="noindex,follow"><script type="application/ld+json">{"@type":"CollectionPage"}</script><div class="list-filter"><output></output></div><div class="timeline" id="results">' +
  row +
  '</div>';
test('Experience HTML and collection metadata point to local detail pages', () => {
  const html = indexPage(listing, data, 'pt-BR', 'experience', origin);
  assert.match(html, /href="\/pt-BR\/experience\/engenharia\/"/);
  assert.match(html, /Ver experiência <span aria-hidden="true">→/);
  assert.match(html, /Dev &lt;script&gt;/);
  assert.match(html, /A &amp; B/);
  assert.match(html, /data-tags="\[\]"/);
  assert.match(html, /<output>1 \/ 1<\/output>/);
  assert.match(html, /"url":"https:\/\/portfolio.example\/pt-BR\/experience\/engenharia\/"/);
  assert.doesNotMatch(html, /Example|Old details|noindex|private|<script>/);
  assert.match(
    indexPage(listing.replace('Example', '<time>2025</time>'), data, 'en', 'experience', origin),
    /2025/,
  );
  assert.doesNotMatch(indexPage(listing, data, 'ar', 'experience', origin), /experience-link|Demo/);
});
test('Home keeps extra rows for printing and uses original indices for icon hydration', () => {
  const jobs = [
    { ...job, title: '', company: '' },
    ...Array.from({ length: 4 }, (_, i) => ({ ...job, slug: 'role-' + i, source: null })),
  ];
  const home = '<section id="experience"><div class="timeline"></div></section>';
  const html = indexPage(home, { lang: 'ar', jobs }, 'ar', '', origin);
  assert.match(html, /data-experience-list/);
  assert.match(html, /data-job-index="4" data-print-only/);
  assert.equal(html.match(/data-print-only/g).length, 1);
  assert.equal(html.match(/عرض الخبرة <span aria-hidden="true">←/g).length, 4);
});
test('Example jobs remain noindex and only public translations reach the sitemap', () => {
  const demo = { lang: 'en', jobs: [{ ...job, example: true }] };
  const xml = '<urlset></urlset>';
  assert.match(indexPage(listing, demo, 'en', 'experience', origin), /noindex/);
  assert.equal(sitemap(xml, demo, origin), xml);
  const out = sitemap(xml, data, origin);
  assert.equal(out.match(/<loc>/g).length, 4);
  assert.equal(
    out.match(
      /hreflang="pt-BR" href="https:\/\/portfolio.example\/pt-BR\/experience\/engenharia\/"/g,
    ).length,
    2,
  );
  assert.doesNotMatch(out, /private|\/ar\//);
  assert.equal(sitemap(out, data, origin), out);
});
test('Project and blog cards have visible actions on home and listings', () => {
  for (const [kind, label] of [
    ['portfolio', 'Ver projeto'],
    ['blog', 'Ler artigo'],
  ]) {
    const card = '<a class="story" href="/pt-BR/' + kind + '/example/">Example</a>';
    for (const section of ['', kind]) {
      const shell = section
        ? '<div id="results">' + card + '</div>'
        : '<section id="' + kind + '"><div class="story-list">' + card + '</div></section>';
      const render = (html) => indexPage(html, data, 'pt-BR', section, origin);
      assert.equal(render(render(shell)).split(label).length, 2);
    }
  }
});
