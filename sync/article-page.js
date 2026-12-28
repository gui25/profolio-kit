import { parse, parseFragment, serialize } from 'parse5';
import { escapeHtml as esc } from '../src/profile.ts';

const pathFor = ({ lang, slug, standalone }) =>
  '/' + lang + (standalone ? '/pages/' : '/blog/posts/') + slug + '/';

// A source MDX override may have the same slug as a standalone Studio post.
// Only advertise standalone editions with a real, public destination.
export function articleRoutes(data, post) {
  const matches = (data.posts || [])
    .filter(
      (item) =>
        !item.page &&
        item.draft === false &&
        !!item.standalone === !!post.standalone &&
        item.slug === post.slug,
    )
    .sort((a, b) => a.lang.localeCompare(b.lang));
  const routes = new Map(matches.map((item) => [item.lang, pathFor(item)]));
  return withDefault(routes);
}

function withDefault(routes) {
  const fallback = routes.get('en') ?? routes.get('pt-BR') ?? routes.values().next().value;
  if (fallback) routes.set('x-default', fallback);
  return routes;
}

const standalone = (project) =>
  project.id && !project.page && !project.draft && project.title?.trim();
const projectPath = (lang, project) =>
  '/' + lang + '/portfolio/projects/' + (project.slug || project.id) + '/';

export function projectRoutes(data, project, lang) {
  return translatedRoutes(data, project, lang, 'portfolio', 'projects', standalone, projectPath);
}

export function experienceRoutes(data, job, lang) {
  const visible = (item) =>
    item.id &&
    item.slug &&
    !item.draft &&
    Boolean(item.example) === Boolean(job.example) &&
    (item.title?.trim() || item.company?.trim());
  return translatedRoutes(
    data,
    job,
    lang,
    'experience',
    'jobs',
    visible,
    (locale, item) => '/' + locale + '/experience/' + item.slug + '/',
  );
}

