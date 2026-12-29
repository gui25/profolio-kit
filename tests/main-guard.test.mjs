import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';

test('local guard checks every destination and preserves existing hooks', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'portfolio-guard-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  /** @type {NodeJS.ProcessEnv} */
  const env = {
    ...process.env,
    CI: '',
    VERCEL: '',
    GITHUB_ACTIONS: '',
    GIT_CONFIG_GLOBAL: join(cwd, 'empty'),
    GIT_CONFIG_NOSYSTEM: '1',
  };
  for (const key of Object.keys(env))
    if (/^GIT_(DIR|WORK_TREE|INDEX_FILE|COMMON_DIR|OBJECT_DIRECTORY)$/.test(key)) delete env[key];
  function run(/** @type {string} */ command, /** @type {string[]} */ args, extra = {}) {
    return spawnSync(command, args, { cwd, env: { ...env, ...extra }, encoding: 'utf8' });
  }
  function git(/** @type {string[]} */ ...args) {
    const r = run('git', args);
    assert.equal(r.status, 0, r.stderr);
  }
  git('init', '--bare', 'remote.git');
  git('init', '-b', 'topic', '.');
  git(
    '-c',
    'user.name=Test',
    '-c',
    'user.email=test@example.invalid',
    'commit',
    '--allow-empty',
    '-m',
    'base',
  );
  git('push', 'remote.git', 'HEAD:refs/heads/main');
  git(
    '-c',
    'user.name=Test',
    '-c',
    'user.email=test@example.invalid',
    'commit',
    '--allow-empty',
    '-m',
    'change',
  );
  const hook = join(cwd, '.git/hooks/pre-push');
  function install(extra = {}) {
    const result = run(process.execPath, [resolve('scripts/install-main-guard.mjs')], extra);
    assert.equal(result.status, 0, result.stderr);
  }
  for (const key of ['CI', 'VERCEL', 'GITHUB_ACTIONS']) {
    install({ [key]: '1' });
    assert.equal(existsSync(hook), false);
  }
  git('config', 'core.hooksPath', 'custom');
  install();
  assert.equal(existsSync(hook), false);
  git('config', '--unset', 'core.hooksPath');
  install();
  install();
  git('push', 'remote.git', 'topic');
  for (const refs of [
    ['HEAD:main'],
    ['+HEAD:main'],
    [':main'],
    ['HEAD:refs/heads/other', 'HEAD:main'],
  ]) {
    const result = run('git', ['push', 'remote.git', ...refs]);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Direct pushes to main/);
  }
  git('push', 'remote.git', 'HEAD:refs/tags/main');
  writeFileSync(hook, 'custom');
  install();
  assert.equal(readFileSync(hook, 'utf8'), 'custom');
});
