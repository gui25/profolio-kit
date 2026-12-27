import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaults } from './state.js';
import { readPage } from '../sync/public-reader.js';

const origin = 'https://portfolio.example';
const template =
  () => `<!doctype html><html lang="en"><head><title>Portfolio</title><link rel="canonical" href="${origin}/en/"></head>
<body id="home"><main><section class="hero"><div class="hero-inner"><div class="hero-copy">
<p class="eyebrow"><span></span></p><h1 id="name"></h1><p class="intro"></p>
<div class="actions"><a href="/designer/" class="button primary">Studio</a></div>
<div class="location"><span>Example</span><span>MIT</span></div></div><a class="hero-project"></a></div></section>
<section id="tech"></section><section id="experience"></section><section id="portfolio"></section>
<section class="sample-demo"></section><section id="blog"></section><section id="about"></section><section id="contact"></section></main></body></html>`;
async function home(edition) {
  const result = await readPage(new URL('/en/', origin), {
    origin,
    template,
    snapshot: () => ({ ...defaults(), jobs: [], ...edition }),
  });
  assert.equal(result.status, 200);
  return result.body.split('<main>')[1].split('</main>')[0];
}
const blocks = ['tech', 'experience', 'portfolio', 'blog', 'about', 'contact'].map((id) => ({
  id,
}));
test('HTML reflects a moved introduction, custom section and hidden demo before hydration', async () => {
  const custom = {
    id: 'text-12345678-1234-1234-1234-123456789abc',
    title: '<Heading>',
    body: 'A & B',
  };
  const html = await home({
    sections: [{ id: 'demo', hidden: true }, ...blocks, custom, { id: 'intro', hidden: true }],
  });
  assert.match(html, /class="sample-demo" hidden/);
  assert.ok(html.indexOf('sample-demo') < html.indexOf('id="tech"'));
  assert.match(html, /id="contact".*&lt;Heading&gt;.*A &amp; B.*class="hero" id="intro" hidden/s);
  assert.ok(!html.includes('<Heading>'));
});
test('Older section orders keep the introduction first and honor the demo slot', async () => {
  const html = await home({ sections: blocks, webAudio: { after: 'home' } });
  assert.match(html, /class="hero".*class="sample-demo".*id="tech"/s);
});
test('HTML honors intro block order, text, visibility and inline feature placement', async () => {
  const html = await home({
    image: 'cover',
    introBlocks: [
      { id: 'bio' },
      { id: 'feature' },
      { id: 'name' },
      { id: 'location', text: 'A < B' },
      { id: 'actions', text: 'My work' },
      { id: 'role', hidden: true },
    ],
  });
  assert.match(html, /data-feature-position="inline"/);
  assert.match(
    html,
    /data-intro-block="bio".*data-intro-block="feature".*data-intro-block="name".*A &lt; B.*My work.*data-intro-block="role" hidden/s,
  );
});
