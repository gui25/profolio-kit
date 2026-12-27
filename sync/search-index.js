import {
  defaultTreeAdapter as tree,
  parse,
  parseFragment,
  serialize,
  serializeOuter,
} from 'parse5';
import { articleRoutes, projectCover, projectRoutes } from './article-page.js';
import { sourceProjectRoutes } from './metadata.js';
import { projectLink } from './native.js';

const attr = (node, key) => node?.attrs?.find((a) => a.name === key)?.value;
const hasClass = (node, name) => attr(node, 'class')?.split(/\s+/).includes(name);
function find(node, test) {
  if (!node || test(node)) return node;
  for (const child of node.childNodes ?? []) {
    const hit = find(child, test);
    if (hit) return hit;
  }
}
function setText(node, value) {
  if (!node) return;
  node.childNodes = [];
  tree.insertText(node, value);
}
function published(data) {
  return (data?.posts || []).filter((post) => post.draft === false);
}

function updateStory(card, post, format, listing) {
  const link = '/' + post.lang + '/blog/' + (post.page || 'posts/' + post.slug) + '/';
  const heading = listing ? 'h2' : 'h3';
  if (!card) {
    card = parseFragment(
      '<a class="story" data-tags="[]"><span class="byline"><time></time></span><' +
        heading +
        ' dir="auto"></' +
        heading +
        '><p dir="auto"></p></a>',
    ).childNodes[0];
    tree.adoptAttributes(card, [{ name: 'href', value: link }]);
  }
  const time = find(card, (node) => node.tagName === 'time');
  if (time) {
    time.attrs = [{ name: 'datetime', value: post.date }];
    setText(time, format.format(new Date(post.date)));
  }
  const title = find(card, (node) => node.tagName === heading);
  const summary = find(card, (node) => node.tagName === 'p');
  for (const el of [title, summary]) {
    if (el)
      el.attrs = [
        { name: 'lang', value: post.lang },
        { name: 'dir', value: 'auto' },
      ];
  }
  setText(title, post.title);
  setText(
    summary,
    post.description ?? (post.body || '').replace(/<[^>]*>|[#*`]/g, '').slice(0, 140),
  );
  return card;
}

function setAttr(node, name, value) {
  node.attrs = node.attrs.filter((a) => a.name !== name);
  if (value !== undefined) node.attrs.push({ name, value });
}

function indexable(project) {
  if (!project.title?.trim()) return false;
  if (!project.page) return Boolean(project.id);
  return Boolean(
    project.body?.trim() || project.seo?.title?.trim() || project.seo?.description?.trim(),
  );
}

// A legacy card may carry an absolute URL to a source document. Reuse artwork
// only if it belongs to this site and to that exact page.
function projectCards(doc, cards, view, listing, origin) {
  const lang = view.lang;
  const existing = new Map(cards.map((card) => [attr(card, 'href'), card]));
  const heading = listing ? 'h2' : 'h3';
  const projects = view.projects.filter((p) => p.title?.trim());
  function paint(art, project, image, eager = false) {
    if (!art) return;
    const label = find(art, (node) => hasClass(node, 'art-title'));
    if (label)
      for (const node of label.childNodes)
        if (node.nodeName === '#text' && node.value.trim()) node.value = project?.title || '';
    if (image) {
      const img = parseFragment('<img alt="" decoding="async">').childNodes[0];
      setAttr(img, 'src', image);
      art.childNodes = [];
      tree.appendChild(art, img);
    }
    const imageNode = find(art, (node) => node.tagName === 'img');
    if (imageNode) setAttr(imageNode, 'loading', eager ? 'eager' : 'lazy');
  }
  const ordered = projects.map((project) => {
    const link = projectLink(project, lang);
    const url = link && new URL(link, origin);
    const path = url && url.origin === origin && !url.search && !url.hash ? url.pathname : null;
    const source = existing.get(path);
    if (source) existing.delete(path);
    const card =
      source ||
      parseFragment(
        '<a class="story" data-tags="[]"><div class="art" aria-hidden="true"><span class="art-title" dir="auto"></span></div><' +
          heading +
          '></' +
          heading +
          '><p></p></a>',
      ).childNodes[0];
    setAttr(card, 'href', link || undefined);
    for (const [tag, value] of [
      [heading, project.title],
      ['p', project.description || ''],
    ]) {
      const node = find(card, (n) => n.tagName === tag);
      if (!node) continue;
      setAttr(node, 'lang', lang);
      setAttr(node, 'dir', 'auto');
      setText(node, value);
    }
    const art = find(card, (n) => hasClass(n, 'art'));
    if (!source && art)
      setText(
        find(art, (n) => hasClass(n, 'art-title')),
        project.title,
      );
    // Reference the same public cover as the social metadata instead of
    // embedding potentially megabytes of repeated data URLs in each list.
    const cover = projectCover(project);
    paint(art, project, cover && (project.page || project.id) ? link + cover : '');
    return card;
  });
  if (!listing) {
    const hero = find(doc, (n) => hasClass(n, 'hero-project'));
    if (hero) {
      const first = projects[0];
      const href = attr(ordered[0], 'href');
      setAttr(hero, 'href', href);
      setAttr(hero, 'hidden', first || view.image ? undefined : '');
      setText(
        find(hero, (n) => n.tagName === 'bdi'),
        first?.title || '',
      );
      const caption = hero.childNodes.find((n) => n.tagName === 'div' && !hasClass(n, 'art'));
      if (caption) setAttr(caption, 'hidden', first ? undefined : '');
      const current = hero.childNodes.find((n) => hasClass(n, 'art'));
      const feature = find(ordered[0], (n) => hasClass(n, 'art'));
      if (current) {
        const art = parseFragment(
          feature ? serializeOuter(feature) : '<div class="art" aria-hidden="true"></div>',
        ).childNodes[0];
        const heroImage = view.image?.length <= 150000 && projectCover(view) ? view.image : '';
        paint(art, first, heroImage, true);
        tree.insertBefore(hero, art, current);
        tree.detachNode(current);
      }
    }
  }
  return ordered;
}

function blogCards(cards, entries, lang, listing) {
  const format = new Intl.DateTimeFormat(lang, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
    calendar: 'gregory',
  });
  const existing = new Map(cards.map((card) => [attr(card, 'href'), card]));
  const added = [];
  for (const post of entries) {
    const card = existing.get('/' + lang + '/blog/' + (post.page || 'posts/' + post.slug) + '/');
    const story = updateStory(card, post, format, listing);
    if (!card) added.push(story);
  }
  return added.concat(cards);
}

function renderList(doc, area, list, ordered, listing, realContent, lang, origin) {
  list.childNodes = [];
  for (const card of listing ? ordered : ordered.slice(0, 3)) tree.appendChild(list, card);
  if (realContent) {
    if (!listing) area.attrs = area.attrs.filter((a) => a.name !== 'data-nosnippet');
    else {
      // Remove only the generated sample directive, never unrelated robots policy.
      const robots = find(
        doc,
        (node) => attr(node, 'name') === 'robots' && attr(node, 'content') === 'noindex,follow',
      );
      if (robots) tree.detachNode(robots);
    }
  }
  if (listing) {
    const count = find(
      find(doc, (node) => hasClass(node, 'list-filter')),
      (node) => node.tagName === 'output',
    );
    const n = new Intl.NumberFormat(lang).format(ordered.length);
    setText(count, n + ' / ' + n);
    const schema = find(
      doc,
      (node) =>
        attr(node, 'type') === 'application/ld+json' &&
        node.childNodes[0]?.value.includes('"CollectionPage"'),
    );
    if (schema) {
      const value = JSON.parse(schema.childNodes[0].value);
      value.mainEntity = {
        '@type': 'ItemList',
        numberOfItems: ordered.length,
        itemListElement: ordered.map((node, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          url: attr(node, 'href') ? new URL(attr(node, 'href'), origin).href : undefined,
          name: find(node, (child) => child.tagName === 'h2')?.childNodes[0]?.value || '',
        })),
      };
      setText(schema, JSON.stringify(value).replaceAll('<', '\\u003c'));
    }
  }
}

