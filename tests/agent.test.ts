import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { parse } from 'yaml';
import { deserialize } from '../src/publishing/content.ts';
import { readLocales } from '../src/locales.ts';
import { sourceLocale } from '../studio/translation/source.ts';

const read = (path: string) => readFileSync(path, 'utf8');
const run = (args: string[], cwd = process.cwd()) =>
  execFileSync(process.execPath, [resolve('scripts/agent.ts'), ...args], {
    cwd,
    encoding: 'utf8',
    stdio: 'pipe',
  });
test('agent workflows have a shared index and readable English instructions', () => {
  const index = read('AGENTS.md');
  assert.match(read('CLAUDE.md'), /@AGENTS.md/);
  const output = run(['list']);
  const folders = readdirSync('.agents/skills');
  assert.ok(folders.length >= 9);
  for (const name of folders) {
    const path = '.agents/skills/' + name + '/SKILL.md';
    const text = read(path);
    const meta = parse(text.split('---')[1]);
    assert.equal(meta.name, name);
    assert.ok(meta.description.length > 25);
    assert.ok(index.includes(path));
    assert.ok(output.includes(meta.description));
    assert.equal(run(['show', name.slice(9)]).trim(), text.trim());
  }
  assert.throws(() => run(['show', '../../package.json']));
});
test('English is the default for source content and the catalog', () => {
  if (!process.env.STUDIO_SOURCE_LOCALE) assert.equal(sourceLocale, 'en');
  assert.equal(readLocales()[0].id, 'en');
  assert.match(read('storybook/.storybook/preview.js'), /language: 'en'/);
  for (const kind of ['blog', 'portfolio']) {
    const root = 'content/' + kind;
    const english = readdirSync(root + '/en');
    for (const locale of readdirSync(root)) {
      for (const file of readdirSync(root + '/' + locale)) {
        if (file.endsWith('.mdx')) assert.ok(english.includes(file), file);
      }
    }
  }
});
test('scaffolding creates schema-valid drafts and refuses invalid or occupied paths', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'profolio-agent-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  for (const kind of ['portfolio', 'blog'] as const) {
    const slug = 'my-page';
    const args = ['draft', kind, slug];
    run(args, cwd);
    const path = join(cwd, 'content', kind, 'en', slug + '.mdx');
    const before = read(path);
    assert.equal(deserialize(before, { kind, slug, locale: 'en' }).status, 'draft');
    assert.throws(() => run(args, cwd));
    assert.equal(read(path), before);
  }
  assert.throws(() => run(['draft', 'blog', '../escape'], cwd));
  assert.throws(() => run(['draft', 'bad', 'entry'], cwd));
});
