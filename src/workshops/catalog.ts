import type { DocumentEntry } from '../publishing/content.ts';
import summaries from './summaries.json' with { type: 'json' };

const guides = {
  portfolio: ['studio', 'themes', 'i18n'],
  blog: ['fluid-grid', 'button', 'motion'],
};

export function isGuide({ kind, slug, status }: Pick<DocumentEntry, 'kind' | 'slug' | 'status'>) {
  return status === 'sample' && guides[kind].includes(slug);
}

/** Preserve the MDX source language and file identity when only a card has a translation. */
export type ListedEntry = DocumentEntry & { headingLocale?: string };
export function present(entry: DocumentEntry, locale: string): ListedEntry {
  if (entry.locale !== 'en' || locale === 'en' || !isGuide(entry)) return entry;
  const labels = summaries[locale as keyof typeof summaries];
  const translation = labels?.[entry.slug as keyof typeof labels];
  if (!translation) return entry;
  const [title, description] = translation;
  return { ...entry, title, description, headingLocale: locale };
}
