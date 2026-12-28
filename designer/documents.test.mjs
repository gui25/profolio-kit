import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readEntries } from '../src/publishing/content.ts';
import { renderMdx } from '../src/publishing/mdx.ts';
import {
  parse,
  blockKinds,
  portfolioNode,
  readPortfolio,
  blockUrl,
  joinBlocks,
  paragraph,
  safeTarget,
  readPreview,
  previewNode,
  withPreview,
  previewTypes,
} from '../sync/rich.js';
import {
  symbols,
  symbolFor,
  projectLink,
  articleLink,
  pageSlug,
  applyField,
  defaultAppearance,
  appearanceColors,
  palettes,
} from '../sync/native.js';
import { contrast } from '../src/site/theme.ts';
import { normalize, publicContent, defaults, themeFile, readThemeFile } from './state.js';
import { renderSite } from './render.js';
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
  assert.equal(articleLink({ ...post, page: undefined }), '/en/blog/posts/hello/');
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

test('Live preview blocks round-trip literal settings and reject executable or unknown components', () => {
  const title = 'Exemplo "A" <B> & C 😄';
  const state = { cta: 'Olá! {nome} / 漢字', pin: false, radius: '10' };
  const body = joinBlocks([{ node: previewNode('button', title, state) }]);
  assert.deepEqual(readPreview(parse(body)[0].node), { type: 'button', title, state });
  const legacy = parse(withPreview('This { is <text>', 'button', true));
  assert.equal(readPreview(legacy[0].node).type, 'button');
  assert.equal(legacy[1].node.children[0].value, 'This { is <text>');
  for (const type of Object.keys(previewTypes)) {
    const blocks = parse(withPreview('## Title', type));
    assert.equal(readPreview(blocks[0].node).type, type);
    assert.equal(joinBlocks(blocks.slice(1)), '## Title');
  }
  for (const invalid of [
    '<LivePreview type="constructor" />',
    '<LivePreview type="motion" onClick="alert(1)" />',
    '<LivePreview type={foo} />',
    '<LivePreview type="studio" settings="%" />',
    '<LivePreview type="studio" settings="%5B%5D" />',
    '<LivePreview type="motion" type="button" />',
  ])
    assert.equal(readPreview(parse(invalid)[0].node), null);
  assert.equal(readPreview(previewNode('themes', '', { theme: { initial: 'dark' } })), null);
});

test('Removing an inherited preview survives sync and publication without changing older entries', () => {
  const data = defaults();
  const project = data.projects[0];
  Object.assign(project, { page: 'studio', mdx: true, body: '## Text' });
  assert.equal('blockPreviews' in publicContent(data).projects[0], false);
  project.blockPreviews = true;
  const live = publicContent(data).projects[0];
  assert.equal(live.body, '## Text');
  assert.equal(live.blockPreviews, true);
  assert.deepEqual(oneClick(data), normalize(data));
  for (const change of [{ page: undefined }, { mdx: undefined }, { blockPreviews: 'true' }]) {
    assert.throws(() => normalize({ ...data, projects: [{ ...project, ...change }] }));
  }
});

test('Local experience and skill icons use the image validator in both editions', () => {
  const icon = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB';
  const job = { company: 'Studio', title: 'Engineer', description: 'Team', icon };
  const data = {
    ...defaults(),
    about: '',
    contactTitle: '',
    contactText: '',
    jobs: [job],
    skills: ['Automation'],
    skillIcons: [icon],
  };
  const live = publicContent(data);
  assert.equal(live.jobs[0].icon, icon);
  assert.equal(live.skillIcons[0], icon);
  assert.deepEqual(oneClick(data), normalize(data));
  for (const bad of [
    'https://example.com/logo.png',
    'data:image/svg+xml;base64,PD4=',
    'data:image/png;base64,bm90YW5pbWFnZQ==',
  ]) {
    for (const read of [normalize, oneClick]) {
      assert.throws(() => read({ ...data, jobs: [{ ...job, icon: bad }] }));
      assert.throws(() => read({ ...data, skillIcons: [bad] }));
    }
  }
});

