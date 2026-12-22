import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { defaults, resolveLocale } from '../src/site/content.ts';
import { readLocales } from '../src/locales.ts';
import { validateSite } from '../src/site/storage.ts';
import { customize } from '../showcase/config.ts';
import { deployment } from '../scripts/publication.ts';
import { palettes } from '../src/site/theme.ts';

import guide from '../src/site/guide.json' with { type: 'json' };
import { page } from '../src/page.ts';
import { entryMetadata } from '../src/publishing/metadata.ts';
import { documentSchema } from '../src/publishing/content.ts';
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
      name: 'Custom profile',
      role: 'Design de Produto',
      language: 'pt-BR',
      palette,
      mode: 'light',
    });
    assert.equal(validateSite(demo).name, 'Custom profile');
    assert.equal(demo.texts['pt-BR'].role, 'Design de Produto');
    assert.equal(demo.texts.en.role, site.texts.en.role);
    assert.deepEqual(demo.theme.dark, colors.dark);
    assert.deepEqual(demo.theme.light, colors.light);
  }
  assert.equal(site.name, 'Profolio Kit');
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

test('the starter introduces the kit without inventing a person or contact address', () => {
  const starter = defaults(locales);
  assert.deepEqual(Object.keys(guide).sort(), locales.map((l) => l.id).sort());
  assert.equal(starter.email, '');
  assert.equal(starter.linkedin, '');
  assert.deepEqual(starter.schools, []);
  assert.deepEqual(starter.languages, []);
  assert.equal(starter.player.artist, starter.name);
  for (const { id } of locales) {
    const locale = resolveLocale(starter, id);
    const html = page({ locale, locales, shelf: { portfolio: [], blog: [] }, boot: '' });
    assert.ok(html.includes('<title>Profolio Kit — ' + locale.copy.role + '</title>'), id);
    assert.ok(html.includes(guide[id as keyof typeof guide].languages), id);
    const setup = html.split('data-setup>')[1]?.split('</section>')[0];
    assert.ok(setup, id);
    assert.match(setup, /class="setup-command"/, id);
    assert.doesNotMatch(setup, /mail-pair/, id);
    assert.ok(setup.includes('<bdi>npm run studio</bdi>'), id);
    assert.ok(setup.includes('data-copy="npm run studio"'), id);
    assert.doesNotMatch(
      html,
      /mailto:|#person|<time datetime|class="current"|id="reach"|id="local-time"/,
    );
  }
});
test('copying the kit does not attach a marketing link to a personal profile', () => {
  const site = defaults(locales);
  site.name = 'Custom profile';
  site.texts.en.role = 'Artist';
  site.texts.en.intro = 'A personal introduction.';
  site.texts.en.bio = 'Background.';
  site.jobs = [];
  const render = () =>
    page({
      locale: resolveLocale(site, 'en'),
      locales,
      shelf: { portfolio: [], blog: [] },
      boot: '',
    });
  assert.doesNotMatch(render(), /Profolio Kit|mailto:|#contact|npm run studio|kit-bar/);
  site.email = 'contact@example.org';
  assert.match(render(), /mailto:contact@example.org/);
  assert.match(render(), /class="mail-pair"/);
  assert.doesNotMatch(render(), /class="setup-command"/);
  assert.match(render(), /id="local-time"/);
  site.email = '';
  site.linkedin = 'https://example.org/';
  const social = render();
  assert.match(social, /id="reach"/);
  assert.doesNotMatch(social, /mailto:/);
});
test('a sample case study is labelled and excluded from indexing in all languages', () => {
  const site = defaults(locales);
  const sample = documentSchema.parse({
    kind: 'portfolio',
    status: 'sample',
    locale: 'en',
    slug: 'studio',
    title: 'Studio',
    date: '2026-12-22',
    tags: [],
    description: 'Profolio Kit',
    cover: '',
    body: '',
  });
  for (const { id } of locales) {
    const locale = resolveLocale(site, id);
    const meta = entryMetadata(locale, sample);
    assert.ok(
      meta.includes('<title>' + locale.copy.sample + ' · Studio · Profolio Kit</title>'),
      id,
    );
    assert.match(meta, /noindex,follow/);
    assert.doesNotMatch(meta, /Person|#person/);
  }
});
