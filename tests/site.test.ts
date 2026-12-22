import { readLocales } from '../src/locales.ts';
import { readFileSync, existsSync, statSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parse, parseFragment, type DefaultTreeAdapterMap as DOM } from 'parse5';
import { isStarter, type Locale } from '../src/profile.ts';
import { loadSite } from '../src/site/storage.ts';
import { resolveLocale } from '../src/site/content.ts';
import { readEntries, entryPath } from '../src/publishing/content.ts';
import { metadata, origin } from '../src/meta.ts';

function elements(root: DOM['node']): DOM['element'][] {
  const nodes: DOM['element'][] = 'tagName' in root ? [root] : [];
  if ('childNodes' in root) for (const child of root.childNodes) nodes.push(...elements(child));
  return nodes;
}

function text(node: DOM['node']): string {
  if ('value' in node) return node.value;
  return 'childNodes' in node ? node.childNodes.map(text).join('') : '';
}

const attr = (node: DOM['element'], key: string) => node.attrs.find((a) => a.name === key)?.value;
const { site } = await loadSite();
const all = readLocales().map((locale) => resolveLocale(site, locale.id));
const docs = await readEntries();
const alternates = new Map(all.map(({ id }) => [id, `${origin}/${id}/`]));
alternates.set('x-default', origin + '/');

function checkMetadata(nodes: DOM['element'][], locale: Locale) {
  const { id, copy } = locale;
  const current = locale.site ?? site;
  const starter = isStarter(current);
  const tag = (name: string) => nodes.filter((el) => el.tagName === name);
  const meta = (key: string) => {
    const matches = tag('meta').filter(
      (el) => attr(el, 'name') === key || attr(el, 'property') === key,
    );
    assert.equal(matches.length, 1, key);
    return attr(matches[0], 'content');
  };
  const seo = current.seo[id];
  const title = seo.title.trim() || `${current.name} — ${copy.role}`;
  assert.equal(tag('title').length, 1);
  assert.equal(text(tag('title')[0]), title);
  const description = meta('description');
  assert.ok(description);
  if (seo.description.trim()) assert.equal(description, seo.description.trim());
  else if (starter) assert.equal(description, copy.intro);
  else {
    assert.ok(description.includes(copy.role) && description.includes(copy.location));
    for (const item of current.stack.slice(0, 3)) assert.ok(description.includes(item.label));
  }
  assert.equal(meta('og:title'), seo.shareTitle.trim() || title);
  assert.equal(meta('og:description'), seo.shareDescription.trim() || description);
  assert.equal(meta('og:type'), starter ? 'website' : 'profile');
  assert.equal(meta('og:image'), origin + (seo.image || '/share.png'));
  if (seo.image) assert.equal(meta('og:image:type'), 'image/webp');
  else {
    assert.equal(meta('og:image:width'), '1200');
    assert.equal(meta('og:image:height'), '630');
  }
  assert.equal(meta('twitter:card'), 'summary_large_image');
  assert.equal(meta('twitter:image'), meta('og:image'));

  const canonical = `${origin}/${id}/`;
  const links = tag('link');
  const canonicalLinks = links.filter((el) => attr(el, 'rel') === 'canonical');
  assert.deepEqual(
    canonicalLinks.map((el) => attr(el, 'href')),
    [canonical],
  );
  assert.equal(meta('og:url'), canonical);
  const translations = links.filter(
    (el) => attr(el, 'rel') === 'alternate' && attr(el, 'hreflang'),
  );
  assert.equal(translations.length, alternates.size);
  assert.deepEqual(
    new Map(translations.map((el) => [attr(el, 'hreflang'), attr(el, 'href')])),
    alternates,
  );

  const data = tag('script').filter((el) => attr(el, 'type') === 'application/ld+json');
  assert.equal(data.length, 1);
  const page = JSON.parse(text(data[0]));
  assert.equal(page['@context'], 'https://schema.org');
  assert.equal(page['@type'], starter ? 'WebPage' : 'ProfilePage');
  assert.equal(page.inLanguage, id);
  assert.equal(page.url, canonical);
  assert.equal(page.name, title);
  assert.equal(page.description, description);
  if (starter) {
    const template = page.mainEntity;
    assert.equal(template['@type'], 'SoftwareSourceCode');
    assert.equal(template.name, 'Profolio Kit');
    assert.equal(template['@id'], origin + '/#template');
    assert.equal(template.inLanguage, id);
    assert.equal(template.description, copy.intro);
    assert.equal(template.worksFor, undefined);
    return;
  }
  const person = page.mainEntity;
  assert.equal(person['@type'], 'Person');
  assert.equal(person['@id'], origin + '/#person');
  assert.equal(person.name, current.name);
  assert.equal(person.jobTitle, copy.role);
  assert.equal(person.description, copy.intro);
  assert.equal(
    person.worksFor?.name,
    current.jobs.find((job) => job.start && job.end === null)?.company,
  );
  assert.deepEqual(person.sameAs, current.linkedin ? [current.linkedin] : []);
  assert.deepEqual(
    person.knowsLanguage,
    current.languages.map((l) => l.tag),
  );
}

