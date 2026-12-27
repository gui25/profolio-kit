import { parse, parseFragment, serialize } from 'parse5';
import { escapeHtml as esc } from '../src/profile.ts';

const pathFor = ({ lang, slug }) => '/' + lang + '/blog/posts/' + slug + '/';

// A source MDX override may have the same slug as a standalone Studio post.
// Only advertise standalone editions with a real, public destination.
export function articleRoutes(data, post) {
  const matches = (data.posts || [])
    .filter((item) => !item.page && item.draft === false && item.slug === post.slug)
    .sort((a, b) => a.lang.localeCompare(b.lang));
  const routes = new Map(matches.map((item) => [item.lang, pathFor(item)]));
  const fallback = routes.get('en') ?? routes.get('pt-BR') ?? routes.values().next().value;
  if (fallback) routes.set('x-default', fallback);
  return routes;
}

const attr = (node, key) => node.attrs?.find((a) => a.name === key)?.value;
const put = (node, name, value) => {
  const attribute = node.attrs.find((a) => a.name === name);
  if (attribute) attribute.value = value;
};
const children = (node) => node.childNodes || [];
const plain = (node) =>
  node.nodeName === '#text' ? node.value : children(node).map(plain).join('');
function* nodes(node) {
  for (const child of children(node)) {
    if (!child.tagName) continue;
    yield child;
    yield* nodes(child);
  }
}
function ogLanguage(id) {
  const { language, region } = new Intl.Locale(id).maximize();
  return language + '_' + region;
}
function pageHead({ routes, origin, post, profile, home, blog, description, image }) {
  const url = origin + pathFor(post);
  const lang = post.lang;
  const title = [post.title, profile.name].filter(Boolean).join(' — ');
  const tags = {
    description,
    'og:type': 'article',
    'og:site_name': profile.name,
    'og:title': title,
    'og:description': description,
    'og:url': url,
    'og:locale': ogLanguage(lang),
    'og:image': image,
    'og:image:alt': post.title,
    'article:published_time': post.date,
    'twitter:card': 'summary_large_image',
    'twitter:title': title,
    'twitter:description': description,
    'twitter:image': image,
    'twitter:image:alt': post.title,
  };
  const trail = [
    [home, origin + '/' + lang + '/'],
    [blog, origin + '/' + lang + '/blog/'],
    [post.title, url],
  ];
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    '@id': url + '#content',
    url,
    headline: post.title,
    description,
    image,
    inLanguage: lang,
    datePublished: post.date,
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': url,
      name: title,
      inLanguage: lang,
      breadcrumb: {
        '@type': 'BreadcrumbList',
        itemListElement: trail.map(([name, item], i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name,
          item,
        })),
      },
    },
    author:
      profile.name && profile.name !== 'Profolio Kit'
        ? {
            '@type': 'Person',
            '@id': origin + '/#person',
            name: profile.name,
            url: origin + '/' + lang + '/',
          }
        : undefined,
  };
  const links = [];
  for (const [locale, path] of routes) {
    links.push(
      '<link rel="alternate" hreflang="' + esc(locale) + '" href="' + esc(origin + path) + '">',
    );
    if (locale !== lang && locale !== 'x-default')
      links.push('<meta property="og:locale:alternate" content="' + esc(ogLanguage(locale)) + '">');
  }
  return [
    '<title>' + esc(title) + '</title>',
    '<link rel="canonical" href="' + esc(url) + '">',
    ...links,
    ...Object.entries(tags).map(
      ([key, value]) =>
        '<meta ' +
        (key.includes(':') && !key.startsWith('twitter:') ? 'property' : 'name') +
        '="' +
        key +
        '" content="' +
        esc(value) +
        '">',
    ),
    '<script type="application/ld+json">' +
      JSON.stringify(schema).replaceAll('<', '\\u003c') +
      '</script>',
  ].join('\n');
}
function listingMetadata(node) {
  const property = attr(node, 'property') || '';
  const name = attr(node, 'name') || '';
  return (
    node.tagName === 'title' ||
    (node.tagName === 'link' && ['canonical', 'alternate'].includes(attr(node, 'rel'))) ||
    (node.tagName === 'meta' &&
      (/^(og|article):/.test(property) || /^(robots$|description$|twitter:)/.test(name))) ||
    (node.tagName === 'script' &&
      (attr(node, 'type') === 'application/ld+json' || attr(node, 'src') === '/listing.js')) ||
    (node.tagName === 'link' && attr(node, 'href') === '/listing.css')
  );
}

