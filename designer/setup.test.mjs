import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from '../sync/setup.mjs';

const team = 'team_abc';
const args = ['my-profolio', team, '--apply'];
const quiet = () => {};
function mock({ plan = 'hobby', protectedPreview = true, siteState = 'READY' } = {}) {
  const calls = [];
  function run(command, body) {
    calls.push({ command, body });
    const [cmd, path] = command;
    if (path === '/v2/teams/' + team) return { id: team, billing: { plan }, slug: 'test-team' };
    assert.deepEqual(command.slice(-2), ['--scope', 'test-team']);
    if (path === '/v11/projects')
      return {
        ...body,
        id: 'prj_example',
        accountId: team,
        ssoProtection: protectedPreview ? body.ssoProtection : null,
      };
    if (cmd === 'storage') {
      if (path === 'list') return { stores: [] };
      if (path === 'create') {
        const access = command[command.indexOf('--access') + 1];
        return { id: 'store_' + access, access };
      }
      if (path === 'connect') return { applied: true };
    }
    if (path === '/v13/deployments')
      return {
        id: 'dpl_test',
        projectId: body.project,
        url: 'test.vercel.app',
        target: body.target ?? null,
        readyState: body.target ? siteState : 'READY',
      };
    throw Error('Unexpected operation');
  }
  return { run, calls };
}

test('setup dry-run packages the site offline and rejects malformed targets', async () => {
  const { calls, run } = mock();
  await setup(args.slice(0, 2), run, quiet);
  await assert.rejects(setup(['--help', team, '--apply'], run, quiet), /Usage/);
  assert.equal(calls.length, 0);
});

test('setup stops before attaching data to paid or unprotected projects', async () => {
  for (const config of [{ plan: 'pro' }, { protectedPreview: false }]) {
    const { calls, run } = mock(config);
    await assert.rejects(setup(args, run, quiet), /Hobby|protection/);
    assert.ok(!calls.some(({ command }) => command[1] === 'create'));
    if (config.plan) assert.equal(calls.length, 1);
  }
});

test('setup connects separate preview-only OIDC stores and deploys static production first', async () => {
  const { calls, run } = mock();
  await setup(args, run, quiet);
  const connections = calls.filter(({ command }) => command[1] === 'connect');
  assert.equal(connections.length, 2);
  for (const [index, { command }] of connections.entries()) {
    assert.deepEqual(command.slice(2, -2), [
      index ? 'store_public' : 'store_private',
      '--project',
      'prj_example',
      '--environment',
      'preview',
      '--auth',
      'oidc',
      '--prefix',
      index ? 'PUBLISHED' : 'BLOB',
      '--yes',
      '--json',
    ]);
  }
  const deployments = calls
    .filter(({ command }) => command[1] === '/v13/deployments')
    .map((c) => c.body);
  assert.equal(deployments.length, 2);
  const [site, studio] = deployments;
  assert.equal(site.target, 'production');
  assert.equal(studio.target, undefined);
  assert.ok(studio.files.some((f) => f.file === 'api/studio.js'));
  assert.ok(!site.files.some((f) => /^(api|designer)\//.test(f.file)));
  const source = site.files.map((f) => Buffer.from(f.data, 'base64').toString()).join('\n');
  assert.match(source, /public\.public\.blob\.vercel-storage\.com/);
  assert.doesNotMatch(source, /store_private|private\.public\.blob\.vercel-storage\.com/);
});

test('no Studio upload after a failed initial public deployment', async () => {
  const { calls, run } = mock({ siteState: 'ERROR' });
  await assert.rejects(setup(args, run, quiet), /Check deployment/);
  assert.equal(calls.filter((c) => c.command[1] === '/v13/deployments').length, 1);
});