// Studio projects replace the source collection. Blog posts augment it.
export function indexPage(html, data, lang, section, origin) {
  if (!['', 'blog', 'portfolio'].includes(section)) return html;
  const view = data.lang === lang ? data : data.translations?.[lang];
  const entries = published(data)
    .filter((post) => post.lang === lang)
    .sort((a, b) => b.date.localeCompare(a.date));
  const listing = !!section;
  let doc;
  for (const kind of listing ? [section] : ['portfolio', 'blog']) {
    const projects = kind === 'portfolio';
    if (projects ? !Array.isArray(view?.projects) : !entries.length) continue;
    doc ??= parse(html);
    const area = find(doc, (node) => attr(node, 'id') === (listing ? 'results' : kind));
    const list = listing ? area : find(area, (node) => hasClass(node, 'story-list'));
    if (!list) continue;
    const cards = list.childNodes.filter((node) => hasClass(node, 'story'));
    const ordered = projects
      ? projectCards(doc, cards, view, listing, origin)
      : blogCards(cards, entries, lang, listing);
    const realContent = projects
      ? view.projects.some(indexable)
      : entries.some((post) => !post.page);
    renderList(doc, area, list, ordered, listing, realContent, lang, origin);
    if (projects && !listing && !ordered.length) setAttr(area, 'hidden', '');
  }
  return doc ? serialize(doc) : html;
}

const xmlText = (s) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
export function sitemap(xml, data, origin) {
  const posts = published(data).filter((post) => !post.page);
  const editions = [data, ...Object.values(data?.translations || {})].filter((view) =>
    view?.projects?.some(indexable),
  );
  if (!posts.length && !editions.length) return xml;
  const existing = new Set([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]));
  const additions = [];
  function cluster(routes) {
    const links = [...routes]
      .map(
        ([id, path]) =>
          '<xhtml:link rel="alternate" hreflang="' +
          xmlText(id) +
          '" href="' +
          xmlText(origin + path) +
          '" />',
      )
      .join('\n');
    for (const [id, path] of routes) {
      const url = xmlText(origin + path);
      if (id === 'x-default' || existing.has(url)) continue;
      existing.add(url);
      additions.push('<url>\n<loc>' + url + '</loc>\n' + links + '\n</url>');
    }
  }
  function addListing(languages, section) {
    if (!languages.length) return;
    const listings = new Map(
      [...new Set(languages)].sort().map((lang) => [lang, '/' + lang + '/' + section + '/']),
    );
    listings.set(
      'x-default',
      listings.get('en') ?? listings.get('pt-BR') ?? listings.values().next().value,
    );
    cluster(listings);
  }
  addListing(
    posts.map((post) => post.lang),
    'blog',
  );
  addListing(
    editions.map((view) => view.lang),
    'portfolio',
  );
  for (const view of editions)
    for (const project of view.projects.filter(indexable)) {
      if (existing.has(xmlText(origin + projectLink(project, view.lang)))) continue;
      cluster(
        project.page
          ? sourceProjectRoutes(data, project.page)
          : projectRoutes(data, project, view.lang),
      );
    }
  for (const post of new Map(posts.map((post) => [post.slug, post])).values()) {
    cluster(articleRoutes(data, post));
  }
  if (!additions.length) return xml;
  return xml.replace('</urlset>', () => additions.join('\n') + '\n</urlset>');
}
