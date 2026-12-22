import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, readFile, rm, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApi } from '../studio/api.ts';
import { languages } from '../studio/client/language.ts';
import { begin, record, step } from '../studio/client/site/history.ts';
import { appearanceSchema, type Site } from '../src/site/schema.ts';
import { loadSite, validateSite } from '../src/site/storage.ts';
import { defaults, resolveLocale, seoText, translation } from '../src/site/content.ts';
import { readLocales } from '../src/locales.ts';
import { page } from '../src/page.ts';
import { metadata } from '../src/meta.ts';
import { palettes, colors, contrast, original, themeCss } from '../src/site/theme.ts';
import { entryMetadata } from '../src/publishing/metadata.ts';
import { documentSchema, serialize, deserialize } from '../src/publishing/content.ts';

const locales = readLocales();
const fresh = () => defaults(locales);
test('every profile language has complete, independent Studio copy', () => {
  const ids = locales.map((l) => l.id).sort();
  assert.deepEqual(Object.keys(languages).sort(), ids);
  const keys = Object.keys(languages.en).sort();
  for (const [id, messages] of Object.entries(languages)) {
    assert.deepEqual(Object.keys(messages).sort(), keys, id);
    assert.ok(
      Object.values(messages).every((value) => value.trim().length > 0),
      id,
    );
  }
  const site = validateSite(fresh());
  for (const id of ids) {
    const locale = resolveLocale(site, id);
    const html = metadata(locale, locales);
    assert.equal(html.match(/hreflang=/g)?.length, ids.length + 1);
    assert.ok(html.includes('"inLanguage":"' + id + '"'));
    assert.ok(seoText(locale).title.includes(locale.copy.role));
    assert.equal(locale.rtl, ['fa', 'ar', 'he'].includes(id));
  }
});
test('the Studio persists a localized edit, rejects stale saves and keeps the previous revision', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'profolio-settings-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const api = createApi(dir, async () => {
    throw Error('unexpected build');
  });
  async function post(path: string, data: unknown = {}, type = 'application/json') {
    return (await api('/api/' + path, {
      headers: { 'content-type': type },
      async *[Symbol.asyncIterator]() {
        yield Buffer.isBuffer(data) ? data : Buffer.from(JSON.stringify(data));
      },
    })) as { site: Site; version: string };
  }
  const first = await post('settings');
  first.site.seo['pt-BR'].title = 'Portfólio pessoal';
  first.site.texts.en.role = 'UI engineer';
  first.site.theme.initial = 'light';
  first.site.theme.light.accent = '#142536';
  first.site.jobs[0].company = 'Company';
  first.site.jobs[0].values.en.title = 'Engineer';
  const saved = await post('site-save', first);
  assert.notEqual(saved.version, first.version);
  assert.deepEqual(await loadSite(dir), saved);
  await assert.rejects(post('site-save', first), /conflict/);
  const second = structuredClone(saved);
  second.site.name = 'Updated';
  await post('site-save', second);
  const backup = await readFile(join(dir, '.studio/history', saved.version + '.json'), 'utf8');
  assert.deepEqual(JSON.parse(backup), saved.site);
  assert.equal((await loadSite(dir)).site.name, 'Updated');
  assert.ok(!(await readdir(join(dir, 'content'))).some((f) => f.endsWith('.tmp')));
  await assert.rejects(post('resume', Buffer.from('broken'), 'application/pdf'));
  const next = await loadSite(dir);
  next.site.favicon = '/media/abc.webp';
  await assert.rejects(post('site-save', next), { code: 'ENOENT' });
});
test('all palettes have two complete scales and readable core text colors', () => {
  assert.equal(palettes.length, 8);
  assert.equal(colors.length, 27);
  for (const { name, dark, light } of palettes) {
    const theme = appearanceSchema.parse({ ...original, dark, light });
    const css = themeCss(theme);
    for (const mode of ['dark', 'light'] as const) {
      const values = theme[mode];
      for (const token of colors)
        assert.ok(css.includes('--' + token + ':' + values[token]), name + ' ' + token);
      for (const key of ['text', 'muted', 'dim', 'hot'] as const)
        assert.ok(contrast(values[key], values.bg, mode) >= 4.5, name + ' ' + mode + ' ' + key);
    }
  }
  assert.equal(contrast('#ffffff', '#000000', 'light'), 21);
  assert.equal(contrast('#ffffff00', '#000000', 'dark'), 1);
});
test('theme values, local media, languages and section order are validated', () => {
  for (const edit of [
    (site: Site) => {
      site.theme.dark.bg = 'red;}body{display:none}';
    },
    (site: Site) => {
      site.theme.dimensions.radius = 500;
    },
    (site: Site) => {
      site.icons.terminal = '/media/../private.webp';
    },
    (site: Site) => {
      site.seo.en.resume = 'javascript:void(0)';
    },
    (site: Site) => {
      delete site.texts.ar.role;
    },
    (site: Site) => {
      site.jobs[0].values = {};
    },
    (site: Site) => {
      site.sections[1] = site.sections[0];
    },
    (site: Site) => {
      site.jobs[0].end = '1999-01';
    },
  ]) {
    const site = fresh();
    edit(site);
    assert.throws(() => validateSite(site));
  }
});
test('the public renderer escapes edits and keeps localized SEO, section order and artwork in sync', () => {
  const site = fresh();
  site.name = 'Ada & Lin';
  site.jobs[0].company = '<script>test</script>';
  site.jobs[0].values.en.title = 'Custom job title';
  site.jobs[0].tech = ['HTML & CSS'];
  site.sections.reverse();
  site.hidden = ['stack', 'player', 'resume'];
  site.seo.en.title = 'A <title>';
  site.seo.en.description = 'Local description';
  site.seo.en.shareTitle = 'Share & read';
  site.seo.en.image = '/media/aa.webp';
  site.favicon = '/media/ab.webp';
  site.icons.terminal = '/media/ac.webp';
  const locale = resolveLocale(validateSite(site), 'en');
  const html = page({ locale, locales, shelf: { portfolio: [], blog: [] }, boot: '' });
  for (const value of [
    'Ada &amp; Lin',
    '&lt;script&gt;test&lt;/script&gt;',
    'Custom job title',
    'HTML &amp; CSS',
    '<title>A &lt;title&gt;</title>',
    'Local description',
    'Share &amp; read',
    '/media/aa.webp',
    '/media/ac.webp',
    '/favicon.ico',
  ])
    assert.ok(html.includes(value), value);
  assert.doesNotMatch(html, /class="demo"|id="tech"|\/cv\/en.pdf|\/mark.svg|<script>test/);
  assert.ok(html.indexOf('id="contact"') < html.indexOf('id="experience"'));
  assert.ok(!metadata(resolveLocale(site, 'pt-BR'), locales).includes('Local description'));
  assert.equal(translation({ fr: 'Bienvenue' }, 'ja'), 'Bienvenue');
});
test('published translations of entries have their own SEO and exclude drafts from alternate links', () => {
  const en = documentSchema.parse({
    kind: 'blog',
    locale: 'en',
    slug: 'preview',
    title: 'Example',
    date: '2026-11-14',
    status: 'published',
    cover: '',
    tags: [],
    description: 'Post',
    body: 'Hello',
    seoTitle: 'Search title',
    seoDescription: 'Search description',
  });
  const pt = { ...en, locale: 'pt-BR', seoTitle: 'Título para a busca' };
  const docs = [en, pt, { ...en, locale: 'ja', status: 'draft' as const }];
  assert.deepEqual(deserialize(serialize(en), en), en);
  const html = entryMetadata(resolveLocale(fresh(), 'en'), en, docs);
  assert.ok(html.includes('<title>Search title</title>'));
  assert.ok(html.includes('content="Search description"'));
  for (const id of ['en', 'pt-BR', 'x-default']) assert.ok(html.includes('hreflang="' + id + '"'));
  assert.doesNotMatch(html, /hreflang="ja"/);
  assert.match(entryMetadata(resolveLocale(fresh(), 'ja'), en, docs), /noindex,follow/);
});
test('rapid edits group by field, undo is reversible and a new change clears redo', () => {
  const start = begin(fresh());
  const typed = record(
    record(
      start,
      (s) => {
        s.name = 'A';
      },
      'name',
      100,
    ),
    (s) => {
      s.name = 'Ada';
    },
    'name',
    150,
  );
  assert.equal(typed.past.length, 1);
  const undone = step(typed, true);
  assert.equal(undone.current.name, start.current.name);
  assert.equal(step(undone, false).current.name, 'Ada');
  assert.equal(
    record(undone, (s) => {
      s.theme.initial = 'light';
    }).future.length,
    0,
  );
});
