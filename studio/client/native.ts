import { sourceLocale } from '../translation/source.ts';
import type { Batch } from '../translation/batch.ts';

type Pair = { sourceLanguage: string; targetLanguage: string };
type State = 'available' | 'downloadable' | 'downloading';
type Options = Pair & { signal: AbortSignal; monitor: (events: EventTarget) => void };
export interface NativeAPI {
  availability: (pair: Pair) => Promise<State | 'unavailable'>;
  create: (options: Options) => Promise<{
    translate: (value: string, options: { signal: AbortSignal }) => Promise<string>;
    destroy: () => void;
  }>;
}
export type Support = { pair: Pair; state: State };
export function browserAPI() {
  const api = (globalThis as { Translator?: NativeAPI }).Translator;
  return typeof api?.availability === 'function' && typeof api.create === 'function'
    ? api
    : undefined;
}

// Keep locale IDs on disk. Only the browser-facing BCP 47 tags vary by implementation.
const aliases: Record<string, string[]> = {
  'zh-CN': ['zh-Hans', 'zh', 'zh-CN'],
  'zh-TW': ['zh-Hant', 'zh-TW'],
  nb: ['nb', 'no'],
};
export async function supportFor(api: NativeAPI | undefined, ids: string[]) {
  const result = new Map<string, Support>();
  if (!api) return result;
  await Promise.all(
    ids.map(async (id) => {
      for (const targetLanguage of aliases[id] ?? [id]) {
        const pair = {
          sourceLanguage:
            sourceLocale === 'pt-BR' ? 'pt' : (aliases[sourceLocale]?.[0] ?? sourceLocale),
          targetLanguage,
        };
        try {
          const state = await api.availability(pair);
          if (['available', 'downloadable', 'downloading'].includes(state)) {
            result.set(id, { pair, state: state as State });
            return;
          }
        } catch {
          /* A browser may reject an unsupported script or language. */
        }
      }
    }),
  );
  return result;
}

// Invoke create synchronously from the click. Awaiting the local server first can
// lose transient activation when the language pack has yet to be downloaded.
export async function translateInBrowser(
  api: NativeAPI,
  support: Support,
  read: () => Promise<Batch>,
  signal: AbortSignal,
  onProgress: (percentage: number) => void,
) {
  signal.throwIfAborted();
  const session = await api.create({
    ...support.pair,
    signal,
    monitor(events) {
      events.addEventListener(
        'downloadprogress',
        (event) => {
          const { loaded, total } = event as ProgressEvent;
          if (!signal.aborted && Number.isFinite(loaded))
            onProgress(Math.min(100, Math.round((loaded / (total || 1)) * 100)));
        },
        { signal },
      );
    },
  });
  try {
    signal.throwIfAborted();
    support.state = 'available';
    const input = await read();
    const texts: string[] = [];
    for (const text of input.texts) {
      signal.throwIfAborted();
      const translated = await session.translate(text, { signal });
      if (!translated?.trim()) throw Error('translationError');
      texts.push(translated);
    }
    signal.throwIfAborted();
    return { fingerprint: input.fingerprint, texts };
  } finally {
    session.destroy();
  }
}
