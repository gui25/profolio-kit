import './fixtures/portuguese.ts';
import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { configuredEngine } from '../studio/translation/backend.ts';
import { translationService } from '../studio/translation/service.ts';
import { supportFor, translateInBrowser, type NativeAPI } from '../studio/client/native.ts';
import { repository } from '../studio/store.ts';
import { loadSite, saveSite } from '../src/site/storage.ts';
import { createApi } from '../studio/api.ts';
import type { Batch } from '../studio/translation/batch.ts';

const initial = {
  kind: 'blog',
  locale: 'pt-BR',
  slug: 'teclado',
  status: 'published',
  title: 'Teclado',
  description: 'Uma descrição.',
  seoTitle: 'Como testar botões',
  seoDescription: 'Tudo sobre o teclado.',
  date: '2026-12-21',
  tags: ['React'],
  cover: '',
  body: '## Teclado\n\n[Guia](https://example.org) com `const a = 1`.\n\n<ButtonLab />',
};
const scope = { kind: initial.kind, slug: initial.slug };
const signal = () => new AbortController().signal;
async function setup(t: TestContext) {
  const base = await mkdtemp(join(tmpdir(), 'profolio-native-'));
  t.after(() => rm(base, { recursive: true, force: true }));
  const store = repository(base);
  const { version } = await store.save({ entry: initial });
  const mock = async () => {
    throw Error('No network expected');
  };
  const engine = configuredEngine({}, mock);
  const service = translationService(base, engine);
  const task = { scope, target: 'en', version, revision: '' };
  return { base, engine, service, store, task };
}
test('browser discovery probes real availability and keeps the two Chinese scripts distinct', async () => {
  const api: NativeAPI = {
    availability: async ({ sourceLanguage, targetLanguage }) => {
      assert.equal(sourceLanguage, 'pt');
      if (targetLanguage === 'fa') throw Error('unsupported');
      if (targetLanguage === 'zh-Hant') return 'downloadable';
      return ['zh', 'no', 'en'].includes(targetLanguage) ? 'available' : 'unavailable';
    },
    async create() {
      throw Error('Discovery cannot start downloads');
    },
  };
  assert.equal((await supportFor(undefined, ['en'])).size, 0);
  const results = await supportFor(api, ['en', 'zh-TW', 'zh-CN', 'fa', 'ms', 'nb']);
  assert.equal(results.size, 4);
  assert.equal(results.get('zh-TW')?.pair.targetLanguage, 'zh-Hant');
  assert.equal(results.get('zh-CN')?.pair.targetLanguage, 'zh');
  assert.equal(results.get('nb')?.pair.targetLanguage, 'no');
  assert.equal(results.get('zh-TW')?.state, 'downloadable');
});

test('no Ollama, cloud request or key is needed to persist translated articles through the Studio API', async (t) => {
  const { base, engine, store, task } = await setup(t);
  assert.equal(await engine.available(), false);
  const api = createApi(base, async () => {}, engine);
  async function post(path: string, input: unknown) {
    return api('/api/' + path, {
      headers: { 'content-type': 'application/json' },
      async *[Symbol.asyncIterator]() {
        yield Buffer.from(JSON.stringify(input));
      },
    });
  }
  const steps: string[] = [];
  const browser: NativeAPI = {
    availability: async () => 'downloadable',
    async create(options) {
      steps.push('create');
      const events = new EventTarget();
      options.monitor(events);
      events.dispatchEvent(
        Object.assign(new Event('downloadprogress'), { loaded: 0.25, total: 1 }),
      );
      return {
        translate: async (text) => 'EN ' + text,
        destroy: () => steps.push('destroy'),
      };
    },
  };
  const support = (await supportFor(browser, ['en'])).get('en')!;
  const batch = await translateInBrowser(
    browser,
    support,
    async () => {
      steps.push('read');
      const source = (await post('translation-segments', task)) as Batch;
      assert.equal(source.texts.filter((x) => x === 'Teclado').length, 1);
      assert.ok(source.texts.includes(initial.seoTitle));
      assert.doesNotMatch(source.texts.join(' '), /ButtonLab|https:|const a|React/);
      return source;
    },
    signal(),
    (pct) => steps.push(String(pct)),
  );
  assert.deepEqual(steps, ['create', '25', 'read', 'destroy']);
  assert.equal(support.state, 'available');
  await post('translate', { ...task, browser: batch });
  const target = (await store.list()).entries.find((e) => e.entry.locale === 'en')!;
  assert.equal(target.entry.title, 'EN Teclado');
  assert.equal(target.entry.seoDescription, 'EN ' + initial.seoDescription);
  assert.ok(target.entry.body.includes('## EN Teclado'));
  assert.ok(target.entry.body.includes('`const a = 1`'));
  assert.ok(target.entry.body.includes('<ButtonLab />'));
  assert.ok(target.entry.body.includes('https://example.org'));
  assert.equal(target.entry.status, 'published');
});

