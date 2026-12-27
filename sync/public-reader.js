import { staticHead } from './public-head.mjs';
import { createHash } from 'node:crypto';
import { pageSlug, projectLink } from './native.js';
import { articlePage, experiencePage, projectPage, projectCover } from './article-page.js';
import { articleBody } from './article-body.js';
import { indexPage, sitemap } from './search-index.js';
import { languages, ensureJobAddresses } from '../designer/state.js';
import { parse, serialize, parseFragment } from 'parse5';

const escapeText = (text) =>
  String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// Only generated paths are looked up. No request path is used as a file name.
export function routeFor(path) {
  if (path === '/sitemap.xml') return { template: path, xml: true };
  const image = path.match(/\/(cover\.(?:jpg|png|webp))$/)?.[1];
  if (image) path = path.slice(0, -image.length);
  const found = path.match(
    /^\/([a-z]{2}(?:-[A-Z]{2})?)\/(?:(blog|portfolio|experience)\/(?:((?:posts|projects)\/)?([a-z0-9-]{1,90})\/)?)?$/,
  );
  if (!found) return;
  const [, lang, section = '', posts, slug] = found;
  if (
    !Object.hasOwn(languages, lang) ||
    (slug && !slugPattern.test(slug)) ||
    (posts === 'posts/' && section !== 'blog') ||
    (posts === 'projects/' && section !== 'portfolio') ||
    (image && (!slug || section !== 'portfolio')) ||
    (section === 'experience' && slug?.length > 80)
  )
    return;
  return {
    lang,
    section,
    slug,
    image,
    standalone: !!posts || (section === 'experience' && !!slug),
    template: posts || (section === 'experience' && slug) ? '/' + lang + '/' + section + '/' : path,
  };
}

function renderFields(html, view, item) {
  const doc = parse(html);
  const put = (node, value) => {
    node.childNodes = [{ nodeName: '#text', value, parentNode: node }];
  };
  function visit(node) {
    const attr = (k) => node.attrs?.find((a) => a.name === k)?.value;
    const has = (k) => attr('class')?.split(' ').includes(k);
    if (item) {
      if (attr('id') === 'entry-title') return put(node, item.title);
      if (has('deck')) return put(node, item.description || '');
      if (has('prose') && item.body !== undefined) {
        node.childNodes = parseFragment(articleBody(item)).childNodes;
        for (const child of node.childNodes) child.parentNode = node;
        return;
      }
      if (
        node.tagName === 'time' &&
        item.date &&
        node.parentNode?.attrs?.some((a) => a.name === 'class' && a.value.includes('entry-top'))
      ) {
        const date = node.attrs.find((a) => a.name === 'datetime');
        if (date) date.value = item.date;
        return put(
          node,
          new Intl.DateTimeFormat(view.lang, {
            dateStyle: 'medium',
            timeZone: 'UTC',
            calendar: 'gregory',
          }).format(new Date(item.date)),
        );
      }
    } else {
      if (attr('id') === 'name') {
        const cursor = node.childNodes.find((n) => n.tagName === 'span');
        put(node, view.name);
        if (cursor) node.childNodes.push(cursor);
        return;
      }
      if (has('intro')) return put(node, view.bio);
      if (
        has('eyebrow') &&
        node.parentNode?.attrs?.some((a) => a.name === 'class' && a.value.includes('hero-copy'))
      ) {
        const role = node.childNodes.find((n) => n.tagName === 'span');
        if (role) put(role, view.role);
      }
    }
    for (const child of node.childNodes || []) visit(child);
  }
  visit(doc);
  return serialize(doc);
}

// Reuse the public locale so the browser does not make another Blob request
// or hydrate against a different release. Large galleries load separately.
function resultFor(html, data, view) {
  const { translations, posts, ...profile } = view;
  const current = {
    ...profile,
    posts: (data.posts || []).filter((post) => post.lang === view.lang && !post.draft),
  };
  const state = JSON.stringify(current).replaceAll('<', '\\u003c');
  if (Buffer.byteLength(state) <= 256000 && Buffer.byteLength(html) < 4000000)
    html = html.replace(
      '</body>',
      () => '<script id="public-edition" type="application/json">' + state + '</script></body>',
    );
  return { status: 200, body: html };
}

// Earlier link-only cards did not have a project ID. Derive a stable public
// identity without rewriting the user's draft or treating third-party links as local pages.
function legacyProjects(data, origin) {
  const edition = (view) => {
    const used = new Set(view.projects.flatMap((p) => [p.id, p.slug]));
    const projects = view.projects.map((p) => {
      if (p.page || p.id || !p.title.trim() || pageSlug(p, origin, view.lang)) return p;
      let id,
        n = 0;
      do {
        const key = createHash('sha256')
          .update(JSON.stringify([p.url || p.title, n++]))
          .digest('hex')
          .slice(0, 32);
        id = [
          key.slice(0, 8),
          key.slice(8, 12),
          key.slice(12, 16),
          key.slice(16, 20),
          key.slice(20),
        ].join('-');
      } while (used.has(id));
      used.add(id);
      return { ...p, id };
    });
    return {
      ...view,
      projects,
      ...(view.jobs ? { jobs: ensureJobAddresses(view.jobs.map((j) => ({ ...j }))) } : {}),
    };
  };
  const result = edition(data);
  if (data.translations)
    result.translations = Object.fromEntries(
      Object.entries(data.translations).map(([lang, view]) => [lang, edition(view)]),
    );
  return result;
}

