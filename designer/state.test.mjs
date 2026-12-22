import assert from 'node:assert/strict';
import test from 'node:test';
import { parse } from 'parse5';
import { defaults, languages, labels, themes, normalize, readImage } from './state.js';
import { renderSite } from './render.js';
import { backup } from './publish.js';

const pixel =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2ZkAAAAASUVORK5CYII=';

test('each new draft is independent and keeps its content after a JSON backup round trip', async () => {
  const draft = defaults();
  draft.lang = 'pt-BR';
  draft.labels = labels(draft.lang);
  draft.name = 'Portfólio 🌎';
  draft.image = pixel;
  draft.projects[0].title = 'Olá';
  draft.projects[0].url = 'https://example.org/projeto?tema=azul&cor=verde';
  draft.skills.push('日本語');
  const original = defaults();
  assert.equal(original.name, 'Profolio Kit');
  assert.equal(original.email, '');
  assert.notEqual(original.projects[0].title, 'Olá');
  assert.ok(!original.skills.includes('日本語'));
  const reloaded = normalize(JSON.parse(await backup(draft).text()));
  assert.deepEqual(reloaded, draft);
  assert.equal(reloaded.labels.projects, 'Projetos');
  reloaded.labels.projects = '';
  assert.equal(labels('pt-BR').projects, 'Projetos');
});

test('empty text, missing optional fields, empty projects and blank links are safe while editing', () => {
  const draft = {
    ...defaults(),
    name: '',
    role: '',
    bio: '',
    skills: [],
    projects: [{ title: '', description: '', url: '' }],
  };
  delete draft.email;
  delete draft.image;
  const normalized = normalize(draft);
  assert.equal(normalized.image, '');
  assert.equal(normalized.email, '');
  assert.equal(normalized.projects[0].image, '');
  assert.deepEqual(normalize({ ...draft, projects: [] }).projects, []);
});

test('malformed JSON records, unknown keys and unsupported values are rejected', () => {
  const draft = defaults();
  for (const input of [
    null,
    false,
    'string',
    [],
    {},
    { ...draft, ...JSON.parse('{"__proto__":{"lang":"x"}}') },
  ]) {
    assert.throws(() => normalize(input), TypeError);
  }
  for (const fields of [
    { lang: 'constructor' },
    { lang: ['en'] },
    { theme: 'missing' },
    { theme: 'toString' },
    { accent: '#f00' },
    { accent: '#123456;display:none' },
    { email: 'abc' },
    { email: 'user@example.org?subject=x' },
    { email: 'user@example.org\r\ncc:private@example.org' },
    { name: 'a'.repeat(101) },
    { role: '\u0000' },
    { bio: 'b'.repeat(1201) },
    { skills: Array(33).fill('x') },
    { skills: [{}] },
    { labels: { ...draft.labels, skills: null } },
    { projects: Array(13).fill(draft.projects[0]) },
    { projects: [null] },
    { projects: [{ ...draft.projects[0], admin: true }] },
  ])
    assert.throws(
      () => normalize({ ...draft, ...fields }),
      TypeError,
      JSON.stringify(fields).slice(0, 120),
    );
});

test('project links must be absolute HTTPS links without credentials', () => {
  const draft = defaults();
  const first = draft.projects[0];
  const withLink = (url) => normalize({ ...draft, projects: [{ ...first, url }] }).projects[0].url;
  assert.equal(withLink('https://EXAMPLE.ORG'), 'https://example.org/');
  for (const url of [
    'javascript:alert(1)',
    'http://example.org',
    '//example.org',
    'data:text/html,x',
    'https://x:y@example.org',
    'https:///',
    'https://a b',
    'https://example.org/' + 'ø'.repeat(400),
  ]) {
    assert.throws(() => withLink(url), TypeError);
  }
});

test('image imports enforce format, signature, individual and total size limits', async () => {
  const draft = defaults();
  for (const image of [
    'https://example.org/a.png',
    'data:image/svg+xml;base64,PHN2Zy8+',
    pixel.replace('png', 'jpeg'),
    'data:image/png;base64,' + 'a'.repeat(64),
    pixel + 'a'.repeat(3 * 1024 * 1024),
  ]) {
    assert.throws(() => normalize({ ...draft, image }), TypeError);
  }
  const image = pixel.slice(0, pixel.indexOf(',') + 33) + 'A'.repeat(2 * 1024 * 1024);
  assert.throws(
    () => normalize({ ...draft, projects: Array(6).fill({ ...draft.projects[0], image }) }),
    /in total/,
  );
  await assert.rejects(readImage(new Blob(['<svg/>'], { type: 'image/png' })), TypeError);
});

