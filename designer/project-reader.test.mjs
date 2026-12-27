import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaults, normalize, publishItem, publicContent } from './state.js';
import { normalize as oneClick } from '../one-click/designer/state.js';
import { readPage, routeFor } from '../sync/public-reader.js';
import { projectLink } from '../sync/native.js';

const origin = 'https://example.org';
const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB';
const project = {
  id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  slug: 'a-project',
  title: 'One',
  url: 'https://example.net',
  image,
  description: 'Details',
  body: '## Progress\n\nFirst step.',
  mdx: true,
  seo: { title: 'Custom SEO', description: 'Search text' },
};
const page = {
  ...defaults(),
  name: 'Author',
  projects: [project],
  jobs: [],
  about: '',
  contactTitle: '',
  contactText: '',
};
const translated = {
  ...page,
  lang: 'pt-BR',
  projects: [
    { ...project, slug: 'um-projeto', title: 'Um', seo: { title: 'PT', description: 'PT desc' } },
  ],
};
const release = publicContent({ ...page, translations: { 'pt-BR': translated } });
const path = '/en/portfolio/projects/a-project/';
const get = (path, doc = release) =>
  readPage(new URL(path, origin), {
    origin,
    snapshot: () => doc,
    template: (key) =>
      key === '/sitemap.xml'
        ? '<urlset></urlset>'
        : '<!doctype html><html lang="en"><head><title>Original</title><link rel="canonical" href="' +
          origin +
          key +
          '"><meta name="robots" content="noindex,follow"><meta name="description" content="Example"></head><body><main><h1 id="list-title">Projects</h1><div id="results"></div></main></body></html>',
  });

test('Project URLs and SEO fields survive both editions and reject collisions', () => {
  assert.deepEqual(normalize(release), oneClick(release));
  assert.equal(projectLink(project, 'en'), path);
  assert.equal(
    projectLink({ ...project, slug: undefined }, 'en'),
    '/en/portfolio/projects/' + project.id + '/',
  );
  for (const slug of ['abc--1', 'a/b', '..', 'a'.repeat(81), 'TEST'])
    assert.throws(() => normalize({ ...page, projects: [{ ...project, slug }] }));
  assert.throws(() =>
    normalize({ ...page, projects: [project, { ...project, id: 'b'.repeat(36) }] }),
  );
  assert.throws(() =>
    normalize({
      ...page,
      projects: [{ ...project, seo: { title: 'a'.repeat(121), description: '' } }],
    }),
  );
  assert.equal(routeFor('/en/blog/projects/foo/'), undefined);
  assert.equal(routeFor('/en/portfolio/posts/foo/'), undefined);
});
test('Standalone project HTML, translations, legacy redirects, cover and deletion follow a single release', async () => {
  const result = await get(path);
  assert.equal(result.status, 200);
  assert.ok(result.body.includes('<title>Custom SEO</title>'));
  assert.match(
    result.body,
    /hreflang="pt-BR" href="https:\/\/example.org\/pt-BR\/portfolio\/projects\/um-projeto\//,
  );
  assert.match(result.body, /<p>First step.<\/p>/);
  assert.match(result.body, /"@type":"CreativeWork"/);
  assert.equal((await get('/en/portfolio/?project=' + project.id)).location, path);
  const cover = await get(path + 'cover.png');
  assert.equal(cover.imageType, 'image/png');
  assert.equal(cover.body.toString('base64'), image.split(',')[1]);
  assert.equal((await get(path + 'cover.webp')).status, 404);
  assert.ok((await get('/sitemap.xml')).body.includes('<loc>' + origin + path + '</loc>'));
  const removed = publicContent({ ...page, projects: [] });
  for (const url of [path, path + 'cover.png', '/en/portfolio/?project=' + project.id])
    assert.equal((await get(url, removed)).status, 404);
  assert.ok(!(await get('/sitemap.xml', removed)).body.includes(path));
});
test('Selective publication changes only one locale and updates its slug, SEO and links', async () => {
  const draft = structuredClone(release);
  draft.projects[0].slug = 'new-slug';
  draft.projects[0].seo.title = 'Updated';
  draft.translations['pt-BR'].projects[0].seo.title = 'Private';
  const updated = publishItem(release, draft, { kind: 'project', key: project.id, lang: 'en' });
  assert.equal(updated.translations['pt-BR'].projects[0].seo.title, 'PT');
  assert.equal((await get(path, updated)).status, 404);
  const url = (await get('/en/portfolio/?project=' + project.id, updated)).location;
  assert.equal(url, '/en/portfolio/projects/new-slug/');
  assert.ok((await get(url, updated)).body.includes('<title>Updated</title>'));
});
test('Custom source project SEO retains the original route and escapes tags', async () => {
  const source = { ...project, page: 'studio' };
  delete source.id;
  delete source.slug;
  const data = publicContent({ ...page, projects: [source] });
  const result = await get('/en/portfolio/studio/', data);
  assert.ok(result.body.includes('<title>Custom SEO</title>'));
  assert.ok(result.body.includes('hreflang="en"'));
  assert.ok(!result.body.includes('noindex,follow'));
});

test('Publishing a new case study cannot overwrite a link card sharing its destination', () => {
  const old = { title: 'Other', description: 'Legacy card', url: project.url, image: '' };
  const published = { ...page, projects: [old] };
  const current = { ...page, projects: [project, old] };
  const result = publishItem(published, current, { kind: 'project', lang: 'en', key: project.id });
  assert.deepEqual(
    result.projects.map((item) => item.title),
    ['One', 'Other'],
  );
});
