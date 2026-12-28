import { test } from 'node:test';
import assert from 'node:assert/strict';
import { indexPage } from '../sync/search-index.js';
import * as native from '../sync/native.js';

const projects = ['one', 'two', 'three', 'four', 'five'].map((page, i) => ({
  page,
  title: page,
  homeRank: [0, 2, undefined, 3, 1][i],
}));
const home =
  '<main><a class="hero-project" href="/old"><div class="art"></div><div><bdi>Old</bdi></div></a><section id="portfolio"><h2>Portfolio</h2><div class="story-list"></div><a href="/en/portfolio/">More</a></section></main>';
const list = '<main><div id="results"></div></main>';
const render = (rows, listing = false) =>
  indexPage(
    listing ? list : home,
    { lang: 'en', projects: rows },
    'en',
    listing ? 'portfolio' : '',
    'https://example.test',
  );
const paths = (html) =>
  Array.from(html.matchAll(/href="\/en\/portfolio\/([a-z]+)\/"/g), (m) => m[1]);

test('Home ranks order the hero and selected cards without changing portfolio or editor identities', () => {
  assert.deepEqual(paths(render(projects)), ['five', 'five', 'two', 'four']);
  assert.deepEqual(paths(render(projects, true)), ['one', 'two', 'three', 'four', 'five']);
  assert.equal(native.homeProjects(projects, true)[0], projects[4]);
  assert.deepEqual(paths(render(projects.map(({ page, title }) => ({ page, title })))), [
    'one',
    'one',
    'two',
    'three',
  ]);
});
test('Clearing all highlights preserves browse access without reviving fallback samples', () => {
  const html = render(projects.map((p) => ({ ...p, homeRank: 0 })));
  assert.deepEqual(paths(html), []);
  assert.match(html, /<section id="portfolio"><h2>Portfolio/);
  assert.match(html, /href="\/en\/portfolio\/">More/);
  assert.doesNotMatch(html, /href="\/old"/);
});
test('Featured visuals use the ranked project, including interactive cards', () => {
  const html = render(
    projects.map((p) =>
      p.homeRank === 1 ? { ...p, cardBlock: { mdx: true, title: 'Ranked content' } } : p,
    ),
  );
  assert.equal(html.split('Ranked content').length - 1, 2);
});
