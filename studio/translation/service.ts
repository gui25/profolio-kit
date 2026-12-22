import { readFile, writeFile, mkdir, rename, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { loadSite, saveSite } from '../../src/site/storage.ts';
import {
  collection,
  slugSchema,
  documentSchema,
  type DocumentEntry,
} from '../../src/publishing/content.ts';
import { applyBatch, extractBatch, batchSchema } from './batch.ts';
import { repository } from '../store.ts';
import { sourceLocale, translator, type Engine } from './engine.ts';
import {
  profileFields,
  documentFields,
  defaultsByTarget,
  applyFields,
  classify,
  targets,
  type Memory,
  type Field,
} from './fields.ts';

const scopeSchema = z.union([
  z.strictObject({ kind: z.literal('site') }),
  z.strictObject({ kind: collection, slug: slugSchema }),
]);
const requestSchema = z.object({
  scope: scopeSchema,
  target: z.string().refine((id) => targets.includes(id)),
  version: z.string(),
  revision: z.string(),
  reset: z.string().max(180).optional(),
});
const commitSchema = requestSchema
  .extend({ browser: batchSchema.optional(), provider: z.enum(['azure', 'ollama']).optional() })
  .strict();
const memorySchema = z.record(
  z.string(),
  z.record(z.string(), z.strictObject({ source: z.string(), output: z.string() })),
);
export type Scope = z.infer<typeof scopeSchema>;
export type Manifest = {
  version: string;
  available: boolean;
  provider?: Engine['provider'];
  rows: LanguageRow[];
};
export type LanguageRow = {
  id: string;
  revision: string;
  pending: number;
  manual: { key: string; label: string }[];
  present: boolean;
  removed: boolean;
};
export type Applied = { version: string; revision: string };
type Records = Record<string, Memory>;
type Plan = { fields: Field[]; pending: Field[]; manual: Field[]; row: LanguageRow };
function key(scope: Scope) {
  return scope.kind === 'site' ? 'profile' : scope.kind + '-' + scope.slug;
}

/** Keep fingerprints in private storage. No prompts, translations or configuration enter the public site. */
export function translationService(base: string, engine: Engine) {
  const forTarget = translator(engine);
  const store = repository(base);
  const dir = join(base, '.studio', 'translations');
  async function read(scope: Scope): Promise<Records> {
    try {
      return memorySchema.parse(
        JSON.parse(await readFile(join(dir, key(scope) + '.json'), 'utf8')),
      );
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return {};
      throw e;
    }
  }
  async function persist(scope: Scope, data: Records) {
    await mkdir(dir, { recursive: true });
    const path = join(dir, key(scope) + '.json');
    const temp = path + '.' + randomUUID() + '.tmp';
    await writeFile(temp, JSON.stringify(data), { flag: 'wx' });
    try {
      await rename(temp, path);
    } finally {
      await unlink(temp).catch(() => {});
    }
  }
  async function prepare(scope: Scope) {
    const records = await read(scope);
    const profile = scope.kind === 'site' ? await loadSite(base) : undefined;
    const library = scope.kind === 'site' ? undefined : await store.list();
    const inGroup = ({ entry }: { entry: DocumentEntry }) =>
      scope.kind !== 'site' && entry.kind === scope.kind && entry.slug === scope.slug;
    const docs = library?.entries.filter(inGroup) ?? [];
    const trashed = new Set(library?.deleted.filter(inGroup).map(({ entry }) => entry.locale));
    const document = docs.find((r) => r.entry.locale === sourceLocale);
    const version = profile?.version ?? document?.version ?? '';
    function plan(id: string): Plan & { next?: DocumentEntry } {
      const target = docs.find((r) => r.entry.locale === id);
      const next = document ? { ...(target?.entry ?? document.entry), locale: id } : undefined;
      const fields = profile
        ? profileFields(profile.site, id)
        : document && next
          ? documentFields(document.entry, target?.entry, next)
          : [];
      const removed = !profile && !target && (!!records[id] || trashed.has(id));
      const { pending, manual } = classify(
        fields,
        records[id] ?? {},
        profile ? defaultsByTarget.get(id) : undefined,
      );
      const row = {
        id,
        revision: target?.version ?? '',
        pending: removed ? 0 : pending.length,
        manual: manual.map((f) => ({ key: f.key, label: f.label })),
        present: !!(profile || target),
        removed,
      };
      return { row, pending, manual, fields, next };
    }
    return { profile, document, records, version, plan };
  }
  async function inspect(input: unknown): Promise<Manifest> {
    const scope = scopeSchema.parse(input);
    const [state, available] = await Promise.all([prepare(scope), engine.available()]);
    return {
      version: state.version,
      available,
      provider: engine.provider,
      rows: targets.map((id) => state.plan(id).row),
    };
  }
  async function work(input: unknown) {
    const { scope, target, version, revision, reset } = requestSchema.parse(input);
    const session = await prepare(scope);
    const { row, pending, manual, next } = session.plan(target);
    if (!version || session.version !== version || row.revision !== revision || row.removed)
      throw Error('conflict');
    const fields = reset ? manual.filter((f) => f.key === reset) : pending;
    if (!fields.length) throw Error('conflict');
    return { ...session, fields, next, scope, target, revision };
  }
  async function segments(input: unknown, signal = new AbortController().signal) {
    const { fields, target } = await work(input);
    return extractBatch(fields, target, signal);
  }
  async function apply(input: unknown, signal = new AbortController().signal): Promise<Applied> {
    const request = commitSchema.parse(input);
    const { scope, target, version, revision, fields, next, profile, records, document } =
      await work(request);
    const memory = records[target] ?? {};
    let changes: Memory;
    if (request.browser) {
      if (request.provider) throw Error('invalid');
      changes = await applyBatch(fields, memory, target, request.browser, signal);
    } else {
      if (request.provider !== engine.provider) throw Error('engineOffline');
      if (engine.batch) {
        const batch = await extractBatch(fields, target, signal);
        const texts = await engine.batch(batch.texts, target, signal);
        changes = await applyBatch(
          fields,
          memory,
          target,
          batchSchema.parse({ ...batch, texts }),
          signal,
        );
      } else {
        changes = await applyFields(fields, memory, forTarget(target, signal), signal);
      }
    }
    signal.throwIfAborted();
    let result: Applied;
    if (profile) {
      const saved = await saveSite(base, profile.site, version);
      result = { version: saved.version, revision: '' };
    } else {
      if (!document || !next) throw Error('conflict');
      const fresh = (await store.list()).entries.find(
        (d) =>
          d.entry.locale === sourceLocale &&
          d.entry.kind === next.kind &&
          d.entry.slug === next.slug,
      );
      if (fresh?.version !== version) throw Error('conflict');
      const entry = documentSchema.parse(next);
      const saved = await store.save({
        entry,
        original: revision
          ? { kind: entry.kind, locale: target, slug: entry.slug, version: revision }
          : null,
      });
      result = { version, revision: saved.version };
    }
    // Fail closed if the process stops between commits. Unrecognized edits become manual.
    records[target] = changes;
    await persist(scope, records);
    return result;
  }
  return { inspect, segments, apply };
}
