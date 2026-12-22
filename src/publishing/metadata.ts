import { origin } from '../meta.ts';
import { isStarter, profile, escapeHtml as esc, type Locale } from '../profile.ts';
import type { ListedEntry } from '../workshops/catalog.ts';
import { entryPath, type DocumentEntry } from './content.ts';

export function entryMetadata(
  { id, copy, site }: Locale,
  entry: ListedEntry,
  documents: DocumentEntry[] = [],
) {
  const headingLocale = entry.headingLocale ?? entry.locale;
  const url = origin + entryPath(headingLocale, entry);
  const author = site?.name ?? profile.name;
  const description = entry.seoDescription || entry.description;
  const lang = new Intl.Locale(headingLocale).maximize();
  const siblings = documents.filter(
    (e) => e.kind === entry.kind && e.slug === entry.slug && e.status === 'published',
  );
  const fallback =
    siblings.find((e) => e.locale === 'en') ??
    siblings.find((e) => e.locale === 'pt-BR') ??
    siblings[0];
  const alternates = siblings.map(
    (e) =>
      '<link rel="alternate" hreflang="' +
      e.locale +
      '" href="' +
      origin +
      entryPath(e.locale, e) +
      '">',
  );
  if (fallback)
    alternates.push(
      '<link rel="alternate" hreflang="x-default" href="' +
        origin +
        entryPath(fallback.locale, fallback) +
        '">',
    );
  const title =
    entry.seoTitle ||
    [entry.status === 'sample' ? copy.sample : '', entry.title, author].filter(Boolean).join(' · ');
  const indexable = entry.status === 'published' && entry.locale === id;
  const image =
    entry.cover && !entry.cover.endsWith('.svg')
      ? new URL(entry.cover, origin).href
      : origin + (site?.seo[entry.locale]?.image || '/share.png');
  const schema = {
    '@context': 'https://schema.org',
    '@type': entry.kind === 'blog' ? 'BlogPosting' : 'CreativeWork',
    headline: entry.title,
    description,
    url,
    inLanguage: entry.locale,
    image,
    datePublished: entry.date,
    author: isStarter(site)
      ? undefined
      : { '@type': 'Person', '@id': origin + '/#person', name: author },
  };
  return `<title>${esc(title)}</title>
 <link rel="canonical" href="${esc(url)}">
 <meta name="description" content="${esc(description)}">
 <meta property="og:type" content="article">
 <meta property="og:url" content="${esc(url)}">
 <meta property="og:title" content="${esc(title)}">
 <meta property="og:description" content="${esc(description)}">
 <meta property="og:image" content="${esc(image)}">
 ${alternates.join('\n')}
 <meta property="og:locale" content="${lang.language}_${lang.region}">
 <meta property="og:image:alt" content="${esc(entry.title)}">
 <meta name="twitter:card" content="summary_large_image">
 <meta name="twitter:title" content="${esc(title)}">
 <meta name="twitter:description" content="${esc(description)}">
 <meta name="twitter:image" content="${esc(image)}">
 ${indexable ? `<script type="application/ld+json">${JSON.stringify(schema).replaceAll('<', '\\u003c')}</script>` : '<meta name="robots" content="noindex,follow">'}`;
}
