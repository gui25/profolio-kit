import type { Identity } from './content.ts';
export function entryPath(locale: string, entry: Identity) {
  return '/' + locale + '/' + entry.kind + '/' + entry.slug + '/';
}
