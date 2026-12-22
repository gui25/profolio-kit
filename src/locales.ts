import { readFileSync, readdirSync } from 'node:fs';
import type { Copy, Locale } from './profile.ts';
export function readLocales(): Locale[] {
  const dir = new URL('./content/', import.meta.url);
  const priority = [
    'en',
    'pt-BR',
    'es',
    'fr',
    'de',
    'it',
    'nl',
    'sv',
    'da',
    'fi',
    'nb',
    'pl',
    'cs',
    'ro',
    'uk',
    'ru',
    'tr',
    'ar',
    'fa',
    'he',
    'hi',
    'bn',
    'zh-CN',
    'zh-TW',
    'ja',
    'ko',
    'id',
    'ms',
    'th',
    'vi',
  ];
  return readdirSync(dir)
    .filter((name) => name.endsWith('.json'))
    .map((file) => {
      const id = file.slice(0, -5);
      if (Intl.getCanonicalLocales(id)[0] !== id) throw new Error('Non-canonical locale ' + id);
      const copy: Copy = JSON.parse(readFileSync(new URL(file, dir), 'utf8'));
      return { id, copy, rtl: ['ar', 'fa', 'he'].includes(id) };
    })
    .sort((a, b) => priority.indexOf(a.id) - priority.indexOf(b.id));
}
