import { staticHead } from './public-head.mjs';
import { createHash } from 'node:crypto';
import {
  faceLabel,
  faceMarkup,
  homeProjects,
  introPosition,
  pageSlug,
  projectLink,
  nameSuffix,
  modeCSS,
} from './native.js';
import { articlePage, experiencePage, projectPage, projectCover } from './article-page.js';
import { articleBody } from './article-body.js';
import { detailRelationships, indexPage, sitemap, renderLabels } from './search-index.js';
import { languages, ensureJobAddresses, normalizeAppearance } from '../designer/state.js';
import { defaultTreeAdapter as tree, parse, serialize, parseFragment } from 'parse5';

const escapeText = (text) =>
  String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// Only generated paths are looked up. No request path is used as a file name.
export function routeFor(path) {
  if (path === '/sitemap.xml') return { template: path, xml: true };
  const image = path.match(/\/(cover\.(?:jpg|png|webp))$/)?.[1];
  if (image) path = path.slice(0, -image.length);
  const found = path.match(
    /^\/([a-z]{2}(?:-[A-Z]{2})?)\/(?:(blog|portfolio|experience|pages)\/(?:((?:posts|projects)\/)?([a-z0-9-]{1,90})\/)?)?$/,
  );
  if (!found) return;
  const [, lang, section = '', posts, slug] = found;
  if (
    !Object.hasOwn(languages, lang) ||
    (slug && !slugPattern.test(slug)) ||
    (section === 'pages' && (!slug || slug.length > 80)) ||
    (posts === 'posts/' && section !== 'blog') ||
    (posts === 'projects/' && section !== 'portfolio') ||
    (image && (!slug || section !== 'portfolio')) ||
    (section === 'experience' && slug?.length > 80)
  )
    return;
  if (section === 'pages')
    return { lang, section, slug, standalone: true, template: '/' + lang + '/blog/' };
  return {
    lang,
    section,
    slug,
    image,
    standalone: !!posts || (section === 'experience' && !!slug),
    template: posts || (section === 'experience' && slug) ? '/' + lang + '/' + section + '/' : path,
  };
}

const attr = (node, key) => node.attrs?.find((a) => a.name === key)?.value;
const hasClass = (node, name) => attr(node, 'class')?.split(/\s+/).includes(name);
const child = (node, name) => node?.childNodes.find((n) => hasClass(n, name));
function set(node, name, value = '') {
  if (node && attr(node, name) === undefined) node.attrs.push({ name, value });
}
function move(parent, node) {
  if (node.parentNode) tree.detachNode(node);
  tree.appendChild(parent, node);
}
function introLayout(hero, view) {
  const inner = child(hero, 'hero-inner');
  const copy = child(inner, 'hero-copy');
  if (!copy || !view.introBlocks) return;
  const blocks = {
    role: child(copy, 'eyebrow'),
    name: copy.childNodes.find((n) => attr(n, 'id') === 'name'),
    bio: child(copy, 'intro'),
    actions: child(copy, 'actions'),
    location: child(copy, 'location'),
    feature: child(inner, 'hero-project'),
  };
  for (const block of view.introBlocks) {
    if (!block.id.startsWith('note-')) continue;
    const node = parseFragment('<p class="intro-text" dir="auto"></p>').childNodes[0];
    tree.insertText(node, block.text || '');
    blocks[block.id] = node;
  }
  const custom = view.name.trim() !== 'Profolio Kit' || !!view.email;
  const visible = (id) => !view.sections?.some((s) => s.id === id && s.hidden);
  const items = view.introBlocks.map((item) => ({
    ...item,
    text: item.text?.trim(),
    hidden:
      !blocks[item.id] ||
      (item.hidden ?? (item.id === 'location' && custom && !item.text?.trim())) ||
      (item.id === 'feature' &&
        (!visible('portfolio') ||
          view.hero === 'text' ||
          (!view.image && !homeProjects(view.projects).length))),
  }));
  const position = introPosition(items);
  if (position) set(inner, 'data-feature-position', position);
  if (items.every((item) => item.hidden)) set(hero, 'hidden');
  if (items.some((item) => item.id === 'name' && item.hidden))
    hero.attrs = hero.attrs.filter((a) => a.name !== 'aria-labelledby');
  if (position === 'only') set(copy, 'hidden');
  if (position === 'start') move(inner, copy);
  for (const { id, hidden, text } of items) {
    const node = blocks[id];
    if (!node) continue;
    set(node, 'data-intro-block', id);
    if (hidden) set(node, 'hidden');
    if (id === 'location' && text) {
      const spans = node.childNodes.filter((n) => n.tagName === 'span');
      const label = spans[0] || node;
      label.childNodes = label.childNodes.filter((n) => n.tagName === 'svg');
      set(label, 'dir', 'auto');
      tree.insertText(label, text);
      for (const span of spans.slice(1)) set(span, 'hidden');
    }
    if (id === 'actions' && text) {
      let link = child(node, 'primary');
      if (custom && link) {
        const destination =
          view.email && visible('contact')
            ? 'contact'
            : visible('portfolio') && view.projects.length
              ? 'portfolio'
              : '';
        set(link, 'hidden');
        if (destination) {
          link = parseFragment('<a class="button primary" data-profile-action></a>').childNodes[0];
          set(link, 'href', '#' + destination);
          tree.insertBefore(node, link, node.childNodes[0]);
        }
      }
      if (link) {
        const arrow = link.childNodes.find((n) => n.tagName === 'span');
        link.childNodes = [];
        tree.insertText(link, text + (arrow ? ' ' : ''));
        if (arrow) tree.appendChild(link, arrow);
      }
    }
    if (id !== 'feature' || position === 'inline') move(copy, node);
  }
}

