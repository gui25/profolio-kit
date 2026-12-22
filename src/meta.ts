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

function alternatives(locales: Locale[], element: 'link' | 'xhtml:link') {
  const destinations = locales.map(({ id }) => [id, pageUrl(id)]);
  destinations.push(['x-default', `${origin}/`]);
  return destinations
    .map(
      ([language, url]) =>
        `<${element} rel="alternate" hreflang="${escapeHtml(language)}" href="${escapeHtml(url)}" />`,
    )
    .join('\n');
}

export function metadata(locale: Locale, locales: Locale[]): string {
  const { copy, id } = locale;
  const canonical = pageUrl(id);
  const { title, description: summary, employer, shareTitle, shareDescription } = seoText(locale);
  const site = locale.site;
  const customImage = site?.seo[id].image;
  const shareImage = origin + (customImage || '/share.png');
  const { language, region } = new Intl.Locale(id).maximize();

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

  const social = {
    'og:type': starter ? 'website' : 'profile',
    'og:site_name': site?.name ?? profile.name,
    'og:title': shareTitle,
    'og:description': shareDescription,
    'og:url': canonical,
    'og:locale': `${language}_${region}`,
    'og:image': shareImage,
    ...(customImage
      ? { 'og:image:type': 'image/webp' }
      : { 'og:image:type': 'image/png', 'og:image:width': '1200', 'og:image:height': '630' }),
    'og:image:alt': title,
    'twitter:card': 'summary_large_image',
    'twitter:title': shareTitle,
    'twitter:description': shareDescription,
    'twitter:image': shareImage,
    'twitter:image:alt': title,
  };
  const cards = Object.entries(social).map(([key, value]) => {
    const field = key.startsWith('og:') ? 'property' : 'name';
    return `<meta ${field}="${key}" content="${escapeHtml(value)}">`;
  });
  return [
    `<title>${escapeHtml(title)}</title>`,
    `<meta name="description" content="${escapeHtml(summary)}">`,
    `<link rel="canonical" href="${escapeHtml(canonical)}">`,
    alternatives(locales, 'link'),
    ...cards,
    `<script type="application/ld+json">${structured}</script>`,
  ].join('\n');
}

/** List canonical locales only. The negotiating root remains the x-default alternate. */
export function sitemap(locales: Locale[], docs: DocumentEntry[] = []): string {
  const links = alternatives(locales, 'xhtml:link');
  const entries = locales.map(
    ({ id }) => `<url>\n<loc>${escapeHtml(pageUrl(id))}</loc>\n${links}\n</url>`,
  );
  for (const entry of docs) {
    if (entry.status === 'published')
      entries.push(
        '<url><loc>' + escapeHtml(origin + entryPath(entry.locale, entry)) + '</loc></url>',
      );
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${entries.join('\n')}
</urlset>
`;
}
