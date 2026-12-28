import { test } from 'node:test';
import assert from 'node:assert/strict';
import { indexPage } from '../sync/search-index.js';

test('Project blocks keep controls and project links separate, including the hero', () => {
  const project = {
    id: 'work',
    title: 'Work',
    cardMotion: 'zoom',
    cardBlock: {
      mdx: true,
      title: 'A & B',
      description: 'Try <it>',
      body: '## Grid\n\n<GridLab />',
    },
  };
  const data = { lang: 'en', projects: [project], uiText: { featured: 'Open work' } };
  const origin = 'https://demo.test';
  const home = indexPage(
    '<a class="hero-project"><div class="art"></div><div><span><bdi></bdi></span><span>Visit</span></div></a><section id="portfolio"><div class="story-list"></div></section>',
    data,
    'en',
    '',
    origin,
  );
  assert.equal(home.match(/data-card-motion="zoom"/g)?.length, 2);
  assert.equal(home.match(/<h3>A &amp; B<\/h3><p>Try &lt;it&gt;<\/p>/g)?.length, 2);
  assert.match(home, /id="card-hero-story-heading-1"/);
  assert.match(home, /id="card-0-story-heading-1"/);
  assert.match(home, /class="card-link" href="\/en\/portfolio\/projects\/work\/">Open work/);
  const listing = indexPage(
    '<div id="results"></div>',
    { ...data, motion: false },
    'en',
    'portfolio',
    origin,
  );
  assert.match(
    listing,
    /<article class="story"[^>]*data-card-motion="none">.*data-lab="grid".*<h2[^>]*><a class="card-link" href="\/en\/portfolio\/projects\/work\/">Work<\/a>/s,
  );
});
