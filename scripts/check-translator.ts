import { model, sourceLocale } from '../studio/translation/engine.ts';
import { configuredEngine } from '../studio/translation/backend.ts';

const engine = configuredEngine();
if (engine.provider !== 'ollama') {
  console.log('Open Studio in Chrome and use Translations → Check for an on-device translation.');
  if (process.env.STUDIO_TRANSLATOR === 'azure-f0') {
    if (engine.provider === 'azure')
      console.log(
        'Azure fallback configured. No text was sent. Enable it in the translation dialog to use it.',
      );
    else {
      console.error('Missing STUDIO_AZURE_KEY.');
      process.exitCode = 1;
    }
  }
} else if (!(await engine.available())) {
  console.error(
    `Open Ollama and run "ollama pull ${model}". Check the local service on 127.0.0.1:11434.`,
  );
  process.exitCode = 1;
} else {
  const source = (await import('../studio/client/language.ts')).languages[sourceLocale]
    .manualProtection;
  try {
    const result = await engine.translate(
      source,
      sourceLocale === 'en' ? 'es' : 'en',
      new AbortController().signal,
    );
    if (result === source) throw Error('The translation matched the original.');
    console.log(
      `${sourceLocale} → ${sourceLocale === 'en' ? 'es' : 'en'} · ${model}\n${source}\n${result}`,
    );
  } catch (error) {
    console.error('The local model could not translate the sample.', error);
    process.exitCode = 1;
  }
}
