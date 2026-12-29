import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defaults, resolveLocale } from '../src/site/content.ts';
import { readLocales } from '../src/locales.ts';
import { validateSite } from '../src/site/storage.ts';
import { customize } from '../showcase/config.ts';
import { deployment, versionPageAssets } from '../scripts/publication.ts';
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

test('Pages changes the stylesheet URL on edits while retaining stable links for older HTML', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'profolio-pages-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  async function publish(folder: string, css: string) {
    const root = join(directory, folder);
    await mkdir(join(root, 'preview'), { recursive: true });
    await writeFile(join(root, 'preview/style.css'), css);
    await writeFile(join(root, 'client.js'), 'console.log(1)');
    const html =
      '<link rel="stylesheet" href="/kit/preview/style.css"><script defer src="/kit/client.js"></script><a href="/kit/client.js">JS</a>';
    await writeFile(join(root, 'index.html'), html);
    await versionPageAssets(root, 'https://example.org/kit/');
    const output = await readFile(join(root, 'index.html'), 'utf8');
    const style = output.match(/href="\/kit\/(preview\/style\.[0-9a-f]{16}\.css)"/u)?.[1];
    const script = output.match(/src="\/kit\/(client\.[0-9a-f]{16}\.js)"/u)?.[1];
    assert.ok(style && script);
    assert.equal(await readFile(join(root, style), 'utf8'), css);
    assert.equal(await readFile(join(root, 'preview/style.css'), 'utf8'), css);
    assert.ok(output.includes('<a href="/kit/client.js">JS</a>'));
    return { style, script };
  }
  const first = await publish('before', 'body{}');
  const second = await publish('after', 'body{color:black}');
  assert.notEqual(first.style, second.style);
  assert.equal(first.script, second.script);
});

test('contact actions never replace the authored heading or invitation in any locale', () => {
  const site = defaults(locales);
  for (const { id } of locales) {
    site.texts[id].conversation = 'Custom heading ' + id;
    site.texts[id].invitation = 'Custom invitation ' + id;
    for (const [email, linkedin] of [
      ['', ''],
      ['hello@example.org', ''],
      ['second@example.org', 'https://social.example.org/'],
      ['', 'https://social.example.org/'],
      ['', ''],
    ]) {
      Object.assign(site, { email, linkedin });
      const html = page({
        locale: resolveLocale(site, id),
        locales,
        shelf: { portfolio: [], blog: [] },
        boot: '',
      });
      const section = html.split('id="contact"')[1].split('</section>')[0];
      assert.ok(section.includes('<h2 id="contact-heading">Custom heading ' + id + '</h2>'), id);
      assert.ok(section.includes('<p>Custom invitation ' + id + '</p>'), id);
      assert.equal(section.includes('mailto:'), !!email);
      if (email) assert.ok(section.includes('data-copy="' + email + '"'));
      assert.equal(section.includes('https://social.example.org/'), !!linkedin);
    }
  }
});

test('Studio walkthrough matches both publishing paths and respects reduced motion', async () => {
  const readme = await readFile('README.md', 'utf8');
  for (const key of ['insert', 'order']) {
    const file = 'docs/studio-' + key + '.svg';
    assert.ok(readme.includes(file));
    const scene = await readFile(file, 'utf8');
    assert.match(scene, /prefers-reduced-motion:\s*no-preference/);
    assert.match(scene, /@keyframes/);
    assert.doesNotMatch(scene, /<script|<foreignObject/iu);
  }
  for (const { id, copy } of locales) {
    const t = JSON.parse(await readFile('showcase/locales/' + id + '.json', 'utf8'));
    assert.ok(copy.intro.includes('Studio') || copy.intro.includes('Studiu'), id);
    assert.ok(t.insert.includes('/') && t.order.includes('Casa Sol'), id);
    assert.ok(t.cloud.includes('Hobby') && t.cloud.includes('/designer/'), id);
  }
});
