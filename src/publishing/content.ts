import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import { z } from 'zod';
import { present } from '../workshops/catalog.ts';

export const collection = z.enum(['portfolio', 'blog']);
export const slugSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .max(90);
export const languageSchema = z.string().regex(/^[a-z]{2}(?:-[A-Z]{2})?$/);
export const identity = z.object({ kind: collection, locale: languageSchema, slug: slugSchema });
const link = z
  .string()
  .trim()
  .max(1000)
  .refine(
    (value) => !value || (/^https:\/\/[^\s\\]+$/iu.test(value) && URL.canParse(value)),
    'Use HTTPS',
  );
export const localImage = /^\/(?:portfolio|covers|media)\/[a-z0-9-]+\.(?:webp|jpg|png|avif|svg)$/;
export const fields = z
  .object({
    title: z.string().trim().min(1).max(140),
    description: z.string().trim().max(400),
    seoTitle: z.string().trim().max(160).optional(),
    seoDescription: z.string().trim().max(400).optional(),
    date: z.iso.date(),
    status: z.enum(['draft', 'sample', 'published']),
    tags: z.array(z.string().trim().min(1).max(48)).max(10),
    cover: link.or(z.string().regex(localImage)),
    url: link.default(''),
    repository: link.default(''),
  })
  .strict();
export const documentSchema = identity
  .extend(fields.shape)
  .extend({ body: z.string().max(240000) })
  .strict();
export type DocumentEntry = z.infer<typeof documentSchema>;
export type Identity = z.infer<typeof identity>;
export type Kind = Identity['kind'];

export function fileKey(entry: Identity) {
  const { kind, locale, slug } = identity.parse(entry);
  return kind + '/' + locale + '/' + slug + '.mdx';
}
export { entryPath } from './path.ts';
export function serialize(input: DocumentEntry) {
  const { kind: _, locale: __, slug: ___, body, ...data } = documentSchema.parse(input);
  return '---\n' + stringify(data, { lineWidth: 0 }) + '---\n\n' + body.trim() + '\n';
}
export function deserialize(text: string, key: Identity): DocumentEntry {
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/u.exec(text);
  if (!match) throw new Error('Missing front matter in ' + fileKey(key));
  const data = fields.parse(parse(match[1], { maxAliasCount: 0, uniqueKeys: true }));
  const body = text.slice(match[0].length).trim();
  return documentSchema.parse({ ...identity.parse(key), ...data, body });
}
export async function readSources(root = 'content') {
  const docs: { entry: DocumentEntry; source: string }[] = [];
  for (const kind of collection.options) {
    const directories = await readdir(join(root, kind), { withFileTypes: true }).catch(
      (error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') return [];
        throw error;
      },
    );
    for (const dir of directories) {
      if (!dir.isDirectory()) continue;
      const locale = languageSchema.parse(dir.name);
      const files = await readdir(join(root, kind, locale), { withFileTypes: true });
      for (const file of files) {
        if (!file.isFile() || !file.name.endsWith('.mdx')) continue;
        const key = { kind, locale, slug: file.name.slice(0, -4) };
        const path = join(root, fileKey(key));
        const source = await readFile(path, 'utf8');
        docs.push({ entry: deserialize(source, key), source });
      }
    }
  }
  return docs.sort(
    ({ entry: a }, { entry: b }) =>
      b.date.localeCompare(a.date) || fileKey(a).localeCompare(fileKey(b)),
  );
}
export async function readEntries(root = 'content') {
  return (await readSources(root)).map(({ entry }) => entry);
}

/** Keep samples only until a real entry exists in the same collection. */
export function selectEntries(docs: DocumentEntry[], locale: string, kind: Kind) {
  const all = docs.filter((d) => d.kind === kind && d.status !== 'draft');
  const status = all.some((d) => d.status === 'published') ? 'published' : 'sample';
  const selected = new Map<string, DocumentEntry>();
  const rank = (doc: DocumentEntry) =>
    doc.locale === locale ? 0 : doc.locale === 'en' ? 1 : doc.locale === 'pt-BR' ? 2 : 3;
  for (const entry of all) {
    if (entry.status !== status) continue;
    const other = selected.get(entry.slug);
    if (!other || rank(entry) < rank(other)) selected.set(entry.slug, entry);
  }
  return Array.from(selected.values(), (entry) => present(entry, locale)).sort(
    (a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug),
  );
}
