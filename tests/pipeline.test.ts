import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parse } from 'yaml';
import { sourceLocale } from '../studio/translation/source.ts';
import { targets } from '../studio/translation/fields.ts';
const workflow = parse(await readFile('.github/workflows/ci.yml', 'utf8'));
test('only an opted-in main branch can publish on Pages', () => {
  const { verify, publish } = workflow.jobs;
  assert.equal(publish.needs, 'verify');
  assert.deepEqual(workflow.permissions, { contents: 'read' });
  assert.deepEqual(publish.permissions, { 'id-token': 'write', pages: 'write' });
  const config = verify.steps.find((step: { id: string }) => step.id === 'pages');
  for (const condition of [
    "github.ref == 'refs/heads/main'",
    "github.event_name != 'pull_request'",
    "vars.PAGES_MODE == 'portfolio'",
    "vars.PAGES_MODE == 'showcase'",
  ]) {
    assert.ok(publish.if.includes(condition));
    assert.ok(config.if.includes(condition));
  }
  assert.equal(verify.steps.at(-1).with.path, '_site/');
  assert.equal(publish.steps.length, 1);
  for (const step of [...verify.steps, ...publish.steps])
    if (step.uses) assert.match(step.uses, /^actions\/[a-z-]+@[a-f0-9]{40}$/);
});
test('the editor excludes the source language and covers every other language', () => {
  assert.equal(targets.length, 29);
  assert.ok(!targets.includes(sourceLocale));
  if (!process.env.STUDIO_SOURCE_LOCALE) assert.equal(sourceLocale, 'en');
});