// Arrange the actual HTML before client scripts run. Only plain text is
// inserted into the fixed markup for custom sections.
function homeLayout(main, view) {
  const hero = child(main, 'hero');
  if (!hero) return;
  set(hero, 'id', 'intro');
  introLayout(hero, view);
  const audio = child(main, 'sample-demo');
  if (view.webAudio?.hidden) set(audio, 'hidden');
  if (!view.sections) return;
  const sections = view.sections.some((s) => s.id === 'intro')
    ? view.sections
    : [{ id: 'intro' }, ...view.sections];
  const after = sections.some((s) => s.id === 'demo') ? null : view.webAudio?.after || 'portfolio';
  for (const { id, hidden, title, body, content } of sections) {
    if (content && !hidden) {
      if (id === 'demo' && audio) tree.detachNode(audio);
      const section = parseFragment('<section class="section wrap studio-component"></section>')
        .childNodes[0];
      set(section, 'id', id);
      for (const [tag, value] of [
        ['h2', content.title],
        ['p', content.description],
      ]) {
        if (!value) continue;
        const node = parseFragment('<' + tag + ' dir="auto"></' + tag + '>').childNodes[0];
        tree.insertText(node, value);
        tree.appendChild(section, node);
      }
      const bodyNode = parseFragment('<div class="prose component-body"></div>').childNodes[0];
      for (const part of [
        ...parseFragment(articleBody({ ...content, lang: view.lang })).childNodes,
      ])
        move(bodyNode, part);
      tree.appendChild(section, bodyNode);
      move(main, section);
      continue;
    }
    let node = id === 'demo' ? audio : main.childNodes.find((n) => attr(n, 'id') === id);
    if (id.startsWith('text-')) {
      if (hidden) continue;
      node = parseFragment(
        '<section class="section studio-text-section"><div class="wrap"><h2 dir="auto"></h2><p dir="auto"></p></div></section>',
      ).childNodes[0];
      set(node, 'id', id);
      set(node, 'aria-labelledby', id + '-title');
      const [heading, paragraph] = node.childNodes[0].childNodes;
      set(heading, 'id', id + '-title');
      tree.insertText(heading, title);
      tree.insertText(paragraph, body);
    }
    if (!node) continue;
    if (hidden) set(node, 'hidden');
    if (title && !id.startsWith('text-')) {
      const findHeading = (parent) =>
        parent.tagName === 'h2' ? parent : parent.childNodes?.map(findHeading).find(Boolean);
      const h = findHeading(node);
      if (h) {
        h.childNodes = h.childNodes.filter((n) => n.tagName === 'svg');
        tree.insertText(h, title);
      }
    }
    move(main, node);
    if (audio && (id === after || (id === 'intro' && after === 'home'))) move(main, audio);
  }
}

