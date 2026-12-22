import assert from 'node:assert/strict';
import test from 'node:test';
import { backup, zipSite, zipEditable } from './publish.js';

test('a single UTF-8 page is stored unmodified at the archive root', async () => {
  const html = '<!doctype html><meta charset="utf-8"><p>São Paulo · 日本語 · العربية 🌎</p>';
  const blob = zipSite(html);
  assert.equal(blob.type, 'application/zip');
  const bytes = Buffer.from(await blob.arrayBuffer());
  const end = bytes.length - 22;
  assert.equal(bytes.readUInt32LE(end), 0x06054b50);
  assert.equal(bytes.readUInt16LE(end + 10), 1);
  const central = bytes.readUInt32LE(end + 16);
  assert.equal(central + bytes.readUInt32LE(end + 12), end);
  assert.equal(bytes.readUInt32LE(central), 0x02014b50);
  assert.equal(bytes.readUInt32LE(central + 42), 0);
  assert.equal(bytes.toString('utf8', central + 46, end), 'index.html');
  assert.equal(bytes.readUInt32LE(0), 0x04034b50);
  assert.equal(bytes.readUInt16LE(8), 0);
  assert.equal(bytes.readUInt32LE(22), Buffer.byteLength(html));
  assert.equal(bytes.toString('utf8', 30, 40), 'index.html');
  assert.equal(bytes.toString('utf8', 40, central), html);
});

test('ZIP records use the reference CRC-32 for 123456789', async () => {
  const bytes = Buffer.from(await zipSite('123456789').arrayBuffer());
  assert.equal(bytes.readUInt32LE(14), 0xcbf43926);
  assert.equal(bytes.readUInt32LE(49 + 16), 0xcbf43926);
});

test('missing or blank pages fail before download', () => {
  for (const html of [null, undefined, {}, '', '  ']) assert.throws(() => zipSite(html), TypeError);
});

test('private backup is an independent, lossless JSON snapshot', async () => {
  const data = { drafts: ['Currículo 🌎'], version: 1 };
  const blob = backup(data);
  assert.equal(blob.type, 'application/json');
  assert.equal(await blob.text(), JSON.stringify(data));
  data.drafts.length = 0;
  assert.deepEqual(JSON.parse(await blob.text()).drafts, ['Currículo 🌎']);
});

function extract(bytes) {
  const end = bytes.length - 22;
  assert.equal(bytes.readUInt32LE(end), 0x06054b50);
  let cursor = bytes.readUInt32LE(end + 16);
  assert.equal(cursor + bytes.readUInt32LE(end + 12), end);
  const entries = new Map();
  for (let i = 0; i < bytes.readUInt16LE(end + 10); i++) {
    assert.equal(bytes.readUInt32LE(cursor), 0x02014b50);
    const offset = bytes.readUInt32LE(cursor + 42);
    const size = bytes.readUInt32LE(cursor + 24);
    const length = bytes.readUInt16LE(cursor + 28);
    const path = bytes.toString('utf8', cursor + 46, cursor + 46 + length);
    assert.equal(bytes.readUInt32LE(offset), 0x04034b50);
    assert.equal(bytes.readUInt32LE(offset + 14), bytes.readUInt32LE(cursor + 16));
    assert.equal(bytes.toString('utf8', offset + 30, offset + 30 + length), path);
    const start = offset + 30 + length;
    entries.set(path, bytes.toString('utf8', start, start + size));
    cursor += 46 + length;
  }
  assert.equal(cursor, end);
  return entries;
}

test('editable ZIP uses only bundled same-origin assets and the supplied public snapshot', async (t) => {
  const paths = [
    'index.html',
    'app.js',
    'state.js',
    'publish.js',
    'render.js',
    'sync.js',
    'style.css',
  ];
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.mode, 'same-origin');
    assert.equal(options.redirect, 'error');
    calls.push(url.href);
    return new Response(
      url.pathname.endsWith('.css')
        ? "@font-face {src: url('../fonts/inter.woff2')}body{color:blue}"
        : 'asset ' + url.href,
    );
  });
  const model = { name: 'Currículo 🌎', projects: [] };
  const html = '<p>日本語</p>';
  const pending = zipEditable(html, model);
  model.name = 'Unpublished edits';
  const blob = await pending;
  const entries = extract(Buffer.from(await blob.arrayBuffer()));
  assert.deepEqual(
    calls,
    paths.map((path) => new URL(path, import.meta.url).href),
  );
  assert.deepEqual(
    [...entries.keys()],
    ['index.html', ...paths.map((p) => 'designer/' + p), 'designer/published.json'],
  );
  assert.equal(entries.get('index.html'), html);
  assert.equal(entries.get('designer/style.css').trim(), 'body{color:blue}');
  assert.deepEqual(JSON.parse(entries.get('designer/published.json')), {
    name: 'Currículo 🌎',
    projects: [],
  });
  for (const path of paths.slice(0, -1))
    assert.equal(entries.get('designer/' + path), 'asset ' + new URL(path, import.meta.url).href);
});

test('editable ZIP rejects broken downloads and invalid input before returning a file', async (t) => {
  const mock = t.mock.method(
    globalThis,
    'fetch',
    async () => new Response('missing', { status: 404 }),
  );
  await assert.rejects(zipEditable('', {}), TypeError);
  await assert.rejects(zipEditable('<p>A</p>', null), TypeError);
  assert.equal(mock.mock.callCount(), 0);
  await assert.rejects(zipEditable('<p>A</p>', {}), /Could not fetch/);
  mock.mock.mockImplementation(async () => new Response('<!doctype html>'));
  await assert.rejects(zipEditable('<p>A</p>', {}), /Missing designer/);
});

test('editable exports mark the designer exactly once across repeated exports', async (t) => {
  let editor = '<!doctype html><html lang="en"></html>';
  t.mock.method(
    globalThis,
    'fetch',
    async (url) => new Response(url.pathname.endsWith('.html') ? editor : '/* local */'),
  );
  for (let i = 0; i < 2; i++) {
    const blob = await zipEditable('<html lang="en"></html>', {});
    const files = extract(Buffer.from(await blob.arrayBuffer()));
    assert.equal(files.get('index.html'), '<html lang="en"></html>');
    editor = files.get('designer/index.html');
    assert.equal(editor, '<!doctype html><html data-published="true" lang="en"></html>');
  }
});
