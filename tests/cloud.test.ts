import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { handler } from '../apps/studio/handler.ts';
import { sessions, configuration, sessionCookie } from '../apps/studio/session.ts';
import { connect } from '../apps/studio/github.ts';
import { githubWorkspace } from '../apps/studio/workspace.ts';
import { filesystem, type Tree, type RevisionStore } from '../packages/storage/index.ts';
import { readLocales } from '../src/locales.ts';
import labels from '../apps/studio/messages.json' with { type: 'json' };
import sharp from 'sharp';

const config = {
  STUDIO_SESSION_KEY: randomBytes(32).toString('hex'),
  STUDIO_OWNER_ID: '42',
  STUDIO_ORIGIN: 'https://studio.example.org',
  STUDIO_REPOSITORY: 'owner/portfolio',
  STUDIO_CLIENT_ID: 'client',
  STUDIO_CLIENT_SECRET: randomBytes(24).toString('hex'),
};
const env = { ...config, VERCEL_ENV: 'production' };
const id = () => randomBytes(20).toString('hex');
function memory() {
  const first = id(),
    heads = new Map([['main', first]]);
  const trees = new Map<string, Tree>([[first, new Map()]]);
  const blobs = new Map<string, Buffer>();
  const git: RevisionStore = {
    async head(branch) {
      return heads.get(branch) ?? null;
    },
    async tree(sha) {
      return new Map(trees.get(sha)!);
    },
    async read(sha) {
      return blobs.get(sha)!;
    },
    async create(branch, from) {
      assert.ok(!heads.has(branch));
      heads.set(branch, from);
    },
    async commit(branch, parent, patch) {
      if (heads.get(branch) !== parent) throw Error('conflict');
      const next = id(),
        tree = new Map(trees.get(parent)!);
      for (const [path, data] of patch) {
        if (data === null) {
          assert.ok(tree.delete(path));
          continue;
        }
        const hash = id();
        tree.set(path, hash);
        blobs.set(hash, data);
      }
      trees.set(next, tree);
      heads.set(branch, next);
      return next;
    },
  };
  return { git, first, main: () => trees.get(heads.get('main')!)! };
}