test('Web Audio is optional per profile and keeps its position and labels through removal and restore', () => {
  const original = defaults();
  assert.equal('webAudio' in normalize(original), false);
  const webAudio = {
    caption: 'Exemplo',
    title: 'Ouça',
    address: 'Demo',
    artist: 'Artista',
    track1: 'A',
    track2: 'B',
    track3: 'C',
    after: 'experience',
    hidden: true,
  };
  const profile = { ...original, webAudio };
  assert.deepEqual(oneClick(profile), normalize(profile));
  assert.deepEqual(publicContent(profile).webAudio, { hidden: true });
  assert.deepEqual(normalize(profile).webAudio, webAudio);
  webAudio.hidden = false;
  assert.deepEqual(publicContent(profile).webAudio, webAudio);
  for (const bad of [
    null,
    { after: '#main' },
    { hidden: 'yes' },
    { address: 123 },
    { title: 'a'.repeat(101) },
    { track1: [] },
    { src: 'https://example.com' },
    { html: '<script>' },
  ])
    for (const parse of [normalize, oneClick])
      assert.throws(() => parse({ ...profile, webAudio: bad }));
});

test('Standalone Web Audio blocks preserve quoted labels independently of the homepage', () => {
  const first = { caption: 'Music', track2: 'Dois <2> & "mais"', artist: 'Nome' };
  const second = { track2: 'Outro' };
  const body = joinBlocks(
    [first, second].map((state) => ({ node: previewNode('web-audio', 'Player', state) })),
  );
  const blocks = parse(body);
  assert.deepEqual(
    blocks.map(({ node }) => readPreview(node).state),
    [first, second],
  );
  assert.equal(readPreview(parse(joinBlocks(blocks.slice(1)))[0].node).title, 'Player');
  for (const state of [
    { hidden: true },
    { after: 'blog' },
    { onClick: 'alert(1)' },
    { track3: 100 },
  ])
    assert.equal(readPreview(previewNode('web-audio', '', state)), null);
});

test('changing or clearing email leaves all other fields and language editions intact', () => {
  const profile = {
    ...defaults(),
    contactTitle: 'Work together',
    contactText: 'Send a message',
    about: 'About',
    jobs: [{ company: 'Example', title: 'Designer', description: 'First project' }],
    webAudio: { title: 'Playlist' },
  };
  const pt = {
    ...profile,
    lang: 'pt-BR',
    contactTitle: 'Vamos conversar?',
    email: 'outra@example.org',
  };
  const original = normalize({ ...profile, translations: { 'pt-BR': pt } });
  for (const email of ['first@example.org', 'person+other@example.com', '']) {
    const changed = { ...original, email };
    const html = renderSite(changed);
    if (email) {
      assert.ok(html.includes('<h2>Work together</h2><p>Send a message</p>'));
      assert.ok(html.includes('mailto:' + email));
    } else assert.ok(!html.includes('mailto:'));
    for (const read of [normalize, oneClick, publicContent])
      assert.deepEqual(read(changed), changed);
  }
});

test('the email binding only changes the mail action, even on repeated edits', () => {
  const setup = { hidden: false, dataset: {} };
  const social = { href: 'https://social.example.org' };
  const actions = {
    children: [setup, social],
    hasAttribute: () => true,
    toggleAttribute(_, value) {
      this.setup = value;
    },
    querySelector(selector) {
      if (selector.includes('placeholder') || selector.includes('setup-command')) return setup;
      return this.children.find((item) => item.href?.startsWith('mailto:'));
    },
    prepend(item) {
      this.children.unshift(item);
    },
  };
  const doc = {
    querySelectorAll(selector) {
      assert.ok(selector.includes('.contact-actions'));
      return [actions];
    },
    createElement(tag) {
      assert.equal(tag, 'a');
      return {
        dataset: {},
        querySelector: () => null,
        closest: () => null,
        remove() {
          actions.children.splice(actions.children.indexOf(this), 1);
        },
      };
    },
  };
  for (const email of ['first@example.org', 'another@example.org', '', 'again@example.org', '']) {
    applyField(doc, { email }, 'email');
    assert.equal(setup.hidden, !!email);
    assert.equal(actions.setup, !email);
    assert.deepEqual(
      actions.children
        .filter((n) => n !== setup && n !== social)
        .map((n) => [n.href, n.textContent]),
      email ? [['mailto:' + email, email]] : [],
    );
    assert.deepEqual(actions.children.slice(-2), [setup, social]);
  }
});

