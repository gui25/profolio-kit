/** Server-only adapter. The address and model are not configurable by a webpage. */
import { sourceLocale } from './source.ts';
export { sourceLocale };
export const model = 'translategemma:4b';
export type Engine = {
  provider?: 'azure' | 'ollama';
  batch?: (texts: string[], locale: string, signal: AbortSignal) => Promise<string[]>;
  available: () => Promise<boolean>;
  translate: (source: string, locale: string, signal: AbortSignal) => Promise<string>;
};
const endpoint = 'http://127.0.0.1:11434/api/';
const naming = new Intl.DisplayNames(['en'], { type: 'language' });
const variants: Record<string, string> = { 'zh-CN': 'zh-Hans', 'zh-TW': 'zh-Hant' };
export function ollama(request: typeof fetch = fetch): Engine {
  return {
    provider: 'ollama',
    async available() {
      try {
        const response = await request(endpoint + 'tags', {
          signal: AbortSignal.timeout(1800),
          redirect: 'error',
        });
        if (!response.ok) return false;
        const result = (await response.json()) as { models: { name: string }[] };
        return result.models.some((m) => m.name === model);
      } catch {
        return false;
      }
    },
    async translate(source, locale, signal) {
      const code = variants[locale] ?? locale;
      const language = naming.of(code);
      if (!language || locale === sourceLocale) throw Error('language');
      const prompt = `You are a professional ${naming.of(sourceLocale)} (${sourceLocale}) to ${language} (${code}) translator. Preserve the original meaning, names, numbers, technical terms and tone. Write natural ${language} and return just the translated text. Translate the source passage into ${language}:\n\n\n${source}`;
      const result = await request(endpoint + 'chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        redirect: 'error',
        signal: AbortSignal.any([signal, AbortSignal.timeout(180000)]),
        body: JSON.stringify({
          model,
          stream: false,
          messages: [{ role: 'user', content: prompt }],
          options: { temperature: 0, num_predict: 4096, num_ctx: 8192 },
        }),
      }).catch((error) => {
        if (signal.aborted) throw error;
        throw Error('engineOffline', { cause: error });
      });
      if (!result.ok) throw Error('engineOffline');
      const data = (await result.json()) as {
        done?: boolean;
        done_reason?: string;
        message?: { content?: string };
      };
      const text = data.message?.content?.trim();
      if (!data.done || data.done_reason === 'length' || !text || text.includes('\u0000'))
        throw Error('translationError');
      return text;
    },
  };
}

export type Translate = (input: string) => Promise<string>;
/** Bound memory and preserve whitespace between Markdown nodes. Never persist raw prompts. */
export function translator(engine: Engine) {
  const memory = new Map<string, string>();
  return function forTarget(locale: string, signal: AbortSignal): Translate {
    return async function translate(input: string): Promise<string> {
      signal.throwIfAborted();
      const value = input.trim();
      if (
        !/\p{L}/u.test(value) ||
        /^(?:https?:\/\/|mailto:|www\.)\S+$/iu.test(value) ||
        /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)
      )
        return input;
      if (/[\r\n]/.test(value) || value.length > 1700) {
        const pieces = value.split(/(\r?\n)/);
        const output: string[] = [];
        for (let piece of pieces) {
          while (piece.length > 1700) {
            let end = piece.lastIndexOf(' ', 1600);
            if (end < 100) end = Array.from(piece.slice(0, 1600)).slice(0, 1200).join('').length;
            output.push(await translate(piece.slice(0, end)));
            piece = piece.slice(end);
          }
          output.push(await translate(piece));
        }
        return input.replace(value, () => output.join(''));
      }
      const key = locale + '\0' + value;
      let target = memory.get(key);
      if (!target) {
        target = (await engine.translate(value, locale, signal))
          .trim()
          .replace(/\s*[\r\n]+\s*/g, ' ');
        signal.throwIfAborted();
        if (!target || target.includes('\0') || target.length > Math.max(200, value.length * 6))
          throw Error('translationError');
        if (memory.size >= 1200) memory.delete(memory.keys().next().value!);
        memory.set(key, target);
      }
      return input.replace(value, () => target!);
    };
  };
}
