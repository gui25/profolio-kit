import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import sharp from 'sharp';
import { allowedRequest } from '../studio/boundary.ts';
import { createApi } from '../studio/api.ts';
import { fileKey, type DocumentEntry } from '../src/publishing/content.ts';
import type { Library, RecordVersion } from '../studio/store.ts';

const draft: DocumentEntry = {
  kind: 'blog',
  title: 'Estudo de caso',
  slug: 'estudo-de-caso',
  description: 'Uma descrição com acentos.',
  tags: ['MDX', 'CSS'],
  date: '2026-12-21',
  locale: 'pt-BR',
  cover: '',
  url: '',
  repository: '',
  status: 'draft',
  body: '## Introdução\n\n<GridLab />',
};

async function studio(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), 'profolio-studio-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const api = createApi(root, async () => {
    throw Error('Unexpected build');
  });
  async function post<T>(route: string, value: unknown = {}, type = 'application/json') {
    const response = await api('/api/' + route, {
      headers: { 'content-type': type },
      async *[Symbol.asyncIterator]() {
        yield Buffer.isBuffer(value) ? value : Buffer.from(JSON.stringify(value));
      },
    });
    return response as T;
  }
  return { post, root };
}

for (const kind of ['blog', 'portfolio'] as const) {
  test(
    kind + ' supports creation, updates, moving, recoverable deletion and stale-write detection',
    async (t) => {
      const { post, root } = await studio(t);
      const entry = { ...draft, kind };
      const saved = await post<RecordVersion>('save', { entry });
      const original = { ...entry, version: saved.version };
      assert.deepEqual((await post<Library>('list')).entries, [saved]);
      await assert.rejects(post('save', { entry }), /duplicateAddress/);
      const updated = await post<RecordVersion>('save', {
        original,
        entry: { ...entry, title: 'Novo título', status: 'published' },
      });
      await assert.rejects(post('save', { original, entry }), /conflict/);
      await assert.rejects(post('remove', original), /conflict/);
      const moved = await post<RecordVersion>('save', {
        original: { ...updated.entry, version: updated.version },
        entry: { ...updated.entry, slug: 'novo-endereco' },
      });
      await assert.rejects(readFile(join(root, 'content', fileKey(entry))), { code: 'ENOENT' });
      const ref = { ...moved.entry, version: moved.version };
      const deletion = await post<{ id: string }>('remove', ref);
      const empty = await post<Library>('list');
      assert.equal(empty.entries.length, 0);
      assert.deepEqual(empty.deleted[0].entry, moved.entry);
      await post('restore', deletion);
      const restored = await post<Library>('list');
      assert.deepEqual(restored.entries, [moved]);
      assert.equal(restored.deleted.length, 0);
      assert.equal(restored.entries[0].entry.title, 'Novo título');
    },
  );
}

test('restoring a deleted page cannot replace another entry with the same route', async (t) => {
  const { post } = await studio(t);
  const original = await post<RecordVersion>('save', { entry: draft });
  const deletion = await post('remove', { ...draft, version: original.version });
  const replacement = await post<RecordVersion>('save', {
    entry: { ...draft, title: 'Nova página' },
  });
  await assert.rejects(post('restore', deletion), /duplicateAddress/);
  const data = await post<Library>('list');
  assert.deepEqual(data.entries, [replacement]);
  assert.equal(data.deleted.length, 1);
});

test('the editor retains unfinished drafts and validates documents before publication', async (t) => {
  const { post } = await studio(t);
  const entry = { ...draft, body: '<Callout>' };
  const saved = await post<RecordVersion>('save', { entry });
  await assert.rejects(
    post('save', {
      entry: { ...entry, status: 'published' },
      original: { ...entry, version: saved.version },
    }),
  );
  assert.deepEqual((await post<Library>('list')).entries, [saved]);
  await assert.rejects(post('save', { entry: { ...draft, slug: '../../bad' } }));
  await assert.rejects(post('save', { entry: { ...draft, locale: 'xx' } }));
  await assert.rejects(post('restore', { id: '../../bad' }));
});

test('block and page previews use the validated renderer without creating files', async (t) => {
  const { post } = await studio(t);
  const { faces, blocks } = await post<{ faces: string[]; blocks: string[] }>('blocks', draft);
  assert.deepEqual(blocks, ['## Introdução', '<GridLab />']);
  assert.match(faces[0], /<h2>Introdução<\/h2>/);
  assert.match(faces[1], /data-lab="grid"/);
  const { page, card } = await post<{ page: string; card: string }>('preview', {
    ...draft,
    title: '<b>Draft</b>',
  });
  assert.ok(page.includes(faces[1]));
  assert.ok(card.includes('&lt;b&gt;Draft&lt;/b&gt;'));
  assert.deepEqual((await post<Library>('list')).entries, []);
});

test('uploads convert images to local WebP and reject mislabeled files', async (t) => {
  const { post, root } = await studio(t);
  const bytes = await sharp({
    create: { width: 32, height: 16, channels: 3, background: '#e56727' },
  })
    .png()
    .toBuffer();
  const { url } = await post<{ url: string }>('image', bytes, 'image/png');
  assert.match(url, /^\/media\/[a-f0-9-]+\.webp$/);
  assert.equal((await sharp(join(root, 'content', url)).metadata()).format, 'webp');
  await assert.rejects(post('image', Buffer.from('text'), 'image/png'));
});

test('the studio requires the exact local Host and same-origin POST headers', () => {
  const host = '127.0.0.1:4173';
  const headers = { host, origin: 'http://' + host, 'x-studio': 'local' };
  assert.ok(allowedRequest({ method: 'GET', headers: { host } }, host));
  assert.ok(allowedRequest({ method: 'POST', headers }, host));
  for (const invalid of [
    { host: 'other.test' },
    { origin: undefined },
    { origin: 'https://other.test' },
    { 'x-studio': undefined },
  ]) {
    assert.equal(
      allowedRequest({ method: 'POST', headers: { ...headers, ...invalid } }, host),
      false,
    );
  }
  assert.equal(allowedRequest({ method: 'OPTIONS', headers }, host), false);
});
