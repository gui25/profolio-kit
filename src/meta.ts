import { listingPath, type Collection } from './publishing/listing.ts';
import type { Shelf } from './publishing/view.ts';
import type { Site } from './site/schema.ts';
import { seoText } from './site/content.ts';
import { escapeHtml, isStarter, profile, type Locale } from './profile.ts';
import { entryPath, type DocumentEntry } from './publishing/content.ts';

const defaultOrigin = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL
  : 'https://example.com';

function siteOrigin(value: string): string {
  // Reject paths and credentials even if URL normalization would discard them.
  if (!/^https:\/\/[^/@?#\\\s]+\/?$/iu.test(value)) {
    throw new TypeError('SITE_ORIGIN must be a bare HTTPS origin without credentials');
  }
  return new URL(value).origin;
}

export const origin = siteOrigin(process.env.SITE_ORIGIN ?? defaultOrigin);
const pageUrl = (id: string) => `${origin}/${id}/`;

// HTML and XML use the same cluster. The root negotiates the profile language,
// while collections and documents need a specific, existing fallback route.
type Routes = Map<string, string>;

function profileRoutes(locales: Locale[]): Routes {
  const routes = new Map(locales.map(({ id }) => [id, pageUrl(id)]));
  return routes.set('x-default', origin + '/');
}

function withDefault(routes: Routes): Routes {
  const fallback = routes.get('en') ?? routes.get('pt-BR') ?? routes.values().next().value;
  if (fallback) routes.set('x-default', fallback);
  return routes;
}

function collectionRoutes(locales: Locale[], key: Collection) {
  return withDefault(new Map(locales.map(({ id }) => [id, origin + listingPath(id, key)])));
}

/** Only real translations are canonical, never a localized shell around another language. */
export function entryRoutes(siblings: DocumentEntry[]) {
  const published = siblings.filter((e) => e.status === 'published');
  return withDefault(new Map(published.map((e) => [e.locale, origin + entryPath(e.locale, e)])));
}

export function alternatives(routes: Routes, element: 'link' | 'xhtml:link' = 'link') {
  return [...routes]
    .map(
      ([language, url]) =>
        `<${element} rel="alternate" hreflang="${escapeHtml(language)}" href="${escapeHtml(url)}" />`,
    )
    .join('\n');
}

const ogLocales = new Map<string, string>();
function ogLocale(id: string) {
  const existing = ogLocales.get(id);
  if (existing) return existing;
  const { language, region } = new Intl.Locale(id).maximize();
  const result = language + '_' + region;
  ogLocales.set(id, result);
  return result;
}

export function socialMetadata(
  routes: Routes,
  card: {
    id: string;
    siteName: string;
    type: 'website' | 'profile' | 'article';
    url: string;
    title: string;
    description: string;
    image: string;
    alt: string;
    published?: string;
  },
) {
  const current = ogLocale(card.id);
  const translated = new Set([...routes.keys()].filter((id) => id !== 'x-default').map(ogLocale));
  translated.delete(current);
  const fields = {
    'og:type': card.type,
    'og:site_name': card.siteName,
    'og:title': card.title,
    'og:description': card.description,
    'og:url': card.url,
    'og:locale': current,
    'og:image': card.image,
    ...(card.image === origin + '/share.png'
      ? { 'og:image:type': 'image/png', 'og:image:width': '1200', 'og:image:height': '630' }
      : card.image.startsWith(origin + '/') && card.image.endsWith('.webp')
        ? { 'og:image:type': 'image/webp' }
        : {}),
    'og:image:alt': card.alt,
    ...(card.published ? { 'article:published_time': card.published } : {}),
    'twitter:card': 'summary_large_image',
    'twitter:title': card.title,
    'twitter:description': card.description,
    'twitter:image': card.image,
    'twitter:image:alt': card.alt,
  };
  return [
    ...Object.entries(fields).map(([key, value]) => {
      const field = key.startsWith('twitter:') ? 'name' : 'property';
      return `<meta ${field}="${key}" content="${escapeHtml(value)}">`;
    }),
    ...[...translated].map(
      (locale) => `<meta property="og:locale:alternate" content="${escapeHtml(locale)}">`,
    ),
  ].join('\n');
}

export function breadcrumb({ id, copy, site }: Locale, key: Collection, entry?: DocumentEntry) {
  const trail = [{ name: copy.home, item: pageUrl(id) }];
  // Hidden collections have no generated listing, even for a published entry.
  if (!site?.hidden.includes(key))
    trail.push({ name: copy[key], item: origin + listingPath(id, key) });
  if (entry) trail.push({ name: entry.title, item: origin + entryPath(id, entry) });
  return {
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((item, i) => ({ '@type': 'ListItem', position: i + 1, ...item })),
  };
}

export function metadata(locale: Locale, locales: Locale[]): string {
  const { copy, id } = locale;
  const canonical = pageUrl(id);
  const { title, description: summary, employer, shareTitle, shareDescription } = seoText(locale);
  const site = locale.site;
  const customImage = site?.seo[id].image;
  const shareImage = origin + (customImage || '/share.png');
  const routes = profileRoutes(locales);

  // A template preview must never claim to be a real person or have an employer.
  const starter = isStarter(site);
  const structured = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': starter ? 'WebPage' : 'ProfilePage',
    '@id': canonical + '#profile',
    url: canonical,
    name: title,
    description: summary,
    inLanguage: id,
    mainEntity: starter
      ? {
          '@type': 'SoftwareSourceCode',
          '@id': origin + '/#template',
          name: profile.name,
          description: copy.intro,
          programmingLanguage: 'TypeScript',
          inLanguage: id,
        }
      : {
          '@type': 'Person',
          '@id': origin + '/#person',
          name: site?.name ?? profile.name,
          url: origin + '/',
          jobTitle: copy.role,
          description: copy.intro,
          worksFor: employer ? { '@type': 'Organization', name: employer } : undefined,
          sameAs: site ? (site.linkedin ? [site.linkedin] : []) : [profile.linkedin],
          knowsLanguage: site?.languages.map((l) => l.tag) ?? [],
          knowsAbout: site?.stack.map((t) => t.label) ?? [
            'React',
            'Next.js',
            'React Native',
            'TypeScript',
            'Storybook',
            'Jest',
          ],
        },
  }).replaceAll('<', '\\u003c');

  return [
    `<title>${escapeHtml(title)}</title>`,
    `<meta name="description" content="${escapeHtml(summary)}">`,
    `<link rel="canonical" href="${escapeHtml(canonical)}">`,
    alternatives(routes),
    socialMetadata(routes, {
      id,
      siteName: site?.name ?? profile.name,
      type: starter ? 'website' : 'profile',
      url: canonical,
      title: shareTitle,
      description: shareDescription,
      image: shareImage,
      alt: title,
    }),
    `<script type="application/ld+json">${structured}</script>`,
  ].join('\n');
}

