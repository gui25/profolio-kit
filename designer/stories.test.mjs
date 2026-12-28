import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stories, storyBody } from '../sync/stories.js';
import {
  parse,
  readPortfolio,
  readPreview,
  previewTypes,
  blockKinds,
  studioLab,
} from '../sync/rich.js';
import { articleBody } from '../sync/article-body.js';
import { defaults, normalize } from './state.js';

const get = (id) => stories.find((s) => s.id === id);
test('Catalog covers each published structured block and every live preview', () => {
  assert.equal(new Set(stories.map((s) => s.id)).size, stories.length);
  const previews = new Set(),
    kinds = new Set();
  for (const story of stories) {
    assert.ok(story.name[0] && story.name[1] && story.description[0] && story.description[1]);
    for (let i = 0; i < (story.variants?.length || 1); i++) {
      const body = storyBody(story, i);
      if (!body) continue;
      // The published TOC is deliberately omitted without headings.
      const output = articleBody({
        body: story.id === 'toc' ? body + '\n\n## Intro' : body,
        mdx: true,
        media: story.content?.media,
      });
      assert.ok(output, story.id);
      for (const { node } of parse(body)) {
        if (node.name === 'LivePreview') previews.add(readPreview(node).type);
        if (node.name === 'PortfolioBlock') kinds.add(readPortfolio(node).kind);
        if (node.name?.endsWith('Lab')) assert.ok(studioLab(node), story.id);
      }
    }
  }
  assert.deepEqual(previews, new Set(Object.keys(previewTypes)));
  assert.deepEqual(kinds, new Set(Object.keys(blockKinds)));
});
test('Preview properties remain bounded literals on insertion', () => {
  const injected = '" onClick="alert(1)"><script>';
  const lab = storyBody(get('motion-lab'), 0, { duration: 999999, accent: injected });
  assert.equal(lab, '<MotionLab duration="1800" />');
  const body = storyBody(get('web-audio'), 1, { artist: injected });
  const { state } = readPreview(parse(body)[0].node);
  assert.equal(state.artist, injected);
  assert.equal(state.accent, '#4385ff');
  assert.equal(storyBody(get('github'), 0, { url: 'javascript:alert(1)' }), get('github').body);
  const html = articleBody({ body: storyBody(get('callout'), 0, { text: injected }), mdx: true });
  assert.doesNotMatch(html, /<script>/);
});
test('Gallery templates keep their two images after normalization and HTML rendering', () => {
  for (const id of ['gallery', 'compare', 'carousel']) {
    const data = defaults();
    data.projects[0].cardBlock = structuredClone(get(id).content);
    const block = normalize(data).projects[0].cardBlock;
    assert.equal(Object.keys(block.media).length, 2);
    assert.equal(articleBody(block).match(/src="data:image\/webp;base64,/g).length, 2);
  }
});
test('Interactive widgets use bounded portfolio data and keep transcripts inert', () => {
  const command = '<script>alert(1)</script>';
  const body = storyBody(get('terminal'), 0, { label0: command, value0: 'done' });
  const parsed = readPortfolio(parse(body)[0].node);
  assert.equal(parsed.rows[0][0], command);
  assert.equal(parsed.rows[0][1], 'done');
  assert.doesNotMatch(articleBody({ mdx: true, body }), /<script>/);
  assert.equal(readPortfolio(parse(get('layers').body)[0].node).rows.length, 3);
  for (const [kind, rows] of [
    ['layers', [['a', 'b']]],
    ['layers', Array(5).fill(['a', 'b'])],
    ['carousel', []],
  ]) {
    const data = encodeURIComponent(JSON.stringify(['', rows]));
    assert.equal(
      readPortfolio(parse('<PortfolioBlock kind="' + kind + '" data="' + data + '" />')[0].node),
      null,
    );
  }
});
