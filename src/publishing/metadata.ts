import { alternatives, breadcrumb, entryRoutes, origin, socialMetadata } from '../meta.ts';
import { isStarter, profile, escapeHtml as esc, type Locale } from '../profile.ts';
import type { ListedEntry } from '../workshops/catalog.ts';
import { entryPath, type DocumentEntry } from './content.ts';

export function entryMetadata(locale: Locale, entry: ListedEntry, documents: DocumentEntry[] = []) {
  const { id, copy, site } = locale;
  const headingLocale = entry.headingLocale ?? entry.locale;
  const url = origin + entryPath(headingLocale, entry);
  const author = site?.name ?? profile.name;
  const description = entry.seoDescription || entry.description || entry.title;
  const siblings = documents.filter((e) => e.kind === entry.kind && e.slug === entry.slug);
  const routes = entryRoutes([...siblings, entry]);
  const title =
    entry.seoTitle ||
    [entry.status === 'sample' ? copy.sample : '', entry.title, author].filter(Boolean).join(' · ');
  const indexable = entry.status === 'published' && entry.locale === id;
  const image =
    entry.cover && !entry.cover.endsWith('.svg')
      ? new URL(entry.cover, origin).href
      : origin + (site?.seo[headingLocale]?.image || '/share.png');
  const schema = {
    '@context': 'https://schema.org',
    '@type': entry.kind === 'blog' ? 'BlogPosting' : 'CreativeWork',
    '@id': url + '#content',
    headline: entry.title,
    description,
    url,
    inLanguage: entry.locale,
    image,
    datePublished: entry.date,
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': url,
      name: title,
      inLanguage: id,
      breadcrumb: breadcrumb(locale, entry.kind, entry),
    },
    author: isStarter(site)
      ? undefined
      : {
          '@type': 'Person',
          '@id': origin + '/#person',
          name: author,
          url: origin + '/' + id + '/',
        },
  };
  return `<title>${esc(title)}</title>
 <link rel="canonical" href="${esc(url)}">
 <meta name="description" content="${esc(description)}">
 ${alternatives(routes)}
 ${socialMetadata(routes, { id: headingLocale, siteName: author, type: 'article', url, title, description, image, alt: entry.title, published: entry.status === 'published' ? entry.date : undefined })}
 ${indexable ? `<script type="application/ld+json">${JSON.stringify(schema).replaceAll('<', '\\u003c')}</script>` : '<meta name="robots" content="noindex,follow">'}`;
}
