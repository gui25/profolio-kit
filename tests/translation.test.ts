import './fixtures/portuguese.ts';
import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { mkdtemp, rm, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ollama, translator, model, type Engine } from '../studio/translation/engine.ts';
import { translateMdx } from '../studio/translation/markup.ts';
import { translationService, type Manifest, type Scope } from '../studio/translation/service.ts';
import { createApi } from '../studio/api.ts';
import { repository } from '../studio/store.ts';
import { loadSite, saveSite } from '../src/site/storage.ts';
import { resolveLocale } from '../src/site/content.ts';
import { metadata } from '../src/meta.ts';
import { entryMetadata } from '../src/publishing/metadata.ts';
import { renderMdx } from '../src/publishing/mdx.ts';
import { documentSchema } from '../src/publishing/content.ts';

const pt = 'pt-BR';
const profile = { kind: 'site' } as const;
const source = documentSchema.parse({
  kind: 'blog',
  locale: pt,
  slug: 'cores',
  status: 'published',
  title: 'Cores',
  description: 'Meu artigo',
  seoTitle: 'Cores em CSS',
  seoDescription: 'Aprenda a usar cores',
  tags: ['CSS', 'React'],
  date: '2026-12-21',
  cover: '',
  body: '## Título\n\nUm **exemplo** e `const a = 1`. [Visite](https://example.org)\n\n```ts\nconst title = "Olá";\n```\n\n<Callout>\n  Nota útil\n</Callout>\n\n<ButtonLab />',
});
const scope: Scope = { kind: source.kind, slug: source.slug };
const freshSignal = () => new AbortController().signal;
const english: Record<string, string> = {
  Cores: 'Colors',
  'Cores em CSS': 'Colors in CSS',
  'Meu artigo': 'My article',
  'Aprenda a usar cores': 'Learn to use colors',
  Título: 'Heading',
  'Nota útil': 'Useful note',
  Visite: 'Visit',
};
async function setup(t: TestContext, custom?: Engine) {
  const base = await mkdtemp(join(tmpdir(), 'studio-i18n-'));
  t.after(() => rm(base, { recursive: true, force: true }));
  const requests: string[] = [];
  const adapter: Engine = custom ?? {
    available: async () => true,
    translate: async (text, locale) => {
      requests.push(text);
      return locale === 'en' && Object.hasOwn(english, text) ? english[text] : locale + ' ' + text;
    },
  };
  const service = translationService(base, adapter);
  const store = repository(base);
  async function sync(where: Scope, id: string, reset?: string) {
    const { version, rows } = await service.inspect(where);
    const row = rows.find((r) => r.id === id)!;
    return service.apply({ scope: where, target: id, version, revision: row.revision, reset });
  }
  return { base, store, requests, service, sync, adapter };
}

