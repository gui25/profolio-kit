import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaults, normalize, publicContent, sectionOrder } from './state.js';
import { normalize as oneClick } from '../one-click/designer/state.js';
const blocks = () =>
  ['name', 'bio', 'feature', 'actions', 'location', 'role'].map((id) => ({ id }));
test('Legacy layouts gain an introduction and a movable demo without rewriting old drafts', () => {
  const old = {
    ...defaults(),
    sections: ['blog', 'tech', 'experience', 'portfolio', 'contact', 'about'].map((id) => ({ id })),
    webAudio: { after: 'home', hidden: true },
  };
  const layout = sectionOrder(old);
  assert.deepEqual(layout.slice(0, 3), [
    { id: 'intro' },
    { id: 'demo', hidden: true },
    { id: 'blog' },
  ]);
  assert.equal(old.sections.length, 6);
  layout.push(layout.shift());
  const result = normalize({ ...old, sections: layout, introBlocks: blocks() });
  assert.deepEqual(sectionOrder(result), layout);
  assert.deepEqual(result, oneClick(result));
});
test('Removed personal fields and demo text stay private in all locales', () => {
  const introBlocks = blocks();
  introBlocks.find((b) => b.id === 'actions').text = 'private button';
  const draft = {
    ...defaults(),
    sections: sectionOrder({}),
    introBlocks,
    name: 'private name',
    bio: 'private bio',
    role: 'private role',
    webAudio: { title: 'private track' },
  };
  draft.sections.forEach((s) => (s.hidden = ['intro', 'demo'].includes(s.id)));
  draft.translations = { fr: { ...draft, lang: 'fr' } };
  const release = publicContent(draft);
  assert.ok(!JSON.stringify(release).includes('private'));
  assert.deepEqual(publicContent(release), release);
  assert.equal(draft.name, 'private name');
});
test('Introduction supports only distinct known blocks and constrained plain labels', () => {
  const page = { ...defaults(), introBlocks: blocks() };
  const invalid = [
    [],
    blocks().reverse().slice(1),
    blocks().fill({ id: 'name' }),
    ...[
      { id: 'unknown' },
      { id: 'name', hidden: 1 },
      { id: 'name', text: 'No' },
      { id: 'location', text: 'x'.repeat(161) },
      { id: 'actions', text: 'x'.repeat(81) },
    ].map((item) => blocks().map((b) => (b.id === item.id || item.id === 'unknown' ? item : b))),
  ];
  for (const introBlocks of invalid) assert.throws(() => normalize({ ...page, introBlocks }));
  page.introBlocks[0].hidden = true;
  const release = publicContent(page);
  assert.equal(release.name, '');
  assert.equal(release.bio, page.bio);
});
test('Custom introduction text survives reordering, removal preserves only the draft', () => {
  const note = { id: 'note-12345678-1234-1234-1234-123456789abc', text: 'private line' };
  const page = { ...defaults(), introBlocks: [note, ...blocks()], sections: sectionOrder({}) };
  const heading = page.sections.find((s) => s.id === 'blog');
  heading.title = 'private heading';
  assert.deepEqual(normalize(page), oneClick(page));
  assert.equal(publicContent(page).introBlocks[0].text, note.text);
  note.hidden = heading.hidden = true;
  assert.ok(!JSON.stringify(publicContent(page)).includes('private'));
  assert.throws(() => normalize({ ...page, introBlocks: [note, note, ...blocks()] }));
  assert.throws(() =>
    normalize({ ...page, introBlocks: [{ ...note, text: 'x'.repeat(1201) }, ...blocks()] }),
  );
});