export function collectionMetadata(
  locale: Locale & { site: Site },
  locales: Locale[],
  key: Collection,
  shelf: Shelf,
) {
  const { site, id, copy } = locale;
  const routes = collectionRoutes(locales, key);
  const canonical = origin + listingPath(id, key);
  const name = copy[key];
  const title = name + ' · ' + site.name;
  const image = origin + (site.seo[id].image || '/share.png');
  const items =
    key === 'experience'
      ? site.jobs.map((job, index) => ({ name: job.company + ' — ' + copy.jobs[index].title }))
      : shelf[key].map((item) => ({
          name: item.title,
          url: origin + entryPath(item.headingLocale ?? item.locale, item),
        }));
  const description = Array.from(
    name +
      ' · ' +
      items
        .slice(0, 3)
        .map((item) => item.name)
        .join(' · '),
  )
    .slice(0, 160)
    .join('');
  const sample = key === 'experience' ? isStarter(site) : shelf[key][0]?.status === 'sample';
  const ld = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    '@id': canonical + '#collection',
    breadcrumb: breadcrumb(locale, key),
    image,
    name: title,
    description,
    url: canonical,
    inLanguage: id,
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: items.length,
      itemListElement: items.map((item, i) => ({ '@type': 'ListItem', position: i + 1, ...item })),
    },
  }).replaceAll('<', '\\u003c');
  return `<title>${escapeHtml(title)}</title><meta name="description" content="${escapeHtml(description)}">
 <link rel="canonical" href="${escapeHtml(canonical)}">${alternatives(routes)}
 ${socialMetadata(routes, { id, siteName: site.name, type: 'website', url: canonical, title, description, image, alt: title })}
 ${sample ? '<meta name="robots" content="noindex,follow">' : ''}<script type="application/ld+json">${ld}</script>`;
}

/** List canonical locales only. The negotiating root remains the x-default alternate. */
export function sitemap(locales: Locale[], docs: DocumentEntry[] = []): string {
  const entries: string[] = [];
  function addCluster(routes: Routes) {
    const links = alternatives(routes, 'xhtml:link');
    for (const [id, url] of routes) {
      if (id === 'x-default') continue;
      entries.push(`<url>\n<loc>${escapeHtml(url)}</loc>\n${links}\n</url>`);
    }
  }
  addCluster(profileRoutes(locales));
  const published = docs.filter((entry) => entry.status === 'published');
  for (const key of ['experience', 'blog', 'portfolio'] as const) {
    const enabled = locales.filter(
      ({ site }) =>
        site &&
        !site.hidden.includes(key) &&
        (key === 'experience'
          ? site.jobs.length && !isStarter(site)
          : published.some((item) => item.kind === key)),
    );
    if (enabled.length) addCluster(collectionRoutes(enabled, key));
  }
  const groups = new Map<string, DocumentEntry[]>();
  for (const entry of published) {
    const key = entry.kind + '/' + entry.slug;
    const siblings = groups.get(key) ?? [];
    siblings.push(entry);
    groups.set(key, siblings);
  }
  for (const siblings of groups.values()) addCluster(entryRoutes(siblings));
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${entries.join('\n')}
</urlset>
`;
}
