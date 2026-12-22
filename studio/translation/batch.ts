import { z } from 'zod';
import { translator } from './engine.ts';
import { applyFields, digest, type Field, type Memory } from './fields.ts';

export const batchSchema = z.strictObject({
  fingerprint: z.string().length(43),
  texts: z.array(z.string().trim().min(1).max(10200)).max(120000),
});
export type Batch = z.infer<typeof batchSchema>;

// The same traversal extracts plain text and applies the returned translations.
// The editor cannot submit field paths, MDX syntax, metadata or manual overrides
// as part of a batch. Both passes start from the current, versioned document.
function walk(action: (text: string) => string, locale: string, signal: AbortSignal) {
  return translator({ available: async () => true, translate: async (text) => action(text) })(
    locale,
    signal,
  );
}
function fingerprint(locale: string, fields: Field[], values: Iterable<string>) {
  return digest([locale, fields.map((f) => f.key), Array.from(values)]);
}
export async function extractBatch(
  fields: Field[],
  locale: string,
  signal: AbortSignal,
): Promise<Batch> {
  const unique = new Set<string>();
  const readOnly = fields.map((f) => ({ ...f, apply: () => {} }));
  await applyFields(
    readOnly,
    {},
    walk(
      (text) => {
        unique.add(text);
        return text;
      },
      locale,
      signal,
    ),
    signal,
  );
  return { fingerprint: fingerprint(locale, fields, unique), texts: [...unique] };
}
export async function applyBatch(
  fields: Field[],
  memory: Memory,
  locale: string,
  batch: Batch,
  signal: AbortSignal,
) {
  const mapped = new Map<string, string>();
  const lookup = walk(
    (text) => {
      const value = mapped.get(text) ?? batch.texts[mapped.size];
      if (!value) throw Error('translationError');
      mapped.set(text, value);
      return value;
    },
    locale,
    signal,
  );
  const result = await applyFields(fields, memory, lookup, signal);
  if (
    mapped.size !== batch.texts.length ||
    fingerprint(locale, fields, mapped.keys()) !== batch.fingerprint
  )
    throw Error('conflict');
  return result;
}