export async function readPage(url, { origin, template, snapshot, examples = {} }) {
  const path = url.pathname;
  const route = routeFor(path);
  const error = (status, lang = 'en') => ({
    status,
    body:
      '<!doctype html><html lang="' +
      lang +
      '"><meta charset="utf-8"><meta name="robots" content="noindex"><title>' +
      status +
      '</title><h1>' +
      status +
      '</h1><a href="/' +
      lang +
      '/">' +
      escapeText(languages[lang]) +
      '</a></html>',
  });
  if (!route) return error(404);
  const { lang, section, slug, standalone, xml, image } = route;
  let html = await template(route.template);
  if (!html) return error(404, lang);
  // The editor starts from the static example to avoid replaying deleted overrides.
  if (!standalone && !image && !xml && url.searchParams.get('studio-template') === '1')
    return { status: 200, body: html, seed: true };
  const legacy = section === 'blog' && !slug && url.searchParams.get('post');
  if (legacy && slugPattern.test(legacy) && legacy.length <= 80)
    return { status: 308, location: '/' + lang + '/blog/posts/' + legacy + '/', body: '' };
  const published = await snapshot();
  const data = published ? legacyProjects(published, origin) : published;
  if (xml) return { status: 200, xml: true, body: data ? sitemap(html, data, origin) : html };
  const view = data?.lang === lang ? data : data?.translations?.[lang];
  const seed = !view?.jobs && examples[lang];
  if (section === 'experience' && slug) {
    const job = (seed || view)?.jobs?.find(
      (j) => j.slug === slug && !j.draft && (j.company.trim() || j.title.trim()),
    );
    if (!job) return error(data === undefined ? 503 : 404, lang);
    const registry = seed
      ? {
          ...seed,
          translations: Object.fromEntries(
            Object.entries(examples).filter(
              ([id]) => id !== lang && !(data?.lang === id ? data : data?.translations?.[id])?.jobs,
            ),
          ),
        }
      : data;
    const body = articleBody({ ...job, lang });
    html = experiencePage(html, registry, job, lang, origin, body);
    return seed ? { status: 200, body: html } : resultFor(html, data, view);
  }
  if (section === 'portfolio') {
    const oldID = !slug && url.searchParams.get('project');
    if ((standalone || image || oldID) && data === undefined) return error(503, lang);
    const projects = view?.projects || [];
    const publishedProjects = projects.filter((p) => p.id && !p.page && p.title.trim());
    if (oldID) {
      const entry = publishedProjects.find((p) => p.id === oldID);
      if (!entry) return error(404, lang);
      return { status: 307, location: projectLink(entry, lang), body: '' };
    }
    const project = standalone
      ? publishedProjects.find((p) => (p.slug || p.id) === slug)
      : slug && projects.find((p) => p.page === slug);
    if (image) {
      if (!project || projectCover(project) !== image) return error(404, lang);
      const [header, encoded] = project.image.split(',');
      return { status: 200, imageType: header.slice(5, -7), body: Buffer.from(encoded, 'base64') };
    }
    if (standalone) {
      if (!project) return error(404, lang);
      const body = articleBody({ ...project, lang });
      return resultFor(projectPage(html, data, project, lang, origin, body), data, view);
    }
  }
  const article =
    section === 'blog' &&
    slug &&
    data?.posts?.find(
      (p) =>
        p.lang === lang && !p.draft && (standalone ? !p.page && p.slug === slug : p.page === slug),
    );
  if (standalone) {
    if (data === undefined) return error(503, lang);
    if (!view || !article) return error(404, lang);
    return resultFor(articlePage(html, data, article, origin, articleBody(article)), data, view);
  }
  const listingData =
    seed && (!section || section === 'experience')
      ? { ...view, lang, jobs: seed.jobs, posts: data?.posts }
      : data;
  if (!view)
    return {
      status: 200,
      body:
        seed && (!section || section === 'experience')
          ? indexPage(html, listingData, lang, section, origin)
          : html,
    };
  html = staticHead(html, path, data);
  if (view.jobs || section === 'portfolio') {
    if (!section) html = renderFields(html, view);
    const item =
      article || (slug && section === 'portfolio' && view.projects.find((p) => p.page === slug));
    if (item) html = renderFields(html, view, { ...item, lang });
  }
  if (!section || (['blog', 'portfolio', 'experience'].includes(section) && !slug))
    html = indexPage(html, listingData, lang, section, origin);
  return resultFor(html, data, view);
}