test('browser commits reject missing, oversized, cross-language and stale results without partial writes', async (t) => {
  const { service, store, task } = await setup(t);
  const source = await service.segments(task);
  for (const texts of [
    [],
    [...source.texts, 'extra'],
    source.texts.map(() => ''),
    source.texts.map(() => 'y'.repeat(10300)),
  ]) {
    await assert.rejects(service.apply({ ...task, browser: { ...source, texts } }));
  }
  await assert.rejects(service.apply({ ...task, target: 'es', browser: source }), /conflict/);
  const original = (await store.list()).entries[0];
  await store.save({
    entry: { ...initial, title: 'Revisado' },
    original: { ...initial, version: original.version },
  });
  await assert.rejects(service.apply({ ...task, browser: source }), /conflict/);
  assert.equal((await store.list()).entries.length, 1);
});

test('a manual SEO field stays protected while a browser updates another profile field', async (t) => {
  const { service, base } = await setup(t);
  const { site, version } = await loadSite(base);
  site.seo['pt-BR'].title = 'Guia';
  site.seo['pt-BR'].description = 'Um teste';
  site.seo.en.title = 'My guide';
  const saved = await saveSite(base, site, version);
  const task = { scope: { kind: 'site' }, target: 'en', version: saved.version, revision: '' };
  const batch = await service.segments(task);
  assert.deepEqual(batch.texts, ['Um teste']);
  const result = await service.apply({ ...task, browser: { ...batch, texts: ['A test'] } });
  const updated = (await loadSite(base)).site;
  assert.equal(updated.seo.en.title, 'My guide');
  assert.equal(updated.seo.en.description, 'A test');
  const reset = { ...task, version: result.version, reset: 'seo.title' };
  const retry = await service.segments(reset);
  assert.deepEqual(retry.texts, ['Guia']);
  await service.apply({ ...reset, browser: { ...retry, texts: ['Guide'] } });
  assert.equal((await loadSite(base)).site.seo.en.title, 'Guide');
});

test('cancelling native translation releases the browser session', async () => {
  const controller = new AbortController();
  let released = false;
  const api: NativeAPI = {
    availability: async () => 'available',
    async create() {
      return {
        translate: async (text) => {
          controller.abort();
          return text;
        },
        destroy: () => {
          released = true;
        },
      };
    },
  };
  const pair = (await supportFor(api, ['es'])).get('es')!;
  await assert.rejects(
    translateInBrowser(
      api,
      pair,
      async () => ({ texts: ['Olá'], fingerprint: '' }),
      controller.signal,
      () => {},
    ),
    { name: 'AbortError' },
  );
  assert.ok(released);
});

test('the optional Azure adapter requires server configuration and a matching provider on each commit', async (t) => {
  const { base, task, store } = await setup(t);
  const calls: string[] = [];
  const send: typeof fetch = async (url, options) => {
    calls.push(String(url));
    assert.equal(options?.redirect, 'error');
    assert.equal(new Headers(options?.headers).get('Ocp-Apim-Subscription-Key'), 'local-test');
    const items = JSON.parse(String(options?.body)) as { Text: string }[];
    assert.doesNotMatch(JSON.stringify(items), /ButtonLab|example.org|const a|React/);
    return Response.json(
      items.map(({ Text }) => ({ translations: [{ to: 'ms', text: 'ms ' + Text }] })),
    );
  };
  assert.equal(await configuredEngine({ STUDIO_AZURE_KEY: 'local-test' }, send).available(), false);
  assert.equal(await configuredEngine({ STUDIO_TRANSLATOR: 'azure-f0' }, send).available(), false);
  const cloud = configuredEngine(
    { STUDIO_TRANSLATOR: 'azure-f0', STUDIO_AZURE_KEY: 'local-test' },
    send,
  );
  const service = translationService(base, cloud);
  const plan = await service.inspect(scope);
  assert.equal(plan.provider, 'azure');
  assert.doesNotMatch(JSON.stringify(plan), /local-test/);
  const input = { ...task, target: 'ms' };
  await assert.rejects(service.apply(input), /engineOffline/);
  await assert.rejects(service.apply({ ...input, provider: 'ollama' }), /engineOffline/);
  const browser = await service.segments(task);
  await service.apply({ ...task, browser });
  assert.deepEqual(calls, []);
  await service.apply({ ...input, provider: 'azure' });
  assert.deepEqual(calls, [
    'https://api.cognitive.microsofttranslator.com/translate?api-version=3.0&from=pt-br&to=ms',
  ]);
  const ms = (await store.list()).entries.find((e) => e.entry.locale === 'ms')!;
  assert.equal(ms.entry.seoTitle, 'ms ' + initial.seoTitle);
  assert.ok(ms.entry.body.includes('<ButtonLab />'));
});

test('a cloud quota error never publishes an incomplete translation', async (t) => {
  const { base, task, store } = await setup(t);
  const cloud = configuredEngine(
    { STUDIO_TRANSLATOR: 'azure-f0', STUDIO_AZURE_KEY: 'test' },
    async () => new Response(null, { status: 429 }),
  );
  const service = translationService(base, cloud);
  await assert.rejects(
    service.apply({ ...task, target: 'fa', provider: 'azure' }),
    /engineOffline/,
  );
  assert.equal((await store.list()).entries.length, 1);
});
