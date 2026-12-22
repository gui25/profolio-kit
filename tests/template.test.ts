import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { defaults } from '../src/site/content.ts';
import { readLocales } from '../src/locales.ts';
import { validateSite } from '../src/site/storage.ts';
import { customize } from '../showcase/config.ts';
import { deployment } from '../scripts/publication.ts';
import { palettes } from '../src/site/theme.ts';

const locales = readLocales();
test('landing pages have a complete localized call to action and guide', async () => {
  const keys = Object.keys(JSON.parse(await readFile('showcase/locales/en.json', 'utf8'))).sort();
  assert.equal(locales.length, 30);
  for (const { id } of locales) {
    const words: Record<string, string> = JSON.parse(
      await readFile('showcase/locales/' + id + '.json', 'utf8'),
    );
    assert.deepEqual(Object.keys(words).sort(), keys, id);
    assert.ok(
      Object.values(words).every((t) => t.trim() && !t.includes('<')),
      id,
    );
    assert.ok(words.guide.includes('content/site.json'), id);
  }
});
test('a saved preview opens in Studio with a per-locale title and both color modes', () => {
  const site = defaults(locales);
  for (const [palette, colors] of palettes.entries()) {
    const demo = customize(site, {
      name: 'Robin Lee',
      role: 'Design de Produto',
      language: 'pt-BR',
      palette,
      mode: 'light',
    });
    assert.equal(validateSite(demo).name, 'Robin Lee');
    assert.equal(demo.texts['pt-BR'].role, 'Design de Produto');
    assert.equal(demo.texts.en.role, site.texts.en.role);
    assert.deepEqual(demo.theme.dark, colors.dark);
    assert.deepEqual(demo.theme.light, colors.light);
  }
  assert.equal(site.name, 'Alex Vale');
});
test('static hosting normalizes root and project paths and rejects malformed URLs', () => {
  assert.equal(deployment('https://projects.example.org/work/').base, '/work');
  assert.equal(deployment('https://example.org/').base, '');
  for (const url of [
    'http://example.org',
    'https://example.org/%20',
    'https://a@example.org',
    'https://example.org/path#x',
    'https://example.org/?x',
  ])
    assert.throws(() => deployment(url));
});
test('visitor output omits template promotion and demo tooling', async () => {
  const home = await readFile('dist/index.html', 'utf8');
  assert.doesNotMatch(home, /starter\.json|customize\.js|showcase\/|profolio-kit\/generate/i);
  const intro = home.split('<section aria-labelledby="name"')[1]?.split('</section>')[0];
  assert.ok(intro);
  assert.doesNotMatch(intro, /class="demo"/);
});