// The shell is a generated localized listing. Only body is already safe HTML.
// Parse noscript content as markup to fix both versions of the language picker.
export function articlePage(html, data, post, origin, body) {
  const routes = articleRoutes(data, post);
  const lang = post.lang;
  const profile = data.lang === lang ? data : data.translations?.[lang];
  if (post.page || post.draft !== false || !profile || !routes.has(lang))
    throw new Error('Missing published article');
  const tree = parse(html, { scriptingEnabled: false });
  const elements = [...nodes(tree)];
  const head = elements.find((n) => n.tagName === 'head');
  const main = elements.find((n) => n.tagName === 'main');
  const listing = elements.find((n) => attr(n, 'id') === 'list-title');
  if (
    !main ||
    !listing ||
    attr(
      elements.find((n) => n.tagName === 'html'),
      'lang',
    ) !== lang
  )
    throw new Error('Missing localized listing');
  const home =
    plain(elements.find((n) => attr(n, 'href') === '/' + lang + '/#home') || {}).trim() ||
    profile.name;
  const blog = plain(listing).trim();
  for (const node of elements) {
    if (node.tagName !== 'a') continue;
    const locale = attr(node, 'hreflang');
    if (routes.has(locale)) put(node, 'href', routes.get(locale));
    if (attr(node, 'class') === 'brand') put(node, 'aria-label', profile.name + ' · ' + home);
  }
  const footer = elements.find((n) => n.tagName === 'footer');
  const credit = footer && [...nodes(footer)].find((n) => n.tagName === 'span');
  if (credit) credit.childNodes = parseFragment('© ' + esc(profile.name)).childNodes;
  const original = attr(elements.find((n) => attr(n, 'property') === 'og:image') || {}, 'content');
  const image =
    original && URL.canParse(original) && new URL(original).origin === origin
      ? original
      : origin + '/share.png';
  const date = new Intl.DateTimeFormat(lang, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    calendar: 'gregory',
    timeZone: 'UTC',
  }).format(new Date(post.date));
  const deck = post.description?.trim();
  const fragment = parseFragment(body);
  const description =
    deck ||
    Array.from(children(fragment).map(plain).join(' ').replace(/\s+/gu, ' ').trim())
      .slice(0, 160)
      .join('') ||
    post.title;
  const rtl = ['ar', 'fa', 'he'].includes(lang);
  const text = lang === 'pt-BR' ? ['Copiar código', 'Copiado'] : ['Copy code', 'Copied'];
  const article = parseFragment(
    '<article class="reading wrap" data-studio-article aria-labelledby="entry-title">' +
      '<div class="measure"><div class="entry-top"><a class="section-link" href="/' +
      esc(lang) +
      '/blog/"><span aria-hidden="true">' +
      (rtl ? '→' : '←') +
      '</span> ' +
      esc(blog) +
      '</a>' +
      '<time class="byline" datetime="' +
      esc(post.date) +
      '">' +
      esc(date) +
      '</time></div>' +
      '<h1 id="entry-title" dir="auto">' +
      esc(post.title) +
      '</h1>' +
      (deck ? '<p class="deck" dir="auto">' + esc(deck) + '</p>' : '') +
      '</div><div class="prose measure" lang="' +
      esc(lang) +
      '" dir="' +
      (rtl ? 'rtl' : 'ltr') +
      '" data-copy-label="' +
      text[0] +
      '" data-copied-label="' +
      text[1] +
      '"></div></article>',
  );
  const prose = [...nodes(article)].find((n) => attr(n, 'class') === 'prose measure');
  prose.childNodes = fragment.childNodes;
  main.childNodes = article.childNodes;
  const tags = pageHead({ routes, origin, post, profile, home, blog, description, image });
  const index = head.childNodes.findIndex(listingMetadata);
  head.childNodes = head.childNodes.filter((n) => !listingMetadata(n));
  const additions = parseFragment(
    head,
    tags +
      '<script src="/reader.js" defer></script>' +
      (head.childNodes.some((n) => attr(n, 'href') === '/reader.css')
        ? ''
        : '<link rel="stylesheet" href="/reader.css">'),
  );
  head.childNodes.splice(index === -1 ? head.childNodes.length : index, 0, ...additions.childNodes);
  return serialize(tree, { scriptingEnabled: false });
}
