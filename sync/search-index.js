import { defaultTreeAdapter as tree, parse, parseFragment, serialize } from 'parse5';
import { articleRoutes } from './article-page.js';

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

// The incoming template contains static MDX cards. Keep their artwork, tags and
// positions when a Studio revision overrides an existing document.
export function indexPage(html, data, lang, section, origin) {
  if (section !== '' && section !== 'blog') return html;
  const entries = published(data)
    .filter((post) => post.lang === lang)
    .sort((a, b) => b.date.localeCompare(a.date));
  if (!entries.length) return html;
  const doc = parse(html);
  const listing = section === 'blog';
  const area = find(doc, (node) => attr(node, 'id') === (listing ? 'results' : 'blog'));
  const list = listing ? area : find(area, (node) => hasClass(node, 'story-list'));
  if (!list) return html;
  const format = new Intl.DateTimeFormat(lang, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
    calendar: 'gregory',
  });
  const cards = list.childNodes.filter((node) => hasClass(node, 'story'));
  const existing = new Map(cards.map((card) => [attr(card, 'href'), card]));
  const added = [];
  for (const post of entries) {
    const card = existing.get('/' + lang + '/blog/' + (post.page || 'posts/' + post.slug) + '/');
    const story = updateStory(card, post, format, listing);
    if (!card) added.push(story);
  }
  const ordered = added.concat(cards);
  list.childNodes = [];
  for (const card of listing ? ordered : ordered.slice(0, 3)) tree.appendChild(list, card);
  if (entries.some((post) => !post.page)) {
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
          url: new URL(attr(node, 'href'), origin).href,
          name: find(node, (child) => child.tagName === 'h2')?.childNodes[0]?.value || '',
        })),
      };
      setText(schema, JSON.stringify(value).replaceAll('<', '\\u003c'));
    }
  }
  return serialize(doc);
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
  if (!posts.length) return xml;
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
  const languages = [...new Set(posts.map((post) => post.lang))].sort();
  const listings = new Map(languages.map((lang) => [lang, '/' + lang + '/blog/']));
  listings.set(
    'x-default',
    listings.get('en') ?? listings.get('pt-BR') ?? listings.values().next().value,
  );
  cluster(listings);
  for (const post of new Map(posts.map((post) => [post.slug, post])).values()) {
    cluster(articleRoutes(data, post));
  }
  if (!additions.length) return xml;
  return xml.replace('</urlset>', () => additions.join('\n') + '\n</urlset>');
}
