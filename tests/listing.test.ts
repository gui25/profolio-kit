import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { readLocales } from '../src/locales.ts';
import { defaults, resolveLocale } from '../src/site/content.ts';
import { loadSite, validateSite } from '../src/site/storage.ts';
import { page } from '../src/page.ts';
import { readEntries, selectEntries, type DocumentEntry } from '../src/publishing/content.ts';
import { availableCollections, listingPath } from '../src/publishing/listing.ts';
import { origin } from '../src/meta.ts';

const locales = readLocales();

test('three visible previews lead to all entries and print retains the full history', () => {
  const site = defaults(locales);
  const entries = (kind: DocumentEntry['kind']) =>
    Array.from(
      { length: 6 },
      (_, index): DocumentEntry => ({
        kind,
        locale: 'pt-BR',
        slug: 'item-' + index,
        title: 'Item ' + index,
        description: 'About this item',
        date: '2026-01-01',
        status: 'published',
        tags: ['A & B', 'CSS'],
        cover: '',
        url: '',
        repository: '',
        body: 'Text',
      }),
    );
  const shelf = { blog: entries('blog'), portfolio: entries('portfolio') };
  site.jobs = Array.from({ length: 6 }, (_, i) => ({
    ...site.jobs[0],
    company: 'Company ' + i,
    rowId: 'item-' + i,
  }));
  const locale = resolveLocale(site, 'pt-BR');
  const context = { locale, locales, shelf, boot: '' };
  const home = page(context);
  assert.equal(home.match(/class="browse"/g)?.length, 3);
  assert.equal(home.match(/class="position"/g)?.length, 6);
  assert.equal(home.match(/data-print-only/g)?.length, 3);
  assert.equal(home.match(/class="story"/g)?.length, 6);
  assert.ok(!home.includes('item-3/'));
  for (const collection of availableCollections(site, shelf)) {
    const full = page({ ...context, collection });
    assert.equal(full.match(/data-tags=/g)?.length, 6);
    assert.doesNotMatch(full, /data-print-only|data-dialog="source"|class="browse"/);
    assert.match(full, /"numberOfItems":6/);
    assert.ok(full.includes(collection === 'experience' ? 'Company 5' : 'item-5/'));
  }
  site.hidden = ['blog', 'experience'];
  assert.deepEqual(availableCollections(site, shelf), ['portfolio']);
  assert.doesNotMatch(page(context), /href="\/pt-BR\/(?:blog|experience)\/"/);
  assert.deepEqual(availableCollections(site, { blog: [], portfolio: [] }), []);
});

test('listings localize headings, alternates, header links, metadata and counts', async () => {
  const { site } = await loadSite();
  const docs = await readEntries();
  for (const { id } of locales) {
    const shelf = {
      blog: selectEntries(docs, id, 'blog'),
      portfolio: selectEntries(docs, id, 'portfolio'),
    };
    const home = await readFile('dist/' + id + '/index.html', 'utf8');
    for (const section of availableCollections(site, shelf)) {
      const path = listingPath(id, section);
      assert.ok(home.includes('href="' + path + '"'));
      const html = await readFile('dist' + path + 'index.html', 'utf8');
      assert.equal(html.match(/<h1\b/g)?.length, 1);
      const landmarks = Array.from(
        html.split('<dialog')[0].matchAll(/<nav\b[^>]*aria-label="([^"]+)"/g),
        (match) => match[1],
      );
      assert.equal(landmarks.length, availableCollections(site, shelf).length > 1 ? 2 : 1);
      assert.equal(new Set(landmarks).size, landmarks.length, path);

      assert.ok(html.includes('<link rel="canonical" href="' + origin + path + '">'));
      assert.ok(html.includes('href="/' + id + '/#' + section + '"'));
      assert.equal(
        html.match(/data-tags=/g)?.length,
        section === 'experience' ? site.jobs.length : shelf[section].length,
      );
      assert.doesNotMatch(html, /undefined|src="\/(?:workshop|reader)\.js"/);
      const ids = Array.from(html.matchAll(/\sid="([^"]+)"/g), (m) => m[1]);
      assert.equal(new Set(ids).size, ids.length);
      for (const other of locales) {
        const target = listingPath(other.id, section);
        assert.ok(html.includes('hreflang="' + other.id + '" href="' + target + '"'));
        assert.ok(html.includes('hreflang="' + other.id + '" href="' + origin + target + '"'));
      }
    }
  }
});

test('upgrading an existing custom profile keeps its labels and its own job count', () => {
  const existing = defaults(locales);
  existing.jobs = existing.jobs.slice(0, 1);
  delete existing.texts.en.viewMore;
  existing.texts['pt-BR'].viewMore = 'Explorar tudo';
  const site = validateSite(existing);
  assert.equal(site.texts.en.viewMore, 'View more');
  assert.equal(site.texts['pt-BR'].viewMore, 'Explorar tudo');
  assert.equal(site.jobs.length, 1);
});