test('the free local adapter uses the pinned loopback model and requests the correct Chinese script', async () => {
  const hits: string[] = [];
  const engine = ollama(async (url, opts) => {
    const endpoint = String(url);
    hits.push(endpoint);
    assert.equal(opts?.redirect, 'error');
    if (endpoint.endsWith('/tags')) return Response.json({ models: [{ name: model }] });
    const body = JSON.parse(String(opts?.body));
    assert.equal(body.model, 'translategemma:4b');
    assert.equal(body.stream, false);
    assert.ok(body.messages[0].content.endsWith('\n\n\nOlá'));
    assert.ok(body.messages[0].content.includes('pt-BR'));
    assert.ok(body.messages[0].content.includes(hits.length === 2 ? 'zh-Hans' : 'zh-Hant'));
    return Response.json({ done: true, message: { content: '你好' } });
  });
  assert.ok(await engine.available());
  for (const target of ['zh-CN', 'zh-TW'])
    assert.equal(await engine.translate('Olá', target, freshSignal()), '你好');
  assert.deepEqual(
    hits,
    ['tags', 'chat', 'chat'].map((k) => 'http://127.0.0.1:11434/api/' + k),
  );
  const broken = ollama(async () =>
    Response.json({ done: true, done_reason: 'length', message: { content: 'partial' } }),
  );
  await assert.rejects(broken.translate('teste', 'en', freshSignal()), /translationError/);
});
test('one Portuguese edit reaches 29 profiles, including SEO and social metadata', async (t) => {
  const { base, service } = await setup(t);
  const original = await loadSite(base);
  const site = original.site;
  assert.ok(
    (await service.inspect(profile)).rows.every((row) => !row.pending && !row.manual.length),
  );
  site.texts[pt].intro = 'Olá, trabalho com interfaces.';
  Object.assign(site.seo[pt], {
    title: 'Cores em CSS',
    description: 'Aprenda a usar cores',
    shareTitle: 'Cores',
    shareDescription: 'Meu artigo',
  });
  const saved = await saveSite(base, site, original.version);
  const plan = await service.inspect(profile);
  assert.equal(plan.rows.length, 29);
  let version = saved.version;
  for (const row of plan.rows) {
    assert.equal(row.pending, 5);
    ({ version } = await service.apply({ scope: profile, target: row.id, version, revision: '' }));
  }
  const translated = (await loadSite(base)).site;
  assert.equal(translated.texts[pt].intro, site.texts[pt].intro);
  assert.equal(translated.seo.en.title, 'Colors in CSS');
  assert.ok(
    metadata(resolveLocale(translated, 'en'), []).includes('property="og:title" content="Colors"'),
  );
  for (const row of (await service.inspect(profile)).rows) {
    assert.equal(row.pending, 0);
    assert.ok(translated.texts[row.id].intro.startsWith(row.id));
    assert.equal(translated.texts[row.id].role, site.texts[row.id].role);
    assert.equal(translated.texts[row.id].language, site.texts[row.id].language);
  }
});
test('manual fields survive reordering, a restart and another save until explicitly reset', async (t) => {
  const { base, adapter, service, sync } = await setup(t);
  const initial = await loadSite(base);
  const row = initial.site.jobs[0];
  row.values[pt].summary = 'Descrição inicial.';
  row.values.en.title = 'Edited by the author';
  initial.site.seo.en.title = 'Protected title';
  initial.site.seo[pt].title = 'Cores';
  await saveSite(base, initial.site, initial.version);
  await sync(profile, 'en');
  const next = await loadSite(base);
  next.site.jobs.reverse();
  const current = next.site.jobs.at(-1)!;
  current.values.en.summary = 'Human translation';
  current.values[pt].summary = 'Descrição mais recente.';
  current.values[pt].title = 'Primeiro cargo';
  next.site.seo[pt].description = 'Meu artigo';
  await saveSite(base, next.site, next.version);
  await sync(profile, 'en');
  const after = await loadSite(base);
  assert.equal(after.site.seo.en.title, 'Protected title');
  assert.equal(after.site.seo.en.description, 'My article');
  assert.equal(after.site.jobs.at(-1)?.values.en.title, 'Edited by the author');
  assert.equal(after.site.jobs.at(-1)?.values.en.summary, 'Human translation');
  const reopened = translationService(base, adapter);
  const en = (await reopened.inspect(profile)).rows.find((r) => r.id === 'en')!;
  assert.deepEqual(
    en.manual.map((f) => f.key),
    ['seo.title', 'job.job-0.title', 'job.job-0.summary'],
  );
  await sync(profile, 'en', 'seo.title');
  assert.equal((await loadSite(base)).site.seo.en.title, 'Colors');
  await assert.rejects(
    service.apply({ scope: profile, target: 'en', version: initial.version, revision: '' }),
    /conflict/,
  );
});
test('MDX is translated as text with code, URLs, components, tables and alternative text preserved', async (t) => {
  const { requests, adapter } = await setup(t);
  const translate = translator(adapter)('en', freshSignal());
  const input =
    source.body +
    '\n\n![Exemplo](https://example.org/image.png)\n\n| Nome | Idade |\n|---|---|\n| Ana | 32 |\n\n> Primeira linha\n> Outra linha';
  const output = await translateMdx(input, translate, freshSignal());
  assert.ok(output.includes('## Heading'));
  assert.ok(output.includes('[Visit](https://example.org)'));
  assert.ok(output.includes('![en Exemplo](https://example.org/image.png)'));
  assert.ok(output.includes('`const a = 1`'));
  assert.ok(output.includes('```ts\nconst title = "Olá";\n```'));
  assert.ok(output.includes('<ButtonLab />'));
  assert.ok(output.includes('> en Outra linha'));
  assert.ok(output.includes('Useful note'));
  assert.ok(
    !requests.some((v) => v.includes('https://') || v.includes('const') || v.includes('ButtonLab')),
  );
  const escaped = await translateMdx(
    'texto',
    async () => '<ButtonLab /> {code} [link](url)',
    freshSignal(),
  );
  assert.doesNotMatch(await renderMdx(escaped), /data-lab|<a |<script/);
});
for (const kind of ['blog', 'portfolio'] as const)
  test(
    kind + ' keeps a manual title and updates only the translated machine-owned fields',
    async (t) => {
      const { store, sync, service, requests } = await setup(t);
      const where = { ...scope, kind };
      const original = await store.save({ entry: { ...source, kind } });
      await sync(where, 'en');
      const first = (await store.list()).entries.find((d) => d.entry.locale === 'en')!;
      assert.equal(first.entry.title, 'Colors');
      assert.equal(first.entry.seoDescription, 'Learn to use colors');
      assert.ok(first.entry.body.includes('## Heading'));
      assert.deepEqual(first.entry.tags, ['CSS', 'React']);
      assert.ok(
        entryMetadata(resolveLocale((await loadSite()).site, 'en'), first.entry, [
          original.entry,
          first.entry,
        ]).includes('hreflang="pt-BR"'),
      );
      await store.save({
        entry: { ...first.entry, title: 'Manual title' },
        original: { ...first.entry, version: first.version },
      });
      await store.save({
        entry: { ...original.entry, title: 'Título', seoTitle: 'Cores novas' },
        original: { ...original.entry, version: original.version },
      });
      requests.length = 0;
      await sync(where, 'en');
      const updated = (await store.list()).entries.find((r) => r.entry.locale === 'en')!;
      assert.equal(updated.entry.title, 'Manual title');
      assert.equal(updated.entry.seoTitle, 'en Cores novas');
      assert.deepEqual(requests, ['Cores novas']);
      await store.remove({ ...updated.entry, version: updated.version });
      assert.equal((await service.inspect(where)).rows.find((r) => r.id === 'en')?.removed, true);
      await assert.rejects(sync(where, 'en'), /conflict/);
    },
  );
