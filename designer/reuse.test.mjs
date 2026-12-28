import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  defaults,
  normalize,
  publicContent,
  publishItem,
  sectionOrder,
  saveComponent,
  removeComponent,
  linkComponent,
  updateComponent,
} from './state.js';
import * as oneClick from '../one-click/designer/state.js';

const block = (title) => ({ title, body: '## ' + title + '\n\n<GridLab />', mdx: true });
function fixture() {
  const page = defaults();
  const { id } = saveComponent(page, 'Private template name', block('Initial'));
  page.sections = sectionOrder(page);
  page.sections.find((row) => row.id === 'demo').content = linkComponent(page, id);
  page.sections.push({
    id: 'text-' + crypto.randomUUID(),
    title: 'Initial',
    body: '',
    content: linkComponent(page, id),
  });
  page.projects[0].cardBlock = linkComponent(page, id);
  page.projects[1].cardBlock = structuredClone(page.library[0].content);
  return { page, id };
}
test('A linked edit updates the original, cards and sections while copies and translations remain independent', () => {
  const { page, id } = fixture();
  page.translations = { es: { ...structuredClone(page), lang: 'es' } };
  const first = page.projects[0];
  first.cardBlock = updateComponent(page, first.cardBlock, block('Second'));
  assert.deepEqual(first.cardBlock, linkComponent(page, id));
  assert.equal(page.sections.at(-1).title, 'Second');
  assert.equal(page.sections.find((row) => row.id === 'demo').content.title, 'Second');
  assert.equal(page.projects[1].cardBlock.title, 'Initial');
  assert.equal(page.translations.es.library[0].content.title, 'Initial');
  const saved = saveComponent(page, 'Updated name', block('Final'), id);
  assert.equal(saved.id, id);
  assert.equal(first.cardBlock.title, 'Final');
  assert.deepEqual(normalize(page), oneClick.normalize(page));
  assert.deepEqual(normalize(normalize(page)), normalize(page));
  removeComponent(page, id);
  assert.equal(page.library, undefined);
  assert.equal(first.cardBlock.libraryId, undefined);
  first.cardBlock = updateComponent(page, first.cardBlock, block('Detached'));
  assert.equal(page.sections.at(-1).content.title, 'Final');
  assert.equal(page.translations.es.library[0].id, id);
  assert.doesNotThrow(() => normalize(page));
});
test('Full and partial publishing never release library records, private IDs, unused or hidden blocks', () => {
  const { page, id } = fixture();
  saveComponent(page, 'Unused', block('Not public'));
  const hidden = saveComponent(page, 'Hidden', block('Still private'));
  const demo = page.sections.find((row) => row.id === 'demo');
  demo.content = linkComponent(page, hidden.id);
  demo.hidden = true;
  page.translations = { es: { ...structuredClone(page), lang: 'es' } };
  const full = publicContent(page);
  const partial = publishItem(defaults(), page, {
    lang: 'en',
    kind: 'project',
    key: page.projects[0].url,
  });
  for (const output of [full, partial, oneClick.publicContent(page)]) {
    const json = JSON.stringify(output);
    assert.equal(json.includes(id), false);
    assert.doesNotMatch(json, /library|Private template|Not public|Still private/);
    assert.deepEqual(output.projects[0].cardBlock, block('Initial'));
    assert.deepEqual(output, normalize(output));
  }
  assert.equal(partial.sections, undefined);
  assert.equal(partial.projects[1].cardBlock, undefined);
  assert.equal(page.library.length, 3);
  assert.equal(page.projects[0].cardBlock.libraryId, id);
});
test('Save and link isolate attachments, skip unused media, and enforce the shared image budget', () => {
  const key = '/media/studio-' + crypto.randomUUID() + '.webp';
  const image =
    'data:image/webp;base64,' +
    Buffer.from('RIFF1234WEBPVP8 ' + 'a'.repeat(1500000)).toString('base64');
  const page = defaults();
  const source = { body: '![Demo](' + key + ')', mdx: true, media: { [key]: image } };
  const entry = saveComponent(page, 'Photo', source);
  delete source.media[key];
  assert.equal(entry.content.media[key], image);
  for (const project of page.projects) project.cardBlock = linkComponent(page, entry.id);
  assert.notEqual(page.projects[0].cardBlock.media, page.projects[1].cardBlock.media);
  assert.doesNotThrow(() => normalize(page));
  page.projects.push(...structuredClone(page.projects));
  assert.throws(() => normalize(page), /12 MiB/);
  saveComponent(page, 'Photo', { ...block('Removed image'), media: { [key]: image } }, entry.id);
  assert.equal(page.projects[0].cardBlock.media, undefined);
  assert.doesNotThrow(() => normalize(page));
});
test('Reject duplicate and dangling records, nested links, stale snapshots and malformed component metadata', () => {
  for (const breakDraft of [
    (p) => p.library.push(p.library[0]),
    (p) => delete p.library,
    (p) => (p.library[0].content = p.projects[0].cardBlock),
    (p) => (p.library[0].id = 'bad-id'),
    (p) => (p.projects[0].cardBlock.title = 'Different'),
    (p) => (p.library[0].name = '  '),
    (p) => (p.library[0].content.mdx = false),
    (p) => (p.library[0].content.extra = true),
  ]) {
    const { page } = fixture();
    breakDraft(page);
    assert.throws(() => normalize(page), TypeError);
  }
  const { page } = fixture();
  const before = structuredClone(page);
  assert.throws(() => saveComponent(page, '', block('Bad')));
  assert.throws(() => saveComponent(page, 'Changed', { mdx: true }, page.library[0].id));
  assert.throws(() => removeComponent(page, 'not found'));
  assert.deepEqual(page, before);
});
