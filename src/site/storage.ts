import { mkdir, readFile, writeFile, rename, unlink, access } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { defaults } from './content.ts';
import { siteSchema, type Site } from './schema.ts';
import { readLocales } from '../locales.ts';
const builtin = defaults(readLocales());
const ids = Object.keys(builtin.texts);
const flatKeys = Object.keys(builtin.texts.en);
function version(raw: string) {
  return createHash('sha256').update(raw).digest('hex');
}
export function validateSite(value: unknown) {
  const data = siteSchema.parse(value);
  // Migrate v2 data once. Stable IDs keep a translation with its row when the list moves.
  for (const group of ['jobs', 'schools', 'languages'] as const) {
    const seen = new Set<string>();
    for (const row of data[group]) {
      if (!row.rowId) {
        const baseline = builtin[group].find((candidate) =>
          'company' in row && 'company' in candidate
            ? row.company === candidate.company && row.start === candidate.start
            : 'years' in row && 'years' in candidate
              ? row.name === candidate.name
              : 'tag' in row && 'tag' in candidate && row.tag === candidate.tag,
        );
        row.rowId =
          baseline?.rowId && !seen.has(baseline.rowId)
            ? baseline.rowId
            : 'custom-' + version(JSON.stringify(row)).slice(0, 20);
      }
      if (seen.has(row.rowId)) throw Error('Duplicate row identifier');
      seen.add(row.rowId);
    }
  }
  for (const id of ids) {
    // Preserve existing sites while introducing editable labels for the collection pages.
    if (data.texts[id]) {
      for (const key of [
        'viewMore',
        'listSearch',
        'listEmpty',
        'listAll',
        'listReset',
        'listTags',
        'listTech',
      ])
        data.texts[id][key] ??= builtin.texts[id][key];
    }
    if (!data.seo[id] || !data.texts[id] || flatKeys.some((key) => !data.texts[id][key]))
      throw new Error('Missing translation · ' + id);
  }
  for (const dict of [
    data.seo,
    data.texts,
    ...[...data.jobs, ...data.schools, ...data.languages].map((x) => x.values),
  ]) {
    const keys = Object.keys(dict);
    if (!keys.length || keys.some((k) => !ids.includes(k))) throw Error('Invalid locale');
  }
  return data;
}
export function siteFiles(site: Site) {
  return new Set(
    [
      site.logo,
      site.share,
      site.favicon,
      ...Object.values(site.icons),
      ...site.stack.map((t) => t.symbol),
      ...Object.values(site.seo).flatMap((d) => [d.image, d.resume]),
    ].filter((s) => s.startsWith('/media/')),
  );
}
export async function loadSite(base = '.') {
  const path = join(base, 'content/site.json');
  let raw = '';
  try {
    raw = await readFile(path, 'utf8');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
  }
  return {
    site: raw ? validateSite(JSON.parse(raw)) : structuredClone(builtin),
    version: version(raw),
  };
}
export async function saveSite(base: string, input: unknown, expected: string) {
  const site = validateSite(input);
  const raw = JSON.stringify(site, null, 2) + '\n';
  if (Buffer.byteLength(raw) > 3500000) throw Error('Site settings exceed size limit');
  const folder = join(base, 'content');
  await mkdir(folder, { recursive: true });
  for (const asset of siteFiles(site)) await access(join(folder, asset));
  const path = join(folder, 'site.json');
  const temp = path + '.' + randomUUID() + '.tmp';
  await writeFile(temp, raw, { flag: 'wx' });
  try {
    const current = await loadSite(base);
    if (current.version !== expected) throw Error('conflict');
    if (current.version !== version('')) {
      const backups = join(base, '.studio', 'history');
      await mkdir(backups, { recursive: true });
      await writeFile(join(backups, current.version + '.json'), JSON.stringify(current.site));
    }
    await rename(temp, path);
  } finally {
    await unlink(temp).catch(() => {});
  }
  return { site, version: version(raw) };
}
