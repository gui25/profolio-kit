import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readEntries } from '../src/publishing/content.ts';
import { renderMdx } from '../src/publishing/mdx.ts';
import { parse, joinBlocks, paragraph, safeTarget } from '../sync/rich.js';
import { symbols, symbolFor, projectLink, articleLink } from '../sync/native.js';
import { normalize, publicContent, defaults } from './state.js';
import { normalize as oneClick } from '../one-click/designer/state.js';

test('Studio preserves the public sources, including nested components, code and GFM tables', async () => {
  for (const entry of await readEntries()) {
    if (entry.status === 'draft') continue;
    const blocks = parse(entry.body);
    assert.equal(joinBlocks(blocks), entry.body);
    for (const block of blocks) {
      if (block.raw.startsWith('<Callout>')) assert.equal(block.node.name, 'Callout');
      if (block.raw.startsWith('<MotionLab')) assert.equal(block.node.name, 'MotionLab');
      if (block.raw.startsWith('|')) assert.equal(block.node.type, 'table');
      if (block.raw.startsWith('```')) assert.equal(block.node.type, 'code');
    }
  }
  const body = joinBlocks([
    { node: paragraph('Literal <script> & {value}') },
    { node: { type: 'code', lang: 'js', value: 'let x = 1;\n\nconsole.log(x);' } },
    {
      node: {
        type: 'mdxJsxFlowElement',
        name: 'Callout',
        attributes: [],
        children: [paragraph('Hello')],
      },
    },
    ...parse('<GridLab />\n\n<ButtonLab />\n\n<MotionLab />'),
  ]);
  const html = await renderMdx(body);
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /class="callout"/);
  assert.equal((html.match(/data-lab=/g) || []).length, 3);
  assert.equal(parse(body).length, 6);
  assert.equal(parse('**plain**', true)[0].node.children[0].value, '**plain**');
});

test('Only allowed links and images are rendered and document attachments follow their source', () => {
  for (const url of [
    'javascript:alert(1)',
    'data:text/html,foo',
    '//example.org',
    'https://user@example.org',
    '/\\example.org',
    'https://host/a\nb',
  ])
    assert.equal(safeTarget(url), false, url);
  assert.equal(safeTarget('/media/pic.webp', true), true);
  assert.equal(safeTarget('https://example.org/'), true);
  const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB';
  const key = '/media/studio-11111111-1111-1111-1111-111111111111.webp';
  const media = { [key]: image };
  const post = {
    lang: 'en',
    title: 'Test',
    date: '2026-12-22',
    slug: 'hello',
    body: '![alt](' + key + ')',
    mdx: true,
    media,
    draft: true,
    page: 'hello',
  };
  const data = { ...defaults(), posts: [post] };
  Object.assign(data.projects[0], { mdx: true, body: '## Hello', page: 'studio', media });
  const live = publicContent(data);
  assert.deepEqual(live.posts, []);
  assert.ok(!JSON.stringify(live).includes(image));
  assert.equal(live.projects[0].body, '## Hello');
  assert.equal(normalize(data).posts[0].media[key], image);
  assert.deepEqual(oneClick(data), normalize(data));
  assert.equal(projectLink(live.projects[0], 'en'), '/en/portfolio/studio/');
  assert.equal(articleLink(post), '/en/blog/hello/');
  assert.equal(articleLink({ ...post, page: undefined }), '/en/blog/?post=hello');
  for (const change of [
    { page: '../page' },
    { mdx: 1 },
    { media: { bad: image } },
    { media: { [key]: 'data:text/html,<script>' } },
  ])
    assert.throws(() => normalize({ ...data, posts: [{ ...post, ...change }] }));
  assert.deepEqual(normalize(defaults()), defaults());
});

test('Named skills retain custom icons in synced and published data, including old profiles', () => {
  const original = defaults();
  assert.equal(symbolFor('TypeScript').id, 'typescript');
  assert.equal(symbolFor('Automação', 'python').id, 'python');
  assert.equal(symbolFor('Unknown').id, 'code');
  assert.equal(new Set(symbols.map(({ id }) => id)).size, symbols.length);
  assert.equal('skillIcons' in normalize(original), false);
  const data = { ...original, skills: ['Automação', 'MDX'], skillIcons: ['python', ''] };
  assert.deepEqual(publicContent(data).skillIcons, data.skillIcons);
  assert.deepEqual(oneClick(data), normalize(data));
  for (const invalid of [['python'], ['<svg>', ''], [null, '']]) {
    assert.throws(() => normalize({ ...data, skillIcons: invalid }));
  }
  for (const { id } of symbols)
    assert.doesNotThrow(() => normalize({ ...data, skillIcons: [id, ''] }));
});
