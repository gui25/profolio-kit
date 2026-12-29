import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { defaults, normalize, publicContent } from './state.js';
import { readPage } from '../sync/public-reader.js';
const src =
  'data:image/png;base64,' +
  readFileSync(new URL('../static/icon-192.png', import.meta.url)).toString('base64');
const origin = 'https://example.test';
const template = () =>
  '<html><head><title>Test</title><link rel="canonical" href="https://example.test/en/"></head><body><main><section id="about"><div class="wrap biography"><button class="dev-photo"><img src="/original.webp"></button><div class="bio">Bio</div></div></section></main></body></html>';
const page = async (portrait, lang = 'en') =>
  (
    await readPage(new URL('/' + lang + '/', origin), {
      origin,
      template,
      snapshot: () =>
        publicContent({
          ...defaults(),
          portrait,
          translations: { es: { ...defaults(), lang: 'es' } },
        }),
    })
  ).body
    .split('<main>')[1]
    .split('</main>')[0];
test('About photo stays independent of the feature and cannot contain external or executable media', () => {
  const base = defaults();
  assert.equal(normalize(base).portrait, undefined);
  const d = normalize({ ...base, portrait: { src, effect: 'orbit' } });
  assert.equal(d.image, '');
  assert.deepEqual(publicContent(d).portrait, d.portrait);
  for (const portrait of [
    { src, effect: 'custom' },
    { src: 'https://example.test/image', effect: 'none' },
    { src: 'data:image/svg+xml;base64,AA==', effect: 'pixel' },
  ])
    assert.throws(() => normalize({ ...base, portrait }));
});
test('public About renders the shared image across languages, supports static mode, restore and removal', async () => {
  for (const effect of ['inspect', 'prism', 'orbit', 'pixel', 'none']) {
    const html = await page({ src, effect }, 'es');
    assert.ok(html.includes(src));
    assert.ok(html.includes('data-fx="' + effect + '"'));
    assert.equal(html.includes('<button'), effect !== 'none');
    assert.ok(!html.includes('/original.webp'));
  }
  assert.match(await page({ src: 'original', effect: 'prism' }), /src="\/original.webp"/);
  assert.doesNotMatch(await page({ src: '', effect: 'none' }), /<img/);
  assert.match(await page(undefined), /dev-photo/);
});