test('Cloud Studio has matching languages and requires explicit production configuration', () => {
  assert.deepEqual(
    Object.keys(labels).sort(),
    readLocales()
      .map((l) => l.id)
      .sort(),
  );
  for (const words of Object.values(labels))
    assert.deepEqual(Object.keys(words), Object.keys(labels.en));
  assert.equal(configuration({ ...env, VERCEL_ENV: 'preview' }), null);
  assert.equal(configuration({ ...env, STUDIO_SESSION_KEY: '' }), null);
  assert.equal(configuration({ ...env, STUDIO_ORIGIN: 'http://example.org' }), null);
  assert.deepEqual(configuration(env), config);
});
test('OAuth uses single-origin PKCE, checks state, seals tokens and expires them', async () => {
  let now = 0;
  const auth = sessions(config, () => now);
  const challenge = auth.begin();
  const params = new URL(challenge.url).searchParams;
  assert.equal(params.get('code_challenge_method'), 'S256');
  assert.equal(params.get('redirect_uri'), config.STUDIO_ORIGIN + '/api/studio');
  const exchange = new URLSearchParams({ code: 'test', state: 'wrong' });
  const mock: typeof fetch = async (url, init) => {
    assert.equal(url, 'https://github.com/login/oauth/access_token');
    assert.equal((init!.body as URLSearchParams).get('code_verifier')?.length, 43);
    return Response.json({ access_token: 'temporary-token' });
  };
  await assert.rejects(auth.exchange(exchange, challenge.cookie, mock), /auth/);
  exchange.set('state', params.get('state')!);
  const token = await auth.exchange(exchange, challenge.cookie, mock);
  const cookie = auth.issue(token);
  assert.match(cookie, /Secure; HttpOnly; SameSite=Lax/);
  assert.ok(!cookie.includes(token));
  assert.equal(auth.token(cookie), token);
  assert.throws(
    () => auth.token(cookie.replace(sessionCookie + '=', sessionCookie + '=A')),
    /auth/,
  );
  assert.throws(
    () => sessions({ ...config, STUDIO_OWNER_ID: '9' }, () => now).token(cookie),
    /auth/,
  );
  now = 3600001;
  assert.throws(() => auth.token(cookie), /auth/);
});
test('GitHub authorization is bound to one private copy and atomic commits name their parent', async () => {
  const repo = config.STUDIO_REPOSITORY,
    parent = id(),
    child = id();
  const info = {
    private: true,
    full_name: repo,
    owner: { id: 42 },
    permissions: { push: true },
    default_branch: 'main',
  };
  const mock: typeof fetch = async (url, init) => {
    if (String(url).endsWith('/user')) return Response.json({ id: 42 });
    if (String(url).endsWith('/graphql')) {
      const { input } = JSON.parse(String(init!.body)).variables;
      assert.equal(input.expectedHeadOid, parent);
      assert.equal(input.branch.repositoryNameWithOwner, repo);
      assert.equal(input.fileChanges.additions[0].contents, 'YWJj');
      return Response.json({ data: { createCommitOnBranch: { commit: { oid: child } } } });
    }
    return Response.json(info);
  };
  await assert.rejects(connect(repo, '43', 'token', mock), /auth/);
  const git = await connect(repo, '42', 'token', mock);
  assert.equal(
    await git.commit(
      'main',
      parent,
      new Map([['content/site.json', Buffer.from('abc')]]),
      'Publish',
    ),
    child,
  );
  info.private = false;
  await assert.rejects(connect(repo, '42', 'token', mock), /repository/);
});
test('Local workspace serializes writes even after a failure', async () => {
  const workspace = filesystem('.');
  const order: number[] = [];
  const a = workspace.run('save', async () => {
    await Promise.resolve();
    order.push(1);
    throw Error('failure');
  });
  const b = workspace.run('save', async () => {
    order.push(2);
  });
  await assert.rejects(a);
  await b;
  assert.deepEqual(order, [1, 2]);
});
test('Serverless requests preserve draft CRUD, uploads, profile, trash and reviewed publication', async (t) => {
  const { git, first, main } = memory();
  const server = createServer(handler(env, async () => git));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.close();
  });
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const url = 'http://127.0.0.1:' + address.port + '/api/studio?op=';
  const headers = {
    origin: config.STUDIO_ORIGIN,
    host: new URL(config.STUDIO_ORIGIN).host,
    'x-studio': 'cloud',
    cookie: sessions(config).issue('user-token'),
    'content-type': 'application/json',
  };
  // Node's fetch sets Host itself, so simulate the production reverse proxy before dispatch.
  const listener = server.listeners('request')[0];
  server.removeAllListeners('request');
  server.on('request', (req, res) => {
    req.headers.host = headers.host;
    listener.call(server, req, res);
  });
  async function send(action: string, data: unknown = {}, override: Record<string, string> = {}) {
    return fetch(url + action, {
      method: 'POST',
      headers: { ...headers, ...override },
      body: data instanceof Buffer ? new Uint8Array(data) : JSON.stringify(data),
    });
  }
  async function post(action: string, data: unknown = {}, override: Record<string, string> = {}) {
    const response = await send(action, data, override);
    const value = await response.json();
    assert.equal(response.status, 200, action + ' ' + value.error);
    return value;
  }
  assert.equal((await send('list', {}, { cookie: '' })).status, 401);
  assert.equal((await send('save', {}, { origin: 'https://other.example.org' })).status, 403);
  assert.equal((await send('build')).status, 404);
  assert.equal((await post('list')).entries.length, 0);
  const { site, version } = await post('site-snapshot');
  site.name = 'Cloud test';
  const bytes = await sharp({ create: { width: 3, height: 3, channels: 3, background: 'red' } })
    .png()
    .toBuffer();
  const upload = await post('image', bytes, { 'content-type': 'image/png' });
  assert.equal(
    (await sharp(await githubWorkspace(git).media(upload.url)).metadata()).format,
    'webp',
  );
  site.logo = upload.url;
  await post('site-save', { site, version });
  const old = await post('review');
  const entry = {
    kind: 'blog',
    slug: 'demo',
    locale: 'en',
    title: 'Test',
    status: 'published',
    body: '## Demo\n\n<GridLab />',
    description: 'An article',
    date: '2026-01-01',
    tags: [],
    cover: '',
  };
  const saved = await post('save', { entry });
  assert.equal((await post('list')).entries[0].entry.title, 'Test');
  assert.equal(await git.head('main'), first);
  assert.equal((await send('publish', old)).status, 409);
  const review = await post('review');
  assert.equal(review.changes.length, 3);
  const { sha } = await post('publish', review);
  assert.equal(await git.head('main'), sha);
  assert.equal(main().size, 3);
  assert.equal((await post('review')).changes.length, 0);
  const ref = { ...entry, version: saved.version };
  const removed = await post('remove', ref);
  assert.equal((await post('list')).deleted.length, 1);
  assert.equal((await post('review')).changes[0].action, 'delete');
  await post('restore', removed);
  assert.equal((await post('list')).entries.length, 1);
  await post('save', { entry: { ...entry, title: 'Updated' }, original: ref });
  assert.equal((await send('remove', ref)).status, 409);
  assert.equal((await send('save', { entry: { ...entry, slug: '../bad' } })).status, 400);
  assert.ok([...main().keys()].every((path) => path.startsWith('content/')));
  await git.commit(
    'main',
    sha,
    new Map([['content/blog/en/demo.mdx', Buffer.from('external edit')]]),
    'External edit',
  );
  assert.equal((await send('review')).status, 409);
});
test('Studio ignores files outside the content contract and rejects a forged journal', async () => {
  const { git, first } = memory();

  const workspace = githubWorkspace(git);
  await workspace.run('save', async (dir) => {
    await writeFile(join(dir, 'package.json'), '{}');
  });
  assert.equal(await git.head('profolio-studio'), null);
  await git.create('profolio-studio', first);
  await git.commit(
    'profolio-studio',
    first,
    new Map([['.profolio/pending.json', Buffer.from('{"package.json":null}')]]),
    'Invalid input',
  );
  await assert.rejects(workspace.review());
});