test('matching a last path segment cannot give an external project a local document', () => {
  const origin = 'https://portfolio.example';
  const url = origin + '/pt-BR/portfolio/studio/';
  const slug = (item) => pageSlug(item, origin, 'pt-BR');
  assert.equal(slug({ url }), 'studio');
  assert.equal(slug({ url: '/pt-BR/portfolio/studio/' }), 'studio');
  assert.equal(slug({ url, id: 'custom' }), undefined);
  assert.equal(slug({ url, page: 'themes' }), 'themes');
  for (const external of [
    'https://another.example/pt-BR/portfolio/studio/',
    url + '?preview=1',
    url + '#other',
    url.replace('pt-BR', 'en'),
    url.replace('pt-BR', 'archive/pt-BR'),
    'https://',
  ]) {
    assert.equal(slug({ url: external }), undefined);
  }
});

test('source article overrides and stand-alone posts have independent route identities', () => {
  const post = {
    title: 'Original',
    lang: 'en',
    body: 'Content',
    slug: 'demo',
    date: '2026-11-03',
    draft: false,
  };
  const page = { ...post, page: 'demo' };
  const draft = { ...post, title: 'Draft', draft: true };
  const data = { ...defaults(), posts: [page, draft] };
  assert.notEqual(articleLink(page), articleLink(post));
  assert.deepEqual(normalize(data).posts, [page, draft]);
  assert.deepEqual(publicContent(data).posts, [page]);
  for (const same of [page, post]) assert.throws(() => normalize({ ...data, posts: [same, same] }));
});

test('experience order retains the original source, including new rows and older drafts', () => {
  const job = { company: 'One', title: 'Developer', description: 'Design systems' };
  const data = {
    ...defaults(),
    about: '',
    contactTitle: 'Contact',
    contactText: '',
    jobs: [{ ...job, source: null }, { ...job, source: 2 }, job],
  };
  for (const read of [normalize, oneClick, publicContent]) {
    assert.deepEqual(read(data).jobs, data.jobs);
    for (const source of [-1, '1', 1.5, 36])
      assert.throws(() => read({ ...data, jobs: [{ ...job, source }] }));
  }
});

test('Section order survives editing, hidden data stays in the draft', () => {
  const original = defaults();
  assert.equal(normalize(original).sections, undefined);
  const id = 'text-12345678-1234-1234-1234-123456789abc';
  const sections = ['portfolio', 'experience', 'tech', 'blog', 'about', 'contact'].map((id) => ({
    id,
    hidden: true,
  }));
  const profile = {
    ...original,
    about: 'private',
    email: 'private@example.org',
    contactTitle: 'private',
    contactText: 'private',
    jobs: [{ company: 'private', title: 'private', description: 'private' }],
    sections: [...sections, { id, title: 'private', body: 'private', hidden: true }],
    posts: [
      {
        title: 'private',
        slug: 'private',
        body: 'private',
        lang: 'en',
        date: '2026-01-01',
        draft: false,
      },
    ],
  };
  assert.deepEqual(normalize(profile).sections, profile.sections);
  assert.deepEqual(oneClick(profile), normalize(profile));
  const visible = publicContent(profile);
  assert.deepEqual(visible.projects, []);
  assert.deepEqual(visible.skills, []);
  assert.equal(JSON.stringify(visible).includes('private'), false);
  assert.equal(profile.email, 'private@example.org');
  assert.deepEqual(publicContent(visible), visible);
  for (const invalid of [
    [...sections, sections[0]],
    [...sections, { id: 'name' }],
    [],
    [...sections, { id, title: 'title', body: 'hello', hidden: 1 }],
  ]) {
    assert.throws(() => normalize({ ...profile, sections: invalid }));
  }
});
test('Themes transfer both modes independently without site data or arbitrary style rules', () => {
  const original = defaults();
  assert.equal('appearance' in normalize(original), false);
  const appearance = defaultAppearance(original.accent);
  Object.assign(appearance.light, { heading: 'serif', radius: 15, scale: 115, accent: '#188798' });
  const data = { ...original, appearance, email: 'never-export@example.test' };
  assert.deepEqual(oneClick(data), normalize(data));
  assert.deepEqual(normalize(data).appearance, appearance);
  const file = JSON.parse(JSON.stringify(themeFile(appearance)));
  assert.deepEqual(file, { format: 'profolio-theme', version: 1, appearance });
  assert.deepEqual(readThemeFile(file), appearance);
  assert.throws(() => readThemeFile({ ...file, email: data.email }));
  assert.throws(() => readThemeFile({ ...file, version: 2 }));
  for (const patch of [
    { heading: 'url(fake)' },
    { bg: '#000000;--stolen:1' },
    { accent: '#000' },
    { scale: 1.2 },
    { radius: 500 },
    { border: -1 },
    { data: 'unexpected' },
  ]) {
    const invalid = { ...appearance, dark: { ...appearance.dark, ...patch } };
    assert.throws(() => normalize({ ...data, appearance: invalid }));
    assert.throws(() => readThemeFile({ ...file, appearance: invalid }));
  }
});

