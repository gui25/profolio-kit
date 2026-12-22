import { readLocales } from '../src/locales.ts';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, rename, unlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { z } from 'zod';
import {
  deserialize,
  documentSchema,
  fileKey,
  identity,
  readSources,
  serialize,
  type DocumentEntry,
} from '../src/publishing/content.ts';
import { renderMdx } from '../src/publishing/mdx.ts';

const languages = new Set(readLocales().map((locale) => locale.id));
const handle = identity.extend({ version: z.string() });
const backup = z.object({ entry: documentSchema, deletedAt: z.string() });
const version = (source: string) => createHash('sha256').update(source).digest('hex');

async function create(path: string, content: string) {
  await mkdir(dirname(path), { recursive: true });
  try {
    await writeFile(path, content, { flag: 'wx' });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') throw new Error('duplicateAddress');
    throw error;
  }
}

/** The server serializes writes. A stale editor must never overwrite a newer revision. */
export function repository(base: string) {
  const root = join(base, 'content');
  const trash = join(base, '.studio', 'trash');
  const file = (doc: DocumentEntry) => join(root, fileKey(doc));
  async function current(value: unknown) {
    const ref = handle.parse(value);
    const path = join(root, fileKey(ref));
    const raw = await readFile(path, 'utf8');
    if (version(raw) !== ref.version) throw new Error('conflict');
    return { path, raw, ref };
  }
  async function list() {
    const docs = await readSources(root);
    const entries = docs.map(({ entry, source }) => ({ entry, version: version(source) }));
    await mkdir(trash, { recursive: true });
    const records = await readdir(trash);
    const deleted = await Promise.all(
      records
        .filter((name) => name.endsWith('.json'))
        .map(async (name) => ({
          id: z.uuid().parse(name.slice(0, -5)),
          ...backup.parse(JSON.parse(await readFile(join(trash, name), 'utf8'))),
        })),
    );
    return { entries, deleted: deleted.sort((a, b) => b.deletedAt.localeCompare(a.deletedAt)) };
  }
  async function save(input: unknown) {
    const { entry, original } = z
      .object({ entry: documentSchema, original: handle.nullish() })
      .parse(input);
    if (!languages.has(entry.locale)) throw new Error('language');
    if (entry.status !== 'draft') {
      if (!entry.description || !entry.body.trim()) throw new Error('requiredContent');
      await renderMdx(entry.body);
    }
    const old = original ? await current(original) : null;
    const path = file(entry);
    const contents = serialize(entry);
    if (old?.path === path) {
      const temp = path + '.' + randomUUID() + '.tmp';
      await writeFile(temp, contents, { flag: 'wx' });
      try {
        await rename(temp, path);
      } finally {
        await unlink(temp).catch(() => {});
      }
    } else {
      await create(path, contents);
      if (old) await unlink(old.path);
    }
    return { entry, version: version(contents) };
  }
  async function remove(input: unknown) {
    const { path, ref, raw } = await current(input);
    const entry = deserialize(raw, ref);
    const id = randomUUID();
    await create(
      join(trash, id + '.json'),
      JSON.stringify({ entry, deletedAt: new Date().toISOString() }),
    );
    await unlink(path);
    return { id };
  }
  async function restore(input: unknown) {
    const { id } = z.object({ id: z.uuid() }).parse(input);
    const path = join(trash, id + '.json');
    const { entry } = backup.parse(JSON.parse(await readFile(path, 'utf8')));
    await create(file(entry), serialize(entry));
    await unlink(path);
    return { entry };
  }
  return { list, save, remove, restore };
}

export type Library = Awaited<ReturnType<ReturnType<typeof repository>['list']>>;
export type RecordVersion = Library['entries'][number];
