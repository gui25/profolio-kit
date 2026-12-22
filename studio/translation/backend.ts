import { sourceLocale, ollama, type Engine } from './engine.ts';

// The default installation has no server translator. Never discover local services
// or send text off the computer without the owner's explicit configuration.
const disabled: Engine = {
  async available() {
    return false;
  },
  async translate() {
    throw Error('engineOffline');
  },
};

export function configuredEngine(
  env: NodeJS.ProcessEnv = process.env,
  request: typeof fetch = fetch,
): Engine {
  if (env.STUDIO_TRANSLATOR === 'ollama') return ollama(request);
  if (env.STUDIO_TRANSLATOR !== 'azure-f0') return disabled;
  const key = env.STUDIO_AZURE_KEY?.trim();
  const region = env.STUDIO_AZURE_REGION?.trim();
  if (!key) return disabled;

  // Credentials are server-only. No dynamic endpoints, redirects or provider response logs.
  async function batch(texts: string[], locale: string, signal: AbortSignal) {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Ocp-Apim-Subscription-Key': key!,
    };
    if (region && region !== 'global') headers['Ocp-Apim-Subscription-Region'] = region;
    const target = locale === 'zh-CN' ? 'zh-Hans' : locale === 'zh-TW' ? 'zh-Hant' : locale;
    const url = new URL('https://api.cognitive.microsofttranslator.com/translate');
    url.search = new URLSearchParams({
      'api-version': '3.0',
      from: sourceLocale.toLowerCase(),
      to: target,
    }).toString();
    const output: string[] = [];
    for (let i = 0; i < texts.length; ) {
      signal.throwIfAborted();
      // Stay under both request limits, including non-BMP characters.
      const chunk: { Text: string }[] = [];
      let characters = 0;
      while (i < texts.length && chunk.length < 100 && characters + texts[i].length <= 25000) {
        characters += texts[i].length;
        chunk.push({ Text: texts[i++] });
      }
      if (!chunk.length) throw Error('translationError');
      const response = await request(url.href, {
        method: 'POST',
        headers,
        body: JSON.stringify(chunk),
        redirect: 'error',
        signal: AbortSignal.any([signal, AbortSignal.timeout(45000)]),
      }).catch(() => {
        signal.throwIfAborted();
        throw Error('engineOffline');
      });
      if (!response.ok) throw Error('engineOffline');
      const rows = (await response.json()) as { translations?: { to?: string; text?: string }[] }[];
      if (!Array.isArray(rows) || rows.length !== chunk.length) throw Error('translationError');
      for (const row of rows) {
        const item = row?.translations?.[0];
        if (typeof item?.text !== 'string' || item.to?.toLowerCase() !== target.toLowerCase())
          throw Error('translationError');
        output.push(item.text);
      }
    }
    return output;
  }
  return {
    provider: 'azure',
    available: async () => true,
    batch,
    async translate(text, locale, signal) {
      return (await batch([text], locale, signal))[0];
    },
  };
}