function renderFields(html, view, item) {
  const doc = parse(html);
  const put = (node, value) => {
    node.childNodes = [{ nodeName: '#text', value, parentNode: node }];
  };
  let main;
  function visit(node) {
    if (node.tagName === 'main') main = node;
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
        const suffix = nameSuffix(view);
        if (cursor && suffix) {
          cursor.attrs = [{ name: 'style', value: 'color:var(--accent)' }];
          put(cursor, suffix);
          node.childNodes.push(cursor);
        }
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
  if (main && !item) homeLayout(main, view);
  return serialize(doc);
}

// Reuse the public locale so the browser does not make another Blob request
// or hydrate against a different release. Large galleries load separately.
function resultFor(html, data, view, selectedPage) {
  const { translations, posts, portrait, ...profile } = view;
  const current = {
    ...profile,
    posts: (data.posts || []).filter(
      (post) =>
        post.lang === view.lang && !post.draft && (!post.standalone || post === selectedPage),
    ),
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
  if (!html && section === 'pages') {
    for (const alternative of ['portfolio', 'experience']) {
      html = await template('/' + lang + '/' + alternative + '/');
      if (html) break;
    }
  }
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
  // Resolve the theme before the inline boot script, including on detail pages.
  const appearance = view?.appearance ?? data?.appearance;
  if (!image && appearance) {
    const theme = normalizeAppearance(appearance);
    const css = modeCSS(theme.dark, 'dark') + modeCSS(theme.light, 'light');
    html = html
      .replace(/<html\b[^>]*>/i, (tag) =>
        tag
          .replace(/ data-theme="(?:dark|light)"/, '')
          .replace('<html', '<html data-styled="" data-theme="' + theme.initial + '"'),
      )
      .replace(
        /<meta name="theme-color" content="[^"]*">/,
        '<meta name="theme-color" content="' + theme[theme.initial].bg + '">',
      )
      .replace('</head>', () => '<style id="portfolio-appearance">' + css + '</style></head>');
  }
  if (
    !image &&
    data?.favicon &&
    /^data:image\/(?:png|webp|jpeg);base64,[a-zA-Z0-9+/]+=*$/.test(data.favicon)
  )
    html = html
      .replace(/<link rel="(?:icon|apple-touch-icon)"[^>]*>/gi, '')
      .replace('</head>', () => '<link rel="icon" href="' + data.favicon + '"></head>');
  if (slug && !image && view?.uiText) {
    const doc = parse(html);
    renderLabels(doc, view.uiText);
    html = serialize(doc);
  }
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
    html = detailRelationships(html, seed || view, job, lang, true);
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
      html = projectPage(html, data, project, lang, origin, body);
      return resultFor(detailRelationships(html, view, project, lang), data, view);
    }
  }
  const article =
    (section === 'blog' || section === 'pages') &&
    slug &&
    data?.posts?.find(
      (p) =>
        p.lang === lang &&
        !p.draft &&
        !!p.standalone === (section === 'pages') &&
        (standalone ? !p.page && p.slug === slug : p.page === slug),
    );
  if (standalone) {
    if (data === undefined) return error(503, lang);
    if (!view || !article) return error(404, lang);
    return resultFor(
      articlePage(html, data, article, origin, articleBody(article)),
      data,
      view,
      article,
    );
  }
  const listingData =
    seed && (!section || section === 'experience')
      ? { ...view, lang, jobs: seed.jobs, posts: data?.posts }
      : data;
  if (!section && data?.portrait) {
    const doc = parse(html);
    const has = (node, cls) =>
      node.attrs?.some((a) => a.name === 'class' && a.value.split(' ').includes(cls));
    function visit(node) {
      if (has(node, 'biography')) {
        const old = node.childNodes.find((c) => has(c, 'dev-photo'));
        const original = old?.childNodes
          .find((c) => c.tagName === 'img')
          ?.attrs.find((a) => a.name === 'src')?.value;
        if (old) tree.detachNode(old);
        if (!view?.sections?.some((s) => s.id === 'about' && s.hidden)) {
          const name = view?.name || data.name;
          const markup = faceMarkup(data.portrait, name, original, faceLabel(lang, name));
          const fragment = parseFragment(markup);
          node.childNodes.unshift(...fragment.childNodes);
          for (const child of fragment.childNodes) child.parentNode = node;
        }
        return;
      }
      for (const child of node.childNodes || []) visit(child);
    }
    visit(doc);
    html = serialize(doc);
  }
  if (!view)
    return {
      status: 200,
      body:
        seed && (!section || section === 'experience')
          ? indexPage(html, listingData, lang, section, origin)
          : html,
    };
  html = staticHead(html, path, data);
  if (view.jobs || section === 'portfolio' || (!section && (view.sections || view.introBlocks))) {
    if (!section) html = renderFields(html, view);
    const item =
      article || (slug && section === 'portfolio' && view.projects.find((p) => p.page === slug));
    if (item) html = renderFields(html, view, { ...item, lang });
    if (item && section === 'portfolio') html = detailRelationships(html, view, item, lang);
  }
  if (!section || (['blog', 'portfolio', 'experience'].includes(section) && !slug))
    html = indexPage(html, listingData, lang, section, origin);
  return resultFor(html, data, view);
}
