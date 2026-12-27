import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaults, ensureJobAddresses, publicContent, publishItem } from './state.js';
import { readPage, routeFor } from '../sync/public-reader.js';
const origin = 'https://portfolio.example';
const fixture = () => ({
  ...defaults(),
  about: '',
  contactTitle: '',
  contactText: '',
  jobs: [0, 1].map((source) => ({
    source,
    title: 'Design',
    company: 'São Paulo',
    description: 'Old',
  })),
});
test('Legacy jobs keep distinct addresses through edits and reordering', () => {
  const data = fixture();
  ensureJobAddresses(data.jobs);
  const [a, b] = data.jobs;
  assert.equal(a.slug, 'sao-paulo-design');
  assert.notEqual(a.slug, b.slug);
  a.title = 'Updated';
  data.jobs.reverse();
  ensureJobAddresses(data.jobs);
  assert.equal(a.slug, 'sao-paulo-design');
  b.slug = a.slug;
  assert.throws(() => publicContent(data));
});
test('Publishing one experience preserves its URL and isolates the other draft', async () => {
  const live = fixture(),
    draft = structuredClone(live);
  const [a, b] = ensureJobAddresses(draft.jobs);
  a.body = '## Public heading';
  a.mdx = true;
  a.seo = { title: 'Custom title', description: 'Custom description' };
  b.description = 'Unpublished';
  draft.jobs.reverse();
  const data = publishItem(live, draft, { lang: 'en', kind: 'experience', key: a.id });
  assert.equal(data.jobs[1].description, 'Old');
  const path = '/en/experience/' + a.slug + '/';
  assert.equal(routeFor(path).template, '/en/experience/');
  const read = (snapshot) =>
    readPage(new URL(path, origin), {
      origin,
      template: async () =>
        '<html lang="en"><head><title>Experience</title></head><body><main><h1 id="list-title">Experience</h1></main></body></html>',
      snapshot: async () => snapshot,
    });
  const response = await read(data);
  assert.equal(response.status, 200);
  assert.match(response.body, /Public heading/);
  assert.match(response.body, /Custom title/);
  assert.doesNotMatch(response.body, /Unpublished/);
  assert.equal((await read({ ...data, jobs: [] })).status, 404);
  assert.equal((await read(undefined)).status, 503);
});
