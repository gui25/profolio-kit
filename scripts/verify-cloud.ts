import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { readdir, readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const root = 'apps/studio/.vercel/output';
const entry = pathToFileURL(resolve(root, 'functions/api/studio.func/index.mjs')).href;
const { handler } = await import(entry);
const server = createServer(handler({}));
server.listen(0, '127.0.0.1');
try {
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const reply = await fetch('http://127.0.0.1:' + address.port + '/api/studio?op=session', {
    method: 'POST',
  });
  assert.equal(reply.status, 503);
  assert.deepEqual(await reply.json(), { error: 'setup' });
} finally {
  server.close();
}
for (const path of ['index.html', 'site/index.html']) {
  const shell = await readFile(root + '/static/' + path, 'utf8');
  assert.match(shell, /data-cloud="pending"/);
  assert.match(shell, /access\.js/);
  assert.doesNotMatch(shell, /src="\/(?:settings|studio)\.js/);
}
for (const [folder, visitor] of [
  ['dist', true],
  [root + '/static', false],
] as const) {
  for (const file of await readdir(folder, { recursive: true })) {
    assert.doesNotMatch(file, /\.mdx$|(^|\/)(?:\.env|\.studio|api|site\.json|\.profolio)(?:\/|$)/);
    if (visitor) assert.doesNotMatch(file, /(?:^|\/)(?:access|settings|studio|cloud)\.(?:js|css)$/);
    if (!/\.(?:html|css|js)$/.test(file)) continue;
    const source = await readFile(folder + '/' + file, 'utf8');
    assert.doesNotMatch(source, /STUDIO_CLIENT_SECRET|STUDIO_SESSION_KEY|__Host-profolio/);
    if (visitor) assert.doesNotMatch(source, /\/api\/studio\?op=|data-cloud="pending"/);
  }
}
console.log('Studio package loaded, setup locked, static outputs isolated.');
