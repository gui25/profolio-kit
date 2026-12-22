import { createHash } from 'node:crypto';
import type { DocumentEntry } from '../../src/publishing/content.ts';
import { readLocales } from '../../src/locales.ts';
import { defaults } from '../../src/site/content.ts';
import type { Site } from '../../src/site/schema.ts';
import { sourceLocale, type Translate } from './engine.ts';
import { translateMdx } from './markup.ts';

export const builtin = defaults(readLocales());
if (!Object.hasOwn(builtin.texts, sourceLocale)) throw Error('Invalid STUDIO_SOURCE_LOCALE');
export const targets = Object.keys(builtin.texts).filter((id) => id !== sourceLocale);
type Value = string | string[];
export type Field = {
  key: string;
  label: string;
  source: Value;
  current?: Value;
  apply: (next: Value) => void;
  copy?: boolean;
};
export type Receipt = { source: string; output: string };
export type Memory = Record<string, Receipt>;
export function digest(value: unknown) {
  return createHash('sha256')
    .update(JSON.stringify(value) ?? 'undefined')
    .digest('base64url');
}
export function profileFields(site: Site, id: string) {
  const fields: Field[] = [];
  function add(
    key: string,
    label: string,
    source: Value,
    current: Value | undefined,
    apply: (v: Value) => void,
  ) {
    fields.push({ key, label, source, current, apply });
  }
  for (const [key, text] of Object.entries(site.texts[sourceLocale])) {
    if (key === 'language') continue;
    add('text.' + key, text, text, site.texts[id][key], (v) => {
      site.texts[id][key] = String(v);
    });
  }
  for (const key of ['title', 'description', 'shareTitle', 'shareDescription'] as const) {
    add('seo.' + key, 'SEO', site.seo[sourceLocale][key], site.seo[id][key], (v) => {
      site.seo[id][key] = String(v);
    });
  }
  for (const job of site.jobs) {
    const src = job.values[sourceLocale];
    if (!src) continue;
    for (const key of ['title', 'summary', 'details'] as const) {
      add('job.' + job.rowId + '.' + key, job.company, src[key], job.values[id]?.[key], (next) => {
        const target = (job.values[id] ??= structuredClone(src));
        if (key === 'details') target.details = next as string[];
        else target[key] = String(next);
      });
    }
  }
  for (const row of site.schools)
    if (row.values[sourceLocale]) {
      add(
        'school.' + row.rowId + '.degree',
        row.name,
        row.values[sourceLocale],
        row.values[id],
        (v) => {
          row.values[id] = String(v);
        },
      );
    }
  for (const row of site.languages) {
    const src = row.values[sourceLocale];
    if (!src) continue;
    for (const key of ['name', 'level'] as const) {
      add('language.' + row.rowId + '.' + key, row.tag, src[key], row.values[id]?.[key], (v) => {
        const value = (row.values[id] ??= structuredClone(src));
        value[key] = String(v);
      });
    }
  }
  return fields;
}
export function documentFields(
  source: DocumentEntry,
  target: DocumentEntry | undefined,
  next: DocumentEntry,
): Field[] {
  const keys = [
    'title',
    'description',
    'seoTitle',
    'seoDescription',
    'body',
    'tags',
    'url',
    'repository',
    'cover',
    'date',
    'status',
  ] as const;
  return keys.map((key) => ({
    key,
    label: key,
    source: source[key] ?? '',
    current: target ? (target[key] ?? '') : undefined,
    copy: !['title', 'description', 'seoTitle', 'seoDescription', 'body'].includes(key),
    apply: (value) => Object.assign(next, { [key]: value }),
  }));
}
export const defaultsByTarget = new Map(
  targets.map((id) => [
    id,
    new Map(
      profileFields(builtin, id).map((field) => [
        field.key,
        { source: digest(field.source), output: digest(field.current) },
      ]),
    ),
  ]),
);
export function classify(fields: Field[], memory: Memory, baseline?: Map<string, Receipt>) {
  const manual: Field[] = [],
    pending: Field[] = [];
  for (const f of fields) {
    const previous = memory[f.key] ?? baseline?.get(f.key);
    // An empty optional field on an older, manually authored translation has no copy to protect.
    // Once tracked, deliberately clearing a generated value is a manual edit.
    if (!previous && f.current === '' && (f.key === 'seoTitle' || f.key === 'seoDescription')) {
      if (f.source) pending.push(f);
      continue;
    }
    if (f.current !== undefined && (!previous || digest(f.current) !== previous.output))
      manual.push(f);
    else if (f.current === undefined || !previous || digest(f.source) !== previous.source)
      pending.push(f);
  }
  return { pending, manual };
}
export async function applyFields(
  fields: Field[],
  memory: Memory,
  translate: Translate,
  signal: AbortSignal,
) {
  const result = { ...memory };
  for (const field of fields) {
    signal.throwIfAborted();
    const original = field.source;
    let value: Value;
    if (field.copy) value = original;
    else if (Array.isArray(original)) {
      value = [];
      for (const line of original) value.push(await translate(line));
    } else
      value =
        field.key === 'body'
          ? await translateMdx(original, translate, signal)
          : await translate(original);
    field.apply(value);
    result[field.key] = { source: digest(original), output: digest(value) };
  }
  return result;
}