// Parse actual HTML so a harmless HTTPS link is distinct from a fetched asset.
function inspect(html) {
  const tags = [];
  function visit(node) {
    if (node.tagName) {
      const attrs = Object.fromEntries(node.attrs.map(({ name, value }) => [name, value]));
      tags.push({
        tag: node.tagName,
        attrs,
        text: node.childNodes.map((child) => child.value ?? '').join(''),
      });
      assert.ok(
        !['script', 'iframe', 'embed', 'object', 'base', 'link', 'form'].includes(node.tagName),
        node.tagName,
      );
      for (const [name, value] of Object.entries(attrs)) {
        assert.doesNotMatch(name, /^(?:on.*|srcset|poster|srcdoc|ping)$/i);
        if (name === 'src') assert.match(value, /^data:image\/(webp|png|jpeg);base64,/);
        if (name === 'href')
          assert.match(value, node.tagName === 'a' ? /^(?:#|mailto:|https:\/\/)/ : /^#/);
      }
    }
    node.childNodes?.forEach(visit);
  }
  visit(parse(html));
  assert.doesNotMatch(html, /@import\b|url\(\s*["']?(?:https?:|\/\/)/i);
  return tags;
}

test('all 240 locale and theme pairs render localized self-contained pages', () => {
  const locales = Object.keys(languages);
  assert.equal(locales.length, 30);
  assert.equal(new Set(themes).size, 8);
  for (const lang of locales) {
    const variants = new Set();
    for (const theme of themes) {
      const draft = normalize({
        ...defaults(),
        lang,
        theme,
        labels: labels(lang),
        email: 'contact@example.org',
      });
      const html = renderSite(draft);
      const tags = inspect(html);
      const root = tags.find((node) => node.tag === 'html');
      assert.equal(root.attrs.lang, lang);
      assert.equal(root.attrs.dir, ['ar', 'fa', 'he'].includes(lang) ? 'rtl' : 'ltr');
      assert.deepEqual(
        tags.filter((node) => node.tag === 'h1').map((node) => node.text),
        [draft.name],
      );
      assert.deepEqual(
        tags
          .filter((node) => node.tag === 'h2')
          .map((node) => node.text)
          .sort(),
        Object.values(draft.labels).sort(),
      );
      variants.add(html);
    }
    assert.equal(variants.size, 8, lang);
  }
});

test('imported markup remains literal in headings, title, metadata and project cards', () => {
  const input = `</title><img src="https://x.test" onerror='bad()'>&`;
  const draft = normalize({
    ...defaults(),
    name: input,
    role: input,
    bio: input,
    image: pixel,
    skills: [input],
    projects: [{ title: input, description: input, url: '', image: pixel }],
    labels: { projects: input, skills: input, contact: input },
    email: 'contact@example.org',
  });
  const tags = inspect(renderSite(draft));
  assert.equal(tags.find((node) => node.tag === 'title').text, input + ' — ' + input);
  assert.equal(tags.find((node) => node.attrs.name === 'description').attrs.content, input);
  for (const tag of ['h1', 'h2', 'h3', 'li', 'p']) {
    assert.ok(
      tags.some((node) => node.tag === tag && node.text === input),
      tag,
    );
  }
  assert.deepEqual(
    tags.filter((node) => node.tag === 'img').map((node) => node.attrs.src),
    [pixel, pixel],
  );
});

test('old backups receive the original layout and new layout settings survive import', async () => {
  const { hero, grid, motion, skillsFirst, ...legacy } = defaults();
  assert.deepEqual(
    { hero, grid, motion, skillsFirst },
    { hero: 'auto', grid: 'auto', motion: true, skillsFirst: false },
  );
  assert.deepEqual(normalize(legacy), defaults());
  for (const hero of ['auto', 'split', 'reverse', 'center', 'banner', 'text', 'poster']) {
    for (const grid of ['auto', 'cards', 'list', 'mosaic', 'stack', 'compact', 'gallery']) {
      const draft = { ...legacy, hero, grid, motion: false, skillsFirst: true };
      assert.deepEqual(normalize(JSON.parse(await backup(draft).text())), draft);
    }
  }
  for (const invalid of [
    { hero: null },
    { hero: 'gallery' },
    { grid: 'poster' },
    { grid: ['cards'] },
    { motion: 0 },
    { skillsFirst: 'false' },
  ]) {
    assert.throws(() => normalize({ ...legacy, ...invalid }), TypeError);
  }
});