test('Palette and arbitrary color choices retain readable text across page surfaces', () => {
  for (const mode of ['light', 'dark']) {
    const choices = [
      ...palettes.map((p) => p[mode]),
      ...['#777777', '#ffffff', '#123456', '#ab00ee'].map((bg) => ({ bg, text: bg, accent: bg })),
    ];
    for (const spec of choices) {
      const { colors } = appearanceColors(spec, mode);
      for (const foreground of ['hot', 'text', 'muted', 'dim'])
        for (const background of ['bg', 'panel', 'subtle', 'strip'])
          assert.ok(contrast(colors[foreground], colors[background], mode) >= 4.5);
    }
  }
});
test('portfolio blocks preserve validated data and local attachments through save and publish', () => {
  const a = '/media/studio-11111111-1111-1111-1111-111111111111.webp';
  const b = '/media/studio-21111111-1111-1111-1111-111111111111.webp';
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB';
  const pair = [
    ['A', a],
    ['B', b],
  ];
  const example = {
    gallery: pair,
    carousel: pair,
    terminal: [['hello', 'world']],
    layers: [
      ['A', 'x'],
      ['B', 'y'],
    ],
    compare: pair,
    video: [['Demo', 'https://example.org/demo.webm']],
    demo: [['Demo', 'https://example.org/']],
    figma: [['Figma', 'https://www.figma.com/design/sample']],
    github: [['Code', 'https://github.com/gui25/profolio-kit']],
    toc: [],
    timeline: [['2025', 'Discovery']],
    columns: [
      ['One', 'First'],
      ['Two', 'Second'],
    ],
    metrics: [['+45%', 'Visits']],
    accordion: [['Question', 'Answer']],
  };
  const title = 'A "quote" <b> & 😄';
  const nodes = Object.keys(blockKinds).map((kind) => ({
    node: portfolioNode(kind, title, example[kind]),
  }));
  const body = joinBlocks(nodes);
  const parsed = parse(body);
  assert.equal(parsed.length, nodes.length);
  assert.equal(joinBlocks(parsed), body);
  for (const [i, kind] of Object.keys(blockKinds).entries())
    assert.deepEqual(readPortfolio(parsed[i].node), { kind, title, rows: example[kind] });
  const draft = defaults();
  Object.assign(draft.projects[0], { body, mdx: true, media: { [a]: png, [b]: png } });
  assert.deepEqual(publicContent(draft).projects[0].media, draft.projects[0].media);
  assert.deepEqual(oneClick(draft), normalize(draft));
});

test('portfolio blocks reject unknown types, extra attributes, off-domain destinations and remote gallery images', () => {
  for (const url of [
    'javascript:alert(1)',
    'http://github.com/a',
    'https://user@github.com/a',
    'https://github.com.invalid/a',
    'https://notgithub.com/a',
  ])
    assert.equal(blockUrl('github', url), false);
  assert.equal(blockUrl('figma', 'https://figma.com:8888/a'), false);
  assert.throws(() => portfolioNode('gallery', '', [['Unsafe', 'https://example.org/file.png']]));
  assert.throws(() => portfolioNode('constructor', '', []));
  assert.throws(() => portfolioNode('compare', '', []));
  assert.throws(() => portfolioNode('columns', '', [['One', 'Only']]));
  for (const item of [
    '<PortfolioBlock kind="toc" data="broken" />',
    '<PortfolioBlock kind="toc" data="%5B%22%22%2C%5B%5D%5D" onload="run" />',
    '<PortfolioBlock kind={x} data="x" />',
  ])
    assert.equal(readPortfolio(parse(item)[0].node), null);
});
