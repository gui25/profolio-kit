import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readPage } from '../sync/public-reader.js';
import { defaults, sectionOrder, publicContent, normalize } from './state.js';
const favicon =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
test('Home components replace the player in public HTML and keep its private settings recoverable', async () => {
  const origin = 'https://example.org';
  const page = {
    ...defaults(),
    jobs: [],
    about: '',
    contactText: '',
    contactTitle: '',
    projects: [],
    name: 'Example',
    favicon,
    webAudio: { title: 'Keep private' },
  };
  page.sections = sectionOrder(page);
  const demo = page.sections.find((item) => item.id === 'demo');
  demo.content = { title: 'A & B', description: 'Details', mdx: true, body: '## Hello world' };
  const published = publicContent(page);
  assert.equal(published.webAudio, undefined);
  assert.equal(page.webAudio.title, 'Keep private');
  const result = await readPage(new URL('/en/', origin), {
    origin,
    snapshot: () => published,
    template: () =>
      '<html lang="en"><head><title>Home</title><link rel="canonical" href="https://example.org/en/"><link rel="icon" href="/mark.svg"></head><body><main><section class="hero"></section><section class="sample-demo">Old player</section></main></body></html>',
  });
  assert.equal(result.status, 200);
  assert.ok(result.body.includes(favicon));
  assert.match(result.body, /A &amp; B/);
  assert.match(result.body, /Hello world/);
  assert.doesNotMatch(result.body, /Old player|Keep private|mark.svg/);
  demo.hidden = true;
  assert.ok(!JSON.stringify(publicContent(page)).includes('Hello world'));
  delete demo.hidden;
  delete demo.content;
  assert.equal(publicContent(page).webAudio.title, 'Keep private');
  assert.throws(() => normalize({ ...page, favicon: 'javascript:invalid' }));
});