// Translated copies keep their original ID even when their slugs are localized.
// Independently created copies may share an explicit slug. Never join groups
// when a locale already has two distinct entries represented in them.
function translatedRoutes(data, entry, lang, section, collection, visible, path) {
  if (!visible(entry)) return new Map();
  const groups = new Map();
  const bySlug = new Map();
  for (const [id, view] of [[data.lang, data], ...Object.entries(data.translations || {})]) {
    if (view.sections?.some((s) => s.id === section && s.hidden)) continue;
    for (const item of view[collection] || []) {
      if (!visible(item)) continue;
      if (!groups.has(item.id)) groups.set(item.id, new Map());
      groups.get(item.id).set(id, item);
      if (item.slug) {
        if (!bySlug.has(item.slug)) bySlug.set(item.slug, new Set());
        bySlug.get(item.slug).add(item.id);
      }
    }
  }
  for (const slug of [...bySlug.keys()].sort()) {
    const sets = new Set([...bySlug.get(slug)].map((id) => groups.get(id)));
    if (sets.size < 2) continue;
    const rows = [...sets].flatMap((group) => [...group]);
    const joined = new Map(rows);
    if (joined.size !== rows.length) continue;
    for (const item of joined.values()) groups.set(item.id, joined);
  }
  const group = groups.get(entry.id);
  if (group?.get(lang)?.id !== entry.id) return new Map();
  const routes = new Map(
    [...group].sort(([a], [b]) => a.localeCompare(b)).map(([id, item]) => [id, path(id, item)]),
  );
  return withDefault(routes);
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
function pageHead({
  routes,
  origin,
  entry,
  profile,
  home,
  label,
  description,
  image,
  lang,
  section,
}) {
  const project = section === 'portfolio';
  const experience = section === 'experience';
  const url = origin + routes.get(lang);
  const title = entry.seo?.title?.trim() || [entry.title, profile.name].filter(Boolean).join(' — ');
  const tags = {
    description,
    'og:type': section === 'blog' ? 'article' : 'website',
    'og:site_name': profile.name,
    'og:title': title,
    'og:description': description,
    'og:url': url,
    'og:locale': ogLanguage(lang),
    'og:image': image,
    'og:image:alt': entry.title,
    ...(section === 'blog' && { 'article:published_time': entry.date }),
    'twitter:card': 'summary_large_image',
    'twitter:title': title,
    'twitter:description': description,
    'twitter:image': image,
    'twitter:image:alt': entry.title,
  };
  const trail = [
    [home, origin + '/' + lang + '/'],
    ...(section === 'pages' ? [] : [[label, origin + '/' + lang + '/' + section + '/']]),
    [entry.title, url],
  ];
  const page = {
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
  };
  const schema = {
    '@context': 'https://schema.org',
    url,
    headline: entry.title,
    description,
    image,
    inLanguage: lang,
    ...(experience || section === 'pages'
      ? page
      : {
          '@type': project ? 'CreativeWork' : 'BlogPosting',
          '@id': url + '#content',
          ...(project ? { name: entry.title } : { datePublished: entry.date }),
          mainEntityOfPage: page,
          author:
            profile.name && profile.name !== 'Profolio Kit'
              ? {
                  '@type': 'Person',
                  '@id': origin + '/#person',
                  name: profile.name,
                  url: origin + '/' + lang + '/',
                }
              : undefined,
        }),
  };
  const links = [];
  if (experience && entry.example) links.push('<meta name="robots" content="noindex,follow">');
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

export function articlePage(html, data, post, origin, body) {
  if (post.page || post.draft !== false) throw new Error('Missing published article');
  return detailPage(
    html,
    data,
    post,
    post.lang,
    origin,
    body,
    post.standalone ? 'pages' : 'blog',
    articleRoutes(data, post),
  );
}

export function projectPage(html, data, project, lang, origin, body) {
  return detailPage(
    html,
    data,
    project,
    lang,
    origin,
    body,
    'portfolio',
    projectRoutes(data, project, lang),
  );
}

export function experiencePage(html, data, job, lang, origin, body) {
  const title = [job.title?.trim(), job.company?.trim()].filter(Boolean).join(' — ');
  return detailPage(
    html,
    data,
    { ...job, title },
    lang,
    origin,
    body,
    'experience',
    experienceRoutes(data, job, lang),
  );
}

export function projectCover(project) {
  const type = imageType(project.image);
  return type ? 'cover.' + (type === 'jpeg' ? 'jpg' : type) : '';
}

function imageType(image) {
  return image?.match(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/)?.[1];
}

function externalLink(value) {
  if (!value || !URL.canParse(value)) return '';
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password) return '';
  return (
    '<a class="button secondary" data-project-url href="' +
    esc(url.href) +
    '" rel="noopener noreferrer" dir="ltr">' +
    esc(url.hostname) +
    ' ↗</a>'
  );
}

// The shell is a generated localized listing. Only body is already safe HTML.
// Parse noscript content as markup to fix both versions of the language picker.
function detailPage(html, data, entry, lang, origin, body, section, routes) {
  const project = section === 'portfolio';
  const experience = section === 'experience';
  const profile = data.lang === lang ? data : data.translations?.[lang];
  if (!profile || !routes.has(lang)) throw new Error('Missing published detail');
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
  const label = section === 'pages' ? home : plain(listing).trim();
  for (const node of elements) {
    if (node.tagName !== 'a') continue;
    const locale = attr(node, 'hreflang');
    if (routes.has(locale)) put(node, 'href', routes.get(locale));
    else if (section === 'pages' && locale && /^[a-z]{2}(?:-[A-Z]{2})?$/.test(locale))
      put(node, 'href', '/' + locale + '/');
    if (attr(node, 'class') === 'brand') put(node, 'aria-label', profile.name + ' · ' + home);
  }
  const footer = elements.find((n) => n.tagName === 'footer');
  const credit = footer && [...nodes(footer)].find((n) => n.tagName === 'span');
  if (credit) credit.childNodes = parseFragment('© ' + esc(profile.name)).childNodes;
  const original = attr(elements.find((n) => attr(n, 'property') === 'og:image') || {}, 'content');
  const cover = project && projectCover(entry);
  const image = cover
    ? origin + routes.get(lang) + cover
    : original && URL.canParse(original) && new URL(original).origin === origin
      ? original
      : origin + '/share.png';
  const date =
    section !== 'blog'
      ? ''
      : new Intl.DateTimeFormat(lang, {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
          calendar: 'gregory',
          timeZone: 'UTC',
        }).format(new Date(entry.date));
  const deck = entry.description?.trim();
  const fragment = parseFragment(body);
  const description =
    entry.seo?.description?.trim() ||
    deck ||
    Array.from(children(fragment).map(plain).join(' ').replace(/\s+/gu, ' ').trim())
      .slice(0, 160)
      .join('') ||
    entry.title;
  const rtl = ['ar', 'fa', 'he'].includes(lang);
  const labels =
    typeof PROFOLIO_CODE_LABELS !== 'undefined' ? PROFOLIO_CODE_LABELS[lang] : undefined;
  const text =
    labels ?? (lang === 'pt-BR' ? ['Copiar código', 'Copiado'] : ['Copy code', 'Copied']);
  const icon =
    experience && imageType(entry.icon)
      ? '<img src="' + esc(entry.icon) + '" width="48" height="48" alt="" decoding="async">'
      : '';
  const dateTag =
    section !== 'blog'
      ? ''
      : '<time class="byline" datetime="' + esc(entry.date) + '">' + esc(date) + '</time>';
  const article = parseFragment(
    '<article class="reading wrap" data-studio-' +
      (experience ? 'experience' : project ? 'project' : section === 'pages' ? 'page' : 'article') +
      ' aria-labelledby="entry-title">' +
      '<div class="measure"><div class="entry-top"><a class="section-link" href="/' +
      esc(lang) +
      (section === 'pages' ? '' : '/' + section) +
      '/"><span aria-hidden="true">' +
      (rtl ? '→' : '←') +
      '</span> ' +
      esc(label) +
      '</a>' +
      dateTag +
      '</div>' +
      icon +
      '<h1 id="entry-title" dir="auto">' +
      esc(entry.title) +
      '</h1>' +
      (deck ? '<p class="deck" dir="auto">' + esc(deck) + '</p>' : '') +
      (project ? externalLink(entry.url) : '') +
      '</div>' +
      (cover
        ? '<div class="art" aria-hidden="true"><img src="' +
          esc(image) +
          '" alt="" decoding="async"></div>'
        : '') +
      '<div class="prose measure" lang="' +
      esc(lang) +
      '" dir="' +
      (rtl ? 'rtl' : 'ltr') +
      '" data-copy-label="' +
      esc(text[0]) +
      '" data-copied-label="' +
      esc(text[1]) +
      '"></div></article>',
  );
  const prose = [...nodes(article)].find((n) => attr(n, 'class') === 'prose measure');
  prose.childNodes = fragment.childNodes;
  main.childNodes = article.childNodes;
  const tags = pageHead({
    routes,
    origin,
    entry,
    profile,
    home,
    label,
    description,
    image,
    lang,
    section,
  });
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
