import { loadSite } from '../src/site/storage.ts';
import { resolveLocale } from '../src/site/content.ts';
import { readLocales } from '../src/locales.ts';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import {
  entryPath,
  readEntries,
  selectEntries,
  type DocumentEntry,
} from '../src/publishing/content.ts';
import { renderMdx, splitBlocks } from '../src/publishing/mdx.ts';
import { entryMetadata } from '../src/publishing/metadata.ts';

const sample: DocumentEntry = {
  title: 'Demo',
  slug: 'demo',
  kind: 'portfolio',
  locale: 'en',
  body: 'A paragraph.',
  description: 'Example',
  cover: '',
  tags: [],
  date: '2026-02-01',
  status: 'sample',
  url: '',
  repository: '',
};

test('published entries replace examples per collection and prefer the requested language', () => {
  const article = { ...sample, kind: 'blog' as const };
  const ready = { ...sample, status: 'published' as const, slug: 'real' };
  const translated = { ...ready, locale: 'pt-BR' };
  const draft = { ...ready, slug: 'later', status: 'draft' as const };
  const entries = [draft, article, sample, ready, translated];
  assert.deepEqual(selectEntries(entries, 'en', 'blog'), [article]);
  assert.deepEqual(selectEntries(entries, 'pt-BR', 'portfolio'), [translated]);
  assert.deepEqual(selectEntries(entries, 'ja', 'portfolio'), [ready]);
  assert.deepEqual(selectEntries([draft], 'en', 'portfolio'), []);
});
test('MDX blocks preserve internal blank lines, render components and escape code', async () => {
  const blocks = [
    '## A section',
    '<Callout>\n\n**Details**\n\n</Callout>',
    '```ts\nconst a = "<script>"\n\nconsole.log(a)\n```',
    '<ButtonLab />',
    '<MotionLab />',
    '<GridLab />',
  ];
  const body = blocks.join('\n\n');
  assert.deepEqual(splitBlocks(body), blocks);
  const html = await renderMdx(body);
  assert.match(html, /class="hljs"/);
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /<strong>Details<\/strong>/);
  assert.equal(html.match(/data-lab=/g)?.length, 3);
});
test('MDX rejects unknown JSX, expressions, imports, unsafe links and duplicate page titles', async () => {
  for (const mdx of [
    '# Title',
    '<div />',
    '<Foo />',
    '<GridLab id="unsafe" />',
    '{1 + 2}',
    'export const name = "demo"',
    '[x](javascript:example)',
    '![bad](data:text/html,abc)',
  ]) {
    await assert.rejects(renderMdx(mdx), /MDX ·/, mdx);
  }
});
test('only canonical published entries have structured data', () => {
  const locales = readLocales();
  const english = locales.find((l) => l.id === 'en')!;
  const french = locales.find((l) => l.id === 'fr')!;
  const ready = { ...sample, title: '</script><script>', status: 'published' as const };
  assert.match(entryMetadata(english, sample), /noindex/);
  assert.match(entryMetadata(french, ready), /noindex/);
  const metadata = entryMetadata(english, ready);
  assert.match(metadata, /CreativeWork/);
  assert.doesNotMatch(metadata, /<\/script><script>/);
  assert.match(entryMetadata(english, { ...ready, kind: 'blog' }), /BlogPosting/);
});
test('each reader route has its own title, page and locale-aware indexing policy', async () => {
  const docs = await readEntries();
  const { site } = await loadSite();
  for (const locale of readLocales().map((l) => resolveLocale(site, l.id)))
    for (const kind of ['portfolio', 'blog'] as const) {
      for (const doc of selectEntries(docs, locale.id, kind)) {
        const html = readFileSync('dist' + entryPath(locale.id, doc) + 'index.html', 'utf8');
        assert.equal(html.match(/<h1\b/g)?.length, 1);
        assert.ok(html.includes(entryMetadata(locale, doc, docs)));
        assert.match(html, /class="prose measure"/);
        assert.match(html, /src="\/reader\.js"/);
      }
    }
});
test('the static release contains neither authoring routes nor draft sources or preview fixtures', () => {
  const entries = readdirSync('dist', { recursive: true, encoding: 'utf8' });
  for (const name of entries) {
    assert.doesNotMatch(
      name,
      /^(?:\.studio|studio|api|site(?:\/|\.css|\.json|$)|settings\.js|fixture|review-)|\.mdx$|\.zip$/i,
    );
    if (/\.(html|js)$/.test(name))
      assert.doesNotMatch(
        readFileSync('dist/' + name, 'utf8'),
        /\/api\/(?:remove|restore|save|site-save|settings)|\/studio\.js|\/fixture\.js/,
      );
  }
});

test('MDX callouts use note semantics inside the article', async () => {
  const html = await renderMdx('<Callout>Check your preview.</Callout>');
  assert.match(html, /role="note"/);
  assert.doesNotMatch(html, /<aside|role="complementary"/);
});
