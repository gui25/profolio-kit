// Build separately so the portfolio never imports the Storybook runtime.
import { execFileSync } from 'node:child_process';
import { cp, readFile, rm, writeFile } from 'node:fs/promises';
import { stories } from '../sync/stories.js';

const options = {
  cwd: 'storybook',
  stdio: 'inherit',
  env: {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    CI: 'true',
    STORYBOOK_DISABLE_TELEMETRY: '1',
  },
};
execFileSync(
  'npm',
  ['ci', '--include=dev', '--no-audit', '--no-fund', '--prefer-offline'],
  options,
);
execFileSync('npm', ['run', 'build'], options);
const source = 'storybook/storybook-static';
const { entries } = JSON.parse(await readFile(source + '/index.json', 'utf8'));
for (const { id } of stories)
  if (!entries['profolio-' + id + '--default'] || !entries['profolio-' + id + '--docs'])
    throw Error('Incomplete catalog for ' + id);
await rm(source + '/project.json', { force: true });
await writeFile(source + '/catalog.json', JSON.stringify({ version: 1 }));
const targets = ['dist/storybook'];
if (
  process.env.PROFOLIO_LIVE_STORE ||
  (process.env.STUDIO_PASSWORD && process.env.VERCEL_ENV === 'production')
)
  targets.push('.vercel/output/static/storybook');
for (const target of targets) {
  await rm(target, { force: true, recursive: true });
  await cp(source, target, { recursive: true });
}
console.log('Published static Storybook under /storybook/ for ' + stories.length + ' components.');
