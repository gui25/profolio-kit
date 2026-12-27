import { parse, serialize } from 'parse5';
import { publicContent } from '../designer/state.js';
import { editionMetadata, structuredText, sourceProjectRoutes } from './metadata.js';

// Never read a Studio session, authenticated endpoint or private draft in the site build.
export async function publicSnapshot(url, request = fetch, missing = undefined) {
  try {
    const source = new URL(url);
    if (
      !/^https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com\/portfolio\.json$/.test(source.href)
    )
      return;
    const response = await request(source, {
      redirect: 'error',
      credentials: 'omit',
      cache: 'no-store',
      signal: AbortSignal.timeout(6000),
    });
    if (response.status === 404) return missing;
    if (!response.ok || Number(response.headers.get('content-length')) > 4000000) return;
    const text = await response.text();
    if (Buffer.byteLength(text) > 4000000) return;
    return publicContent(JSON.parse(text));
  } catch {
    console.warn('Public edition unavailable. Keeping generated page metadata.');
  }
}

const attr = (node, key) => node.attrs?.find((a) => a.name === key)?.value;
export function staticHead(html, path, data) {
  if (!data) return html;
  const end = html.indexOf('</head>');
  if (end < 0 || !html.includes('<head>')) return html;
  const tree = parse(html.slice(0, end) + '</head>');
  const head = tree.childNodes
    .find((n) => n.tagName === 'html')
    .childNodes.find((n) => n.tagName === 'head');
  const nodes = head.childNodes;
  const canonical = nodes.find((node) => attr(node, 'rel') === 'canonical');
  const title = nodes.find((node) => node.tagName === 'title')?.childNodes[0];
  if (!title) return html;
  const info = editionMetadata(data, path, attr(canonical, 'href'), title.value.split(' · ')[0]);
  if (!info) return html;
  title.value = info.title;
  let updated = false;
  for (const node of nodes) {
    if (node.tagName === 'meta') {
      const key = attr(node, 'property') || attr(node, 'name');
      const content = node.attrs.find((a) => a.name === 'content');
      if (content && Object.hasOwn(info.meta, key)) content.value = info.meta[key];
    }
    if (
      attr(node, 'type') === 'application/ld+json' &&
      JSON.parse(node.childNodes[0].value)['@type'] !== 'BreadcrumbList'
    ) {
      node.childNodes[0].value = structuredText(info, node.childNodes[0].value);
      updated = true;
    }
  }
  const [, lang, section, slug] = path.split('/');
  let localized = '';
  if (section === 'portfolio' && slug) {
    const routes = sourceProjectRoutes(data, slug);
    if (routes.has(lang)) {
      const base = new URL(info.canonical).origin;
      head.childNodes = nodes.filter(
        (node) =>
          !(attr(node, 'name') === 'robots' && attr(node, 'content') === 'noindex,follow') &&
          !attr(node, 'hreflang') &&
          attr(node, 'property') !== 'og:locale:alternate',
      );
      for (const [id, route] of routes) {
        localized += '<link rel="alternate" hreflang="' + id + '" href="' + base + route + '">';
        if (id !== lang && id !== 'x-default') {
          const locale = new Intl.Locale(id).maximize();
          localized +=
            '<meta property="og:locale:alternate" content="' +
            locale.language +
            '_' +
            locale.region +
            '">';
        }
      }
    }
  }
  const extra = updated
    ? ''
    : '<script type="application/ld+json">' + structuredText(info) + '</script>';
  return (
    html.slice(0, html.indexOf('<head>') + 6) +
    serialize(head) +
    localized +
    extra +
    html.slice(end)
  );
}
