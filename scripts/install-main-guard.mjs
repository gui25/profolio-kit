import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const hook = `#!/bin/sh
# profolio-kit main guard
while read -r local_ref local_oid remote_ref remote_oid; do
  if [ "$remote_ref" = refs/heads/main ]; then
    echo "Direct pushes to main are disabled locally. Push a feature branch and open a pull request." >&2
    exit 1
  fi
done
exit 0
`;

function install() {
  if (process.env.CI || process.env.VERCEL || process.env.GITHUB_ACTIONS || !existsSync('.git'))
    return;
  const git = (/** @type {string[]} */ ...args) => spawnSync('git', args, { encoding: 'utf8' });
  const path = git('config', '--get', 'core.hooksPath');
  if (path.status !== 1)
    return console.warn('Skipped main guard. Check Git availability and custom core.hooksPath.');
  const root = git('rev-parse', '--git-common-dir');
  if (root.status !== 0) return console.warn('Skipped main guard. Cannot locate Git directory.');
  const dir = join(root.stdout.trim(), 'hooks');
  const file = join(dir, 'pre-push');
  mkdirSync(dir, { recursive: true });
  try {
    writeFileSync(file, hook, { flag: 'wx', mode: 0o755 });
    console.log('Installed local main guard.');
  } catch (error) {
    if (!(error instanceof Error) || !('code' in error) || error.code !== 'EEXIST') throw error;
    if (readFileSync(file, 'utf8') !== hook)
      console.warn('Kept existing pre-push hook. Review main protection manually.');
  }
}
try {
  install();
} catch (error) {
  console.warn('Could not install local main guard.', String(error));
}