test('stale overrides, invalid targets, cancellations and missing engines leave originals intact', async (t) => {
  const { store, service, base, adapter } = await setup(t, {
    available: async () => false,
    translate: async () => {
      throw Error('offline');
    },
  });
  const entry = await store.save({ entry: source });
  const api = createApi(base, async () => {}, adapter);
  const post = (name: string, input: unknown, signal?: AbortSignal) =>
    api(
      '/api/' + name,
      {
        headers: { 'content-type': 'application/json' },
        async *[Symbol.asyncIterator]() {
          yield Buffer.from(JSON.stringify(input));
        },
      },
      signal,
    );
  const plan = (await post('translations', scope)) as Manifest;
  assert.equal(plan.available, false);
  const data = { scope, target: 'en', version: entry.version, revision: '' };
  await assert.rejects(post('translate', data), /offline/);
  await assert.rejects(post('translate', { ...data, target: 'pt-BR' }));
  await assert.rejects(post('translate', { ...data, target: '../../' }));
  await assert.rejects(post('translate', { ...data, scope: { kind: 'blog', slug: '../x' } }));
  await assert.rejects(post('translate', data, AbortSignal.abort()));
  assert.deepEqual((await store.list()).entries, [entry]);
  assert.equal((await service.inspect(scope)).rows.length, 29);
});
test('translation memory stores only fingerprints outside the public build', async (t) => {
  const { base, store, sync } = await setup(t);
  await store.save({ entry: source });
  await sync(scope, 'en');
  const record = await readFile(join(base, '.studio/translations/blog-cores.json'), 'utf8');
  assert.doesNotMatch(record, /Cores|Colors|Useful note/);
  const files = await readdir('dist', { recursive: true, encoding: 'utf8' });
  assert.ok(!files.some((f) => /^(translations|\.studio|api|settings\.js)/.test(f)));
});

test('legacy documents accept missing SEO without changing manual content or restoring trashed languages', async (t) => {
  const { store, service, sync } = await setup(t);
  await store.save({ entry: source });
  const legacy = {
    ...source,
    locale: 'en',
    title: 'Carefully reviewed',
    seoTitle: '',
    seoDescription: 'Reviewed metadata',
  };
  await store.save({ entry: legacy });
  const deleted = await store.save({ entry: { ...legacy, locale: 'fr' } });
  await store.remove({ ...deleted.entry, version: deleted.version });
  const { rows } = await service.inspect(scope);
  assert.equal(rows.find((row) => row.id === 'fr')?.removed, true);
  assert.equal(rows.find((row) => row.id === 'en')?.pending, 1);
  await sync(scope, 'en');
  const translated = (await store.list()).entries.find((row) => row.entry.locale === 'en')!;
  assert.deepEqual(translated.entry, { ...legacy, seoTitle: 'Colors in CSS' });
  await store.save({
    entry: { ...translated.entry, seoTitle: '' },
    original: { ...translated.entry, version: translated.version },
  });
  const en = (await service.inspect(scope)).rows.find((row) => row.id === 'en')!;
  assert.equal(en.pending, 0);
  assert.ok(en.manual.some((field) => field.key === 'seoTitle'));
});

test('a stopped translation cannot write partial content and the next run only fills the gaps', async (t) => {
  const controller = new AbortController();
  const { store, base, service, requests } = await setup(t);
  await store.save({ entry: source });
  const { version } = await service.inspect(scope);
  const task = { scope, version, revision: '', target: 'en' };
  const interrupted = translationService(base, {
    available: async () => true,
    translate: async (value) => {
      if (value === 'Meu artigo') controller.abort();
      return 'en ' + value;
    },
  });
  await assert.rejects(interrupted.apply(task, controller.signal), { name: 'AbortError' });
  assert.equal((await store.list()).entries.length, 1);
  await service.apply(task);
  const before = (await store.list()).entries.find((item) => item.entry.locale === 'en')!;
  const custom = await store.save({
    entry: { ...before.entry, body: 'Manual prose and `code`.' },
    original: { ...before.entry, version: before.version },
  });
  const updated = await store.save({
    entry: { ...source, body: 'Outro corpo', seoDescription: 'Uma descrição atualizada' },
    original: { ...source, version },
  });
  requests.length = 0;
  await service.apply({ ...task, revision: custom.version, version: updated.version });
  assert.deepEqual(requests, ['Uma descrição atualizada']);
  const saved = (await store.list()).entries.find((item) => item.entry.locale === 'en')!;
  assert.equal(saved.entry.body, custom.entry.body);
  assert.equal(saved.entry.seoDescription, 'en Uma descrição atualizada');
});
