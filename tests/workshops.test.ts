import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { loadSite } from '../src/site/storage.ts';
import { readLocales } from '../src/locales.ts';
import {
  readEntries,
  selectEntries,
  entryPath,
  type DocumentEntry,
} from '../src/publishing/content.ts';
import { colors, original, palettes, themeCss } from '../src/site/theme.ts';
import { groups, parseTheme } from '../src/site/theme-tools.ts';
import { assemblyDuration, timeline } from '../src/visual/assembly.ts';
import { isGuide, present } from '../src/workshops/catalog.ts';
import summaries from '../src/workshops/summaries.json' with { type: 'json' };

test('guide slugs never activate controls on drafts, published work or another collection', () => {
  for (const status of ['draft', 'published', 'sample'] as const) {
    assert.equal(isGuide({ kind: 'portfolio', slug: 'themes', status }), status === 'sample');
    assert.equal(isGuide({ kind: 'blog', slug: 'themes', status }), false);
    assert.equal(isGuide({ kind: 'blog', slug: 'constructor', status }), false);
  }
});

test('every bundled exercise has a localized card without relabelling its MDX', () => {
  const base: DocumentEntry = {
    kind: 'portfolio',
    slug: 'themes',
    locale: 'en',
    title: 'Themes',
    body: 'An English article',
    description: 'Try it',
    date: '2026-01-01',
    status: 'sample',
    tags: [],
    cover: '',
    repository: '',
    url: '',
  };
  const locales = readLocales()
    .map((l) => l.id)
    .filter((id) => !['en', 'pt-BR'].includes(id));
  assert.deepEqual(Object.keys(summaries).sort(), locales.toSorted());
  for (const id of locales) {
    const entries = summaries[id as keyof typeof summaries];
    assert.equal(Object.keys(entries).length, 6);
    for (const [slug, [title, description]] of Object.entries(entries)) {
      const example: DocumentEntry = {
        ...base,
        kind: ['themes', 'studio', 'i18n'].includes(slug) ? 'portfolio' : 'blog',
        slug,
      };
      const card = present(example, id);
      assert.equal(card.title, title);
      assert.equal(card.description, description);
      assert.equal(card.headingLocale, id);
      assert.equal(card.locale, 'en');
      assert.equal(card.body, example.body);
      const translated = { ...example, locale: id, title: 'Custom' };
      assert.strictEqual(present(translated, id), translated);
      const published = { ...example, status: 'published' as const };
      assert.strictEqual(present(published, id), published);
    }
  }
});

test('guide controls are isolated from profiles and published reader routes in every language', async () => {
  const docs = await readEntries();
  const { site } = await loadSite();
  const available = (entry: DocumentEntry) =>
    isGuide(entry) &&
    !site.hidden.includes(entry.kind) &&
    (entry.slug !== 'motion' || !site.hidden.includes('player'));
  for (const { id } of readLocales()) {
    const profile = await readFile('dist/' + id + '/index.html', 'utf8');
    assert.doesNotMatch(profile, /\/workshop\.(css|js)/);
    const shelf = [...selectEntries(docs, id, 'portfolio'), ...selectEntries(docs, id, 'blog')];
    for (const entry of shelf) {
      const html = await readFile('dist' + entryPath(id, entry) + 'index.html', 'utf8');
      assert.equal(html.includes('src="/workshop.js"'), available(entry));
      assert.equal(html.includes('href="/workshop.css"'), available(entry));
      if (!available(entry)) continue;
      assert.ok(html.includes('data-guide="' + entry.slug + '"'));
      assert.ok(html.includes('class="prose measure" lang="' + entry.locale + '"'));
      const ids = Array.from(html.matchAll(/\sid="([^"]+)"/g), (m) => m[1]);
      assert.equal(new Set(ids).size, ids.length, entry.slug + ' has duplicate IDs');
      for (const item of shelf.filter(available)) {
        if (item !== entry) assert.ok(html.includes('href="' + entryPath(id, item) + '"'));
      }
      if (entry.slug === 'themes') {
        assert.equal(html.match(/data-palette="/g)?.length, palettes.length);
        for (const key of colors) assert.ok(html.includes('value="' + key + '"'));
      }
      if (entry.slug === 'motion') assert.match(html, /id="source"/);
      if (entry.slug === 'button') assert.match(html, /data-copy="npm run studio"/);
    }
  }
});

test('Studio and the public theme editor share a complete, validated JSON contract', () => {
  const keys = groups.flatMap(([, items]) => items.map(([token]) => token));
  assert.deepEqual(keys.toSorted(), colors.toSorted());
  for (const palette of palettes) {
    const value = { ...original, dark: palette.dark, light: palette.light };
    const output = parseTheme(JSON.parse(JSON.stringify(value)));
    assert.deepEqual(output, value);
    assert.equal(themeCss(output), themeCss(value));
    assert.notEqual(output.dark, palette.dark);
  }
  assert.throws(() =>
    parseTheme({ ...original, dark: { ...original.dark, bg: '#fff;display:none' } }),
  );
  assert.throws(() =>
    parseTheme({ ...original, dimensions: { ...original.dimensions, width: 200 } }),
  );
  assert.throws(() => parseTheme({}));
});

test('the animation inspector uses the same time scale as the live player', () => {
  assert.equal(assemblyDuration, 2760);
  for (const [delay, duration] of Object.values(timeline)) {
    assert.ok(delay >= 0 && duration > 0 && delay + duration <= assemblyDuration);
  }
  const [start, time] = timeline['.play-slot'];
  assert.equal(start + time / 2, 1640);
});
