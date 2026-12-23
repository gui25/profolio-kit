import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, cpSync, rmSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { handle } from '../one-click/server.js';
test('Deploy button builds the reader and locks private storage before login', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'button-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  cpSync('one-click', dir, { recursive: true });
  const sdk = join(dir, 'node_modules/@vercel/blob');
  mkdirSync(sdk, { recursive: true });
  writeFileSync(
    join(sdk, 'index.js'),
    "exports.put=async (name,text,opts)=>({url:'https://example.public.blob.vercel-storage.com/'+name})",
  );
  const env = {
    VERCEL_ENV: 'production',
    VERCEL_URL: 'site.example',
    STUDIO_PASSWORD: 'test-secret-only-for-mock',
    DRAFT_BLOB_READ_WRITE_TOKEN: 'draft-token',
    LIVE_BLOB_READ_WRITE_TOKEN: 'live-token',
  };
  execFileSync(process.execPath, ['deploy.js'], { cwd: dir, env });
  const read = (p) => readFileSync(join(dir, 'site', p), 'utf8');
  assert.match(read('page.js'), /example.public.blob/);
  assert.match(read('designer/index.html'), /login.js/);
  assert.match(read('designer/sync.js'), /x-studio-key/);
  const request = (password) =>
    new Request('https://site.example/api/studio', {
      headers: {
        'x-studio-key': password,
        'x-profolio': 'studio',
        'sec-fetch-site': 'same-origin',
      },
    });
  const store = {
    get: async (_, o) => {
      assert.equal(o.token, 'draft-token');
      return null;
    },
  };
  assert.equal((await handle(request('wrong'), store, env)).status, 401);
  assert.equal((await handle(request(env.STUDIO_PASSWORD), store, env)).status, 200);
});