test('metadata preserves localized text without turning it into executable markup', () => {
  const sample = all[0];
  const payload = '"</title></script><script>unexpected()</script>&';
  const locale = { ...sample, copy: { ...sample.copy, role: payload, intro: payload } };
  const nodes = elements(parseFragment(metadata(locale, all)));
  assert.equal(nodes.filter((el) => el.tagName === 'script').length, 1);
  checkMetadata(nodes, locale);
});

test('a personalized portfolio still identifies a person and the current employer', () => {
  const personalized = structuredClone(site);
  personalized.name = 'Test Owner';
  personalized.texts.en.role = 'Design lead';
  personalized.texts.en.intro = 'I design software.';
  personalized.seo.en.title = '';
  personalized.seo.en.description = '';
  personalized.jobs = [
    {
      company: 'Test Company',
      start: '2026-02',
      end: null,
      tech: [],
      values: { en: { title: 'Lead', summary: 'Product', details: [] } },
    },
  ];
  const locale = resolveLocale(personalized, 'en');
  checkMetadata(elements(parseFragment(metadata(locale, all))), locale);
});

test('the root contains complete server-rendered English content', () => {
  assert.deepEqual(readFileSync('dist/index.html'), readFileSync('dist/en/index.html'));
});

test('the sitemap lists every canonical page exactly once', () => {
  const xml = readFileSync('dist/sitemap.xml', 'utf8');
  const locations = Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/gu), (match) => match[1]);
  const pages = all.map(({ id }) => origin + '/' + id + '/');
  for (const { id } of all) {
    if (!site.hidden.includes('experience') && site.jobs.length && !isStarter(site))
      pages.push(origin + '/' + id + '/experience/');
    for (const kind of ['blog', 'portfolio'] as const)
      if (
        !site.hidden.includes(kind) &&
        docs.some((d) => d.kind === kind && d.status === 'published')
      )
        pages.push(origin + '/' + id + '/' + kind + '/');
  }
  for (const doc of docs)
    if (doc.status === 'published') pages.push(origin + entryPath(doc.locale, doc));
  assert.deepEqual(locations.sort(), pages.sort());
});

test('the sharing image is a 1200 × 630 PNG', () => {
  const image = readFileSync('dist/share.png');
  assert.equal(image.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(image.readUInt32BE(16), 1200);
  assert.equal(image.readUInt32BE(20), 630);
});

test('client code and styles stay within their transfer budgets before compression', () => {
  for (const [file, limit] of [
    ['app.js', 35000],
    ['style.css', 42000],
  ] as const) {
    assert.ok(statSync('dist/' + file).size < limit, file);
  }
});

for (const locale of all) {
  const { id, rtl } = locale;
  test(
    id + ' has valid internal destinations, metadata, accessible controls and a matching résumé',
    () => {
      const html = readFileSync('dist/' + id + '/index.html', 'utf8');
      const nodes = elements(parse(html, { onParseError: (e) => assert.fail(e.code) }));
      const tag = (name: string) => nodes.filter((el) => el.tagName === name);
      const ids = nodes.flatMap((n) => attr(n, 'id') ?? []);
      assert.equal(ids.length, new Set(ids).size, 'IDs must be unique');
      assert.equal(tag('h1').length, 1);
      assert.equal(
        text(tag('h1')[0]).replace(/\s+/gu, ' ').trim(),
        site.name.replace(/\s+/gu, ' '),
      );
      assert.equal(tag('html').length, 1);
      assert.equal(attr(tag('html')[0], 'dir'), rtl ? 'rtl' : 'ltr');
      assert.equal(attr(tag('html')[0], 'lang'), id);
      checkMetadata(nodes, locale);
      assert.equal(
        tag('article').length,
        site.hidden.includes('experience') ? 0 : site.jobs.length,
      );
      assert.ok(!html.includes('undefined') && !html.includes('tel:'));
      for (const node of nodes) {
        const target = attr(node, 'href') ?? attr(node, 'src');
        for (const key of ['aria-labelledby', 'data-dialog']) {
          const pointer = attr(node, key);
          if (pointer) assert.ok(ids.includes(pointer), pointer);
        }
        if (!target) continue;
        if (target.startsWith('#')) {
          assert.ok(ids.includes(target.slice(1)), target);
          continue;
        }
        const url = new URL(target, origin);
        if (url.origin === origin) {
          const path = url.pathname;
          assert.ok(existsSync('dist' + path + (path.endsWith('/') ? 'index.html' : '')), target);
        } else {
          const remoteCover =
            node.tagName === 'img' &&
            docs.some((doc) => doc.cover === target && doc.status !== 'draft');
          assert.ok(
            remoteCover ||
              [site.linkedin, 'mailto:' + site.email, site.seo[id].resume].includes(target),
            target,
          );
        }
      }
      assert.ok(tag('button').every((b) => attr(b, 'aria-label')));
      const cvs = tag('a').filter((a) => attr(a, 'download'));
      const print = tag('button').filter((b) => attr(b, 'data-print') !== undefined);
      if (site.hidden.includes('resume')) assert.equal(cvs.length + print.length, 0);
      else if (site.seo[id].resume)
        assert.ok(cvs.length && cvs.every((a) => attr(a, 'href') === site.seo[id].resume));
      else assert.ok(print.length && !cvs.length);
    },
  );
}
