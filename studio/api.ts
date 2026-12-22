import { translationService } from './translation/service.ts';
import type { Engine } from './translation/engine.ts';
import { configuredEngine } from './translation/backend.ts';
import { loadSite, saveSite } from '../src/site/storage.ts';
import { resolveLocale } from '../src/site/content.ts';
import { themeCss } from '../src/site/theme.ts';
import { buildWaveforms } from '../scripts/waveforms.ts';
import { selectEntries } from '../src/publishing/content.ts';
import { readLocales } from '../src/locales.ts';
import type { IncomingMessage } from 'node:http';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { z } from 'zod';
import { documentSchema } from '../src/publishing/content.ts';
import { renderMdx, splitBlocks } from '../src/publishing/mdx.ts';
import { card, reading } from '../src/publishing/view.ts';
import { repository } from './store.ts';

/** A draft may be incomplete. Keep its editable source when a block cannot render yet. */
async function blockPreview(block: string) {
  if (!/[^\p{L}\p{N}\s.,:!?’'()-]/u.test(block)) return '';
  try {
    return await renderMdx(block);
  } catch {
    return '';
  }
}
type RequestBody = Pick<IncomingMessage, 'headers'> & AsyncIterable<Buffer>;
const types = ['image/png', 'image/jpeg', 'image/webp', 'image/avif'];

async function body(req: RequestBody, limit: number) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new Error('size');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export function createApi(
  base: string,
  generate: () => Promise<unknown>,
  engine: Engine = configuredEngine(),
) {
  const translations = translationService(base, engine);
  const store = repository(base);
  const locales = readLocales();
  let waveforms: Promise<string[]> | undefined;
  return async function api(path: string, req: RequestBody, signal?: AbortSignal) {
    if (path === '/api/resume') {
      if (req.headers['content-type'] !== 'application/pdf') throw Error('invalid');
      const data = await body(req, 10 * 1024 * 1024);
      if (data.subarray(0, 5).toString() !== '%PDF-' || !data.subarray(-1024).includes('%%EOF'))
        throw Error('invalid');
      const url = '/media/' + randomUUID() + '.pdf';
      await mkdir(join(base, 'content/media'), { recursive: true });
      await writeFile(join(base, 'content' + url), data, { flag: 'wx' });
      return { url };
    }
    if (path === '/api/image') {
      if (!types.includes(req.headers['content-type'] ?? '')) throw new Error('uploadHint');
      const bytes = await body(req, 8 * 1024 * 1024);
      const image = sharp(bytes, { limitInputPixels: 40000000 });
      const { format } = await image.metadata();
      if (!['jpeg', 'png', 'webp', 'heif'].includes(format)) throw new Error('uploadHint');
      const url = '/media/' + randomUUID() + '.webp';
      await mkdir(join(base, 'content', 'media'), { recursive: true });
      await image
        .rotate()
        .resize({ width: 1800, withoutEnlargement: true })
        .webp({ quality: 88 })
        .toFile(join(base, 'content' + url));
      return { url };
    }
    if (req.headers['content-type'] !== 'application/json') throw new Error('JSON required.');
    const input = JSON.parse(
      (
        await body(req, path === '/api/site-save' || path === '/api/translate' ? 3600000 : 1100000)
      ).toString('utf8'),
    );
    switch (path) {
      case '/api/translations':
        return translations.inspect(input);
      case '/api/translation-segments':
        return translations.segments(input, signal);
      case '/api/translate':
        return translations.apply(input, signal);
      case '/api/site-snapshot':
        return loadSite(base);
      case '/api/settings': {
        const snapshot = await loadSite(base);
        const docs = (await store.list()).entries.map(({ entry }) => ({ ...entry, body: '' }));
        const shelves = Object.fromEntries(
          locales.map((l) => [
            l.id,
            {
              blog: selectEntries(docs, l.id, 'blog'),
              portfolio: selectEntries(docs, l.id, 'portfolio'),
            },
          ]),
        );
        waveforms ??= buildWaveforms();
        return { ...snapshot, shelves, waveforms: await waveforms };
      }
      case '/api/site-save':
        return saveSite(base, input.site, input.version);
      case '/api/list':
        return { ...(await store.list()), languages: locales.map((l) => [l.id, l.copy.language]) };
      case '/api/save':
        return store.save(input);
      case '/api/remove':
        return store.remove(input);
      case '/api/restore':
        return store.restore(input);
      case '/api/blocks': {
        const blocks = splitBlocks(z.string().max(240000).parse(input.body));
        const faces = [];
        for (const block of blocks) faces.push(await blockPreview(block));
        return { blocks, faces };
      }
      case '/api/face':
        return { html: await blockPreview(z.string().max(240000).parse(input.body)) };
      case '/api/preview': {
        const doc = documentSchema.parse(input);
        const locale = locales.some((l) => l.id === doc.locale)
          ? resolveLocale((await loadSite(base)).site, doc.locale)
          : undefined;
        if (!locale) throw new Error('language');
        return {
          css: themeCss(locale.site.theme),
          card: card(locale, doc),
          page: reading(locale, doc, await renderMdx(doc.body)),
        };
      }
      case '/api/build':
        await generate();
        return { ok: true };
      default:
        throw new Error('invalid');
    }
  };
}
