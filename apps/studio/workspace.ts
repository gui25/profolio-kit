import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { z } from 'zod';
import {
  isolated,
  type Workspace,
  type RevisionStore,
  type Tree,
  type Patch,
  type Operation,
} from '../../packages/storage/index.ts';
import { loadSite, siteFiles } from '../../src/site/storage.ts';
import { readEntries } from '../../src/publishing/content.ts';
import { renderMdx } from '../../src/publishing/mdx.ts';
import { oid } from './github.ts';

const branch = 'profolio-studio';
const journal = '.profolio/pending.json';
const text =
  /^content\/(?:site\.json|(?:blog|portfolio)\/[a-z]{2}(?:-[A-Z]{2})?\/[a-z0-9-]{1,90}\.mdx)$/;
const media = /^content\/media\/[a-z0-9-]{1,100}\.(?:webp|pdf)$/;
const internal =
  /^\.studio\/(?:trash\/[a-f0-9-]{36}|translations\/(?:profile|(?:blog|portfolio)-[a-z0-9-]{1,90}))\.json$/;
const content = (path: string) => text.test(path) || media.test(path);
const entries = z.record(z.string().refine(content), oid.nullable());
const review = z.object({ main: oid, draft: oid });
const writes = new Set(['save', 'remove', 'restore', 'site-save', 'translate', 'image', 'resume']);
const detached = new Set(['blocks', 'face']);
const limited = (route: string, path: string) =>
  route === 'site-snapshot' || route === 'preview' || route === 'site-save'
    ? path === 'content/site.json' || media.test(path)
    : true;

async function batch<T>(items: T[], job: (item: T) => Promise<void>) {
  for (let i = 0; i < items.length; i += 5) await Promise.all(items.slice(i, i + 5).map(job));
}
async function snapshot(store: RevisionStore) {
  const [main, draft] = await Promise.all([store.head('main'), store.head(branch)]);
  if (!main) throw Error('repository');
  const [live, stage] = await Promise.all([
    store.tree(main),
    draft ? store.tree(draft) : Promise.resolve(new Map<string, string>()),
  ]);
  const id = stage.get(journal);
  const pending = entries.parse(id ? JSON.parse((await store.read(id)).toString()) : {});
  const files: Tree = new Map([...live].filter(([path]) => content(path)));
  for (const [path, id] of stage) if (internal.test(path)) files.set(path, id);
  // A published path may still have a journal entry after an interrupted cleanup.
  // A newer upstream version must never be silently replaced by a stale draft.
  for (const [path, base] of Object.entries(pending)) {
    const next = stage.get(path);
    if (live.get(path) === next) {
      delete pending[path];
      continue;
    }
    if ((live.get(path) ?? null) !== base) throw Error('conflict');
    if (next) files.set(path, next);
    else files.delete(path);
  }
  return { main, draft, live, stage, pending, files };
}
type Snapshot = Awaited<ReturnType<typeof snapshot>>;

async function hydrate(store: RevisionStore, state: Snapshot, dir: string, route: string) {
  const before = new Map<string, Buffer>();
  let bytes = 0;
  const paths = [...state.files].filter(([path]) => limited(route, path));
  if (paths.length > 2000) throw Error('size');
  await batch(paths, async ([path, id]) => {
    // Uploaded media is immutable. Only presence is needed for site validation.
    const data = media.test(path) ? Buffer.alloc(0) : await store.read(id);
    bytes += data.length;
    if (bytes > 24000000) throw Error('size');
    before.set(path, data);
    const file = join(dir, path);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, data);
  });
  return before;
}
async function diff(dir: string, before: Map<string, Buffer>) {
  const patch: Patch = new Map();
  const paths = new Set(await readdir(dir, { recursive: true }));
  for (const path of before.keys()) if (!paths.has(path)) patch.set(path, null);
  for (const path of paths) {
    if (!content(path) && !internal.test(path)) continue;
    const value = await readFile(join(dir, path));
    if (media.test(path) && value.length > 4000000) throw Error('size');
    if (!before.get(path)?.equals(value)) patch.set(path, value);
  }
  return patch;
}

async function save(store: RevisionStore, state: Snapshot, changes: Patch) {
  if (!changes.size) return;
  for (const [path, value] of changes) {
    if (content(path) && !Object.hasOwn(state.pending, path))
      state.pending[path] = state.live.get(path) ?? null;
    if (value === null && !state.stage.has(path) && state.draft) changes.delete(path);
  }
  changes.set(journal, Buffer.from(JSON.stringify(state.pending)));
  if (!state.draft) await store.create(branch, state.main);
  await store.commit(branch, state.draft ?? state.main, changes, 'Save Studio changes');
}

async function validate(dir: string, files: Tree) {
  const { site } = await loadSite(dir);
  const required = siteFiles(site);
  for (const doc of await readEntries(join(dir, 'content'))) {
    if (doc.status === 'draft') continue;
    if (!site.texts[doc.locale]) throw Error('language');
    await renderMdx(doc.body);
    for (const hit of (doc.cover + ' ' + doc.body).matchAll(/\/media\/[a-z0-9-]+\.webp/g))
      required.add(hit[0]);
  }
  for (const path of required) if (!files.has('content' + path)) throw Error('invalid');
}

export function githubWorkspace(store: RevisionStore) {
  const workspace: Workspace = {
    async run<T>(route: string, operation: Operation<T>) {
      if (detached.has(route)) return isolated(operation);
      const state = await snapshot(store);
      return isolated(async (dir) => {
        const before = await hydrate(store, state, dir, route);
        const result = await operation(dir);
        if (writes.has(route)) await save(store, state, await diff(dir, before));
        return result;
      });
    },
  };
  return {
    ...workspace,
    async media(url: string) {
      if (!media.test('content' + url)) throw Error('invalid');
      const id = (await snapshot(store)).files.get('content' + url);
      if (!id) throw Error('invalid');
      return store.read(id);
    },
    async review() {
      const { main, draft, pending, files } = await snapshot(store);
      return {
        main,
        draft,
        changes: Object.keys(pending)
          .sort()
          .map((path) => ({
            path,
            action: !files.has(path) ? 'delete' : pending[path] ? 'edit' : 'add',
          })),
      };
    },
    async publish(input: unknown) {
      const expected = review.parse(input);
      const state = await snapshot(store);
      if (
        !state.draft ||
        state.main !== expected.main ||
        state.draft !== expected.draft ||
        !Object.keys(state.pending).length
      )
        throw Error('conflict');
      await isolated(async (dir) => {
        await hydrate(store, state, dir, 'publish');
        await validate(dir, state.files);
      });
      const changes: Patch = new Map();
      await batch(Object.keys(state.pending), async (path) => {
        const id = state.files.get(path);
        changes.set(path, id ? await store.read(id) : null);
      });
      if ((await store.head(branch)) !== state.draft) throw Error('conflict');
      const sha = await store.commit('main', state.main, changes, 'Publish portfolio updates');
      // Cleanup is best effort. The main commit succeeded, even if another edit won the race.
      await store
        .commit(
          branch,
          state.draft,
          new Map([[journal, Buffer.from('{}')]]),
          'Record Studio publication',
        )
        .catch(() => {});
      return { sha };
    },
  };
}
