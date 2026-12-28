import { readdir, readFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { identity, fileKey, serialize } from '../src/publishing/content.ts';

const [action = 'list', key, slug, ...extra] = process.argv.slice(2);
const root = join(import.meta.dirname, '../.agents/skills');
const names = (await readdir(root)).filter((n) => n.startsWith('profolio-')).sort();
if (action === 'list') {
  for (const name of names) {
    const text = await readFile(join(root, name, 'SKILL.md'), 'utf8');
    console.log(name.slice(9), '—', text.match(/^description: (.+)$/m)?.[1]);
  }
} else if (action === 'show' && names.includes('profolio-' + key) && !slug) {
  console.log(await readFile(join(root, 'profolio-' + key, 'SKILL.md'), 'utf8'));
} else if (action === 'draft' && extra.length === 0) {
  const id = identity.parse({ kind: key, slug, locale: 'en' });
  const file = join('content', fileKey(id));
  const text = serialize({
    ...id,
    title: id.slug.replaceAll('-', ' '),
    description: 'Summarize the problem and outcome.',
    date: new Date().toISOString().slice(0, 10),
    status: 'draft',
    tags: [],
    cover: '',
    url: '',
    repository: '',
    body: '## Context\n\nDescribe the problem.\n\n## Approach\n\nExplain your decisions.\n\n## Outcome\n\nReport verified results.',
  });
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, text, { flag: 'wx' });
  console.log(file);
} else throw Error('Use list, show <workflow> or draft <blog|portfolio> <slug>.');
