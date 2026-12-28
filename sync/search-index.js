import { articleBody } from './article-body.js';
import {
  defaultTreeAdapter as tree,
  parse,
  parseFragment,
  serialize,
  serializeOuter,
} from 'parse5';
import { articleRoutes, experienceRoutes, projectCover, projectRoutes } from './article-page.js';
import { sourceProjectRoutes } from './metadata.js';
import {
  homeProjects,
  stackTags,
  relatedProjects,
  projectMeta,
  projectLink,
  experienceLinkLabel,
  orderBlogCards,
  uiLabelKey,
} from './native.js';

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
  const projects = listing
    ? view.projects.filter((p) => p.title?.trim())
    : homeProjects(view.projects);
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
    paint(art, project, cover && (project.page || project.id) ? link + cover : project.cover);
    if (project.stack !== undefined) {
      const previous = find(card, (n) => hasClass(n, 'story-tags'));
      if (previous) tree.detachNode(previous);
      const tags = stackTags(project);
      setAttr(card, 'data-tags', JSON.stringify(tags));
      if (tags.length)
        tree.appendChild(
          card,
          element(
            'span',
            { class: 'story-tags' },
            tags.map((tag) => element('bdi', {}, [tag])),
          ),
        );
    }
    return card;
  });
  if (!listing) {
    const hero = find(doc, (n) => hasClass(n, 'hero-project'));
    if (hero) {
      const first = projects[0];
      const href = attr(ordered[0], 'href');
      setAttr(hero, 'href', href);
      const hidden =
        view.introBlocks?.some((block) => block.id === 'feature' && block.hidden) ||
        view.hero === 'text';
      setAttr(hero, 'hidden', !hidden && (first || view.image) ? undefined : '');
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

// Record the ordinary card links in CollectionPage before moving them into
// headings. This keeps interactive block controls outside all other links.
function projectVisuals(doc, ordered, view, listing) {
  const projects = listing
    ? view.projects.filter((p) => p.title?.trim())
    : homeProjects(view.projects);
  let remaining = 300000;
  function paint(card, project, index) {
    if (!card) return;
    setAttr(
      card,
      'data-card-motion',
      view.motion === false ? 'none' : project?.cardMotion || 'auto',
    );
    const block = project?.cardBlock;
    const art = card.childNodes.find((node) => hasClass(node, 'art'));
    if (
      !art ||
      !block?.mdx ||
      ![block.title, block.description, block.body].some((value) => value?.trim())
    )
      return;
    // Attachments are hydrated from the published snapshot. Avoid multiplying
    // data URLs across the hero and potentially dozens of cards.
    let html = '';
    if (block.body?.trim() && block.body.length <= remaining) {
      try {
        const rendered = articleBody({ body: block.body, mdx: true, lang: view.lang });
        if (rendered.length <= remaining) {
          remaining -= rendered.length;
          html = rendered.replace(
            /( (?:id="|href="#))story-heading-/g,
            '$1card-' + index + '-story-heading-',
          );
        }
      } catch {
        // A malformed block must not break navigation to the project.
      }
    }
    const panel = parseFragment('<div class="card-block prose" dir="auto">' + html + '</div>')
      .childNodes[0];
    if (!html && block.body?.trim()) setText(panel, project.title);
    for (const [tag, text] of [
      ['p', block.description],
      ['h3', block.title],
    ]) {
      if (!text?.trim()) continue;
      const label = parseFragment('<' + tag + '></' + tag + '>').childNodes[0];
      setText(label, text);
      if (panel.childNodes.length) tree.insertBefore(panel, label, panel.childNodes[0]);
      else tree.appendChild(panel, label);
    }
    tree.insertBefore(card, panel, art);
    tree.detachNode(art);
    const href = attr(card, 'href');
    card.nodeName = card.tagName = 'article';
    setAttr(card, 'href', undefined);
    if (!href) return;
    const caption = card.childNodes.find((node) => node.tagName === 'div' && node !== panel);
    const action =
      index === 'hero' && caption?.childNodes.filter((node) => node.tagName === 'span').at(-1);
    if (action) {
      action.tagName = action.nodeName = 'a';
      setAttr(action, 'class', 'card-link');
      setAttr(action, 'href', href);
      return;
    }
    const heading = card.childNodes.find((node) => ['h2', 'h3'].includes(node.tagName));
    const link = parseFragment('<a class="card-link"></a>').childNodes[0];
    setAttr(link, 'href', href);
    setText(link, project.title);
    if (heading) heading.childNodes = [];
    tree.appendChild(heading || card, link);
  }
  if (!listing)
    paint(
      find(doc, (node) => hasClass(node, 'hero-project')),
      projects[0],
      'hero',
    );
  (listing ? ordered : ordered.slice(0, 3)).forEach((card, i) => paint(card, projects[i], i));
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

const cardLabels = {
  ar: ['عرض المشروع', 'قراءة المقال'],
  bn: ['প্রকল্প দেখুন', 'নিবন্ধ পড়ুন'],
  cs: ['Zobrazit projekt', 'Přečíst článek'],
  da: ['Se projekt', 'Læs artikel'],
  de: ['Projekt ansehen', 'Artikel lesen'],
  en: ['View project', 'Read article'],
  es: ['Ver proyecto', 'Leer artículo'],
  fa: ['مشاهده پروژه', 'خواندن مقاله'],
  fi: ['Katso projekti', 'Lue artikkeli'],
  fr: ['Voir le projet', 'Lire l’article'],
  he: ['צפייה בפרויקט', 'קריאת המאמר'],
  hi: ['प्रोजेक्ट देखें', 'लेख पढ़ें'],
  id: ['Lihat proyek', 'Baca artikel'],
  it: ['Vedi progetto', 'Leggi articolo'],
  ja: ['プロジェクトを見る', '記事を読む'],
  ko: ['프로젝트 보기', '글 읽기'],
  ms: ['Lihat projek', 'Baca artikel'],
  nb: ['Se prosjekt', 'Les artikkel'],
  nl: ['Bekijk project', 'Lees artikel'],
  pl: ['Zobacz projekt', 'Przeczytaj artykuł'],
  'pt-BR': ['Ver projeto', 'Ler artigo'],
  ro: ['Vezi proiectul', 'Citește articolul'],
  ru: ['Посмотреть проект', 'Читать статью'],
  sv: ['Visa projekt', 'Läs artikel'],
  th: ['ดูโปรเจกต์', 'อ่านบทความ'],
  tr: ['Projeyi görüntüle', 'Makaleyi oku'],
  uk: ['Переглянути проєкт', 'Читати статтю'],
  vi: ['Xem dự án', 'Đọc bài viết'],
  'zh-CN': ['查看项目', '阅读文章'],
  'zh-TW': ['查看專案', '閱讀文章'],
};

function actionText(node, label, lang) {
  setText(node, label + ' ');
  const arrow = parseFragment('<span aria-hidden="true"></span>').childNodes[0];
  setText(arrow, ['ar', 'fa', 'he'].includes(lang) ? '←' : '→');
  tree.appendChild(node, arrow);
}

function labelCards(cards, projects, lang) {
  const label = (cardLabels[lang] ?? cardLabels.en)[projects ? 0 : 1];
  for (const card of cards) {
    const previous = find(card, (n) => hasClass(n, 'card-action'));
    if (previous) tree.detachNode(previous);
    if (!attr(card, 'href')) continue;
    const action = parseFragment('<span class="card-action"></span>').childNodes[0];
    actionText(action, label, lang);
    tree.appendChild(card, action);
  }
}

function textOf(node) {
  return node?.value ?? node?.childNodes?.map(textOf).join('') ?? '';
}

function workHistory(view) {
  if (view?.sections?.some((s) => s.id === 'experience' && s.hidden)) return [];
  return (view?.jobs ?? []).flatMap((job, index) =>
    job.id && !job.draft && job.slug && (job.company?.trim() || job.title?.trim())
      ? [{ job, index }]
      : [],
  );
}

function element(tag, attributes, children) {
  const node = tree.createElement(
    tag,
    'http://www.w3.org/1999/xhtml',
    Object.entries(attributes).map(([name, value]) => ({ name, value })),
  );
  for (const child of children) {
    if (typeof child === 'string') tree.insertText(node, child);
    else tree.appendChild(node, child);
  }
  return node;
}

export function detailRelationships(html, view, item, lang, experience = false) {
  const doc = parse(html);
  const article = find(doc, (n) => hasClass(n, 'reading'));
  if (!article) return html;
  const previous = find(
    article,
    (n) => attr(n, experience ? 'data-case-links' : 'data-project-meta') !== undefined,
  );
  if (previous) tree.detachNode(previous);
  const node = experience
    ? relatedProjects(element, view.projects, item, lang)
    : projectMeta(element, view.jobs, item, lang);
  if (node) {
    const area = experience
      ? article
      : find(article, (n) => attr(n, 'id') === 'entry-title')?.parentNode;
    tree.appendChild(area || article, node);
  }
  return serialize(doc);
}

function experienceRows(list, history, lang, listing, projects) {
  const originals = list.childNodes.filter((n) => hasClass(n, 'position'));
  const skeleton = listing
    ? '<h2><bdi></bdi></h2></div><div class="description"><h3 dir="auto"></h3>'
    : '<h3><bdi></bdi></h3></div><div class="description"><h4 dir="auto"></h4>';
  setAttr(list, 'data-experience-list', '');
  return history.map(({ job, index }, position) => {
    const source = job.source === undefined ? index : job.source;
    const original = source === null ? null : originals[source];
    const row = parseFragment(
      original
        ? serializeOuter(original)
        : '<article class="position" data-tags="[]"><div class="company">' +
            skeleton +
            '<p dir="auto"></p></div></article>',
    ).childNodes[0];
    const company = find(row, (n) => n.tagName === 'bdi');
    const description = find(row, (n) => hasClass(n, 'description'));
    const title = find(description, (n) => n.tagName === (listing ? 'h3' : 'h4'));
    const summary = find(description, (n) => n.tagName === 'p');
    const dates = find(row, (n) => hasClass(n, 'dates'));
    const details = find(description, (n) => n.tagName === 'details');
    const fields = [
      [company, job.company],
      [title, job.title],
      [summary, job.description],
    ];
    if (
      dates &&
      !find(dates, (n) => n.tagName === 'time') &&
      fields.some(([node, value]) => textOf(node) !== (value ?? ''))
    ) {
      tree.detachNode(dates);
      if (details) tree.detachNode(details);
      setAttr(row, 'data-tags', '[]');
    }
    for (const [node, value] of fields) setText(node, value || '');
    setText(
      find(description, (n) => hasClass(n, 'sr-only')),
      ' · ' + (job.company || ''),
    );
    setAttr(row, 'data-job-index', String(index));
    setAttr(row, 'data-print-only', !listing && position >= 3 ? '' : undefined);
    const old = find(description, (n) => hasClass(n, 'experience-link'));
    if (old) tree.detachNode(old);
    const link = parseFragment('<a class="experience-link"></a>').childNodes[0];
    setAttr(link, 'href', '/' + lang + '/experience/' + job.slug + '/');
    const label = experienceLinkLabel(lang);
    setAttr(
      link,
      'aria-label',
      label + ' · ' + [job.title, job.company].filter(Boolean).join(' — ').replace(/[<>]/g, ''),
    );
    actionText(link, label, lang);
    if (details?.parentNode === description) tree.insertBefore(description, link, details);
    else tree.appendChild(description, link);
    if (projects) {
      const oldProjects = find(row, (n) => attr(n, 'data-case-links') !== undefined);
      if (oldProjects) tree.detachNode(oldProjects);
      const links = relatedProjects(element, projects, job, lang);
      if (links) tree.appendChild(description, links);
    }
    return row;
  });
}

function renderList(doc, area, list, ordered, listing, realContent, lang, origin) {
  list.childNodes = [];
  for (const card of listing || hasClass(list, 'timeline') ? ordered : ordered.slice(0, 3))
    tree.appendChild(list, card);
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
          url: attr(node, 'href')
            ? new URL(attr(node, 'href'), origin).href
            : hasClass(node, 'position')
              ? new URL(
                  attr(
                    find(node, (n) => hasClass(n, 'experience-link')),
                    'href',
                  ),
                  origin,
                ).href
              : undefined,
          name: hasClass(node, 'position')
            ? [
                textOf(find(node, (n) => n.tagName === 'h3')),
                textOf(find(node, (n) => n.tagName === 'bdi')),
              ]
                .filter(Boolean)
                .join(' — ')
            : find(node, (child) => child.tagName === 'h2')?.childNodes[0]?.value || '',
        })),
      };
      setText(schema, JSON.stringify(value).replaceAll('<', '\\u003c'));
    }
  }
}

// Update only direct text nodes. Nested SVG, accessible suffixes, and
// language-specific arrow glyphs stay in the generated markup.
export function renderLabels(doc, labels) {
  function visit(node) {
    const key = uiLabelKey(node);
    const value = key && labels[key]?.trim();
    if (value) {
      const target = node.childNodes.find((n) => n.nodeName === '#text' && n.value.trim());
      if (target) target.value = value;
      if (key === 'print') setAttr(node, 'aria-label', value);
    }
    for (const child of node.childNodes || []) visit(child);
  }
  visit(doc);
}
function listingHeader(doc, settings) {
  const heading = find(doc, (node) => attr(node, 'id') === 'list-title');
  if (!heading) return;
  if (settings.title?.trim()) setText(heading, settings.title.trim());
  const existing = find(doc, (node) => hasClass(node, 'listing-intro'));
  if (existing) tree.detachNode(existing);
  if (!settings.description?.trim()) return;
  const target = hasClass(heading.parentNode, 'list-heading') ? heading.parentNode : heading;
  const intro = parseFragment('<p class="listing-intro" dir="auto"></p>').childNodes[0];
  setText(intro, settings.description);
  const parent = target.parentNode;
  const next = parent.childNodes[parent.childNodes.indexOf(target) + 1];
  if (next) tree.insertBefore(parent, intro, next);
  else tree.appendChild(parent, intro);
}

// Studio projects replace the source collection. Blog posts augment it.
export function indexPage(html, data, lang, section, origin) {
  if (!['', 'blog', 'portfolio', 'experience'].includes(section)) return html;
  const view = data.lang === lang ? data : data.translations?.[lang];
  const entries = published(data)
    .filter((post) => !post.standalone && post.lang === lang)
    .sort((a, b) => b.date.localeCompare(a.date));
  const listing = !!section;
  let doc;
  let changed = false;
  const order = view?.listings?.blog?.order;
  if (listing && view?.listings?.[section]) {
    doc = parse(html);
    listingHeader(doc, view.listings[section]);
    changed = true;
  }
  for (const kind of listing ? [section] : ['experience', 'portfolio', 'blog']) {
    const projects = kind === 'portfolio';
    if (kind === 'experience' && !Array.isArray(view?.jobs)) continue;
    doc ??= parse(html);
    const area = find(doc, (node) => attr(node, 'id') === (listing ? 'results' : kind));
    if (kind === 'experience') {
      const list = listing ? area : find(area, (n) => hasClass(n, 'timeline'));
      if (!hasClass(list, 'timeline')) continue;
      changed = true;
      const history = workHistory(view);
      const rows = experienceRows(list, history, lang, listing, view.projects);
      renderList(
        doc,
        area,
        list,
        rows,
        listing,
        history.some(({ job }) => !job.example),
        lang,
        origin,
      );
      if (!listing && !rows.length) setAttr(area, 'hidden', '');
      continue;
    }
    const list = listing ? area : find(area, (node) => hasClass(node, 'story-list'));
    if (!list) continue;
    const cards = list.childNodes.filter((node) => hasClass(node, 'story'));
    if (projects ? !Array.isArray(view?.projects) : !entries.length && !order?.length) {
      const local = cards.filter((card) => attr(card, 'href')?.startsWith('/' + lang + '/'));
      if (local.length) changed = true;
      labelCards(local, projects, lang);
      continue;
    }
    changed = true;
    const ordered = projects
      ? projectCards(doc, cards, view, listing, origin)
      : orderBlogCards(blogCards(cards, entries, lang, listing), order, (card) =>
          attr(card, 'href'),
        );
    labelCards(ordered, projects, lang);
    const realContent = projects
      ? view.projects.some(indexable)
      : entries.some((post) => !post.page);
    renderList(doc, area, list, ordered, listing, realContent, lang, origin);
    if (projects) projectVisuals(doc, ordered, view, listing);
    if (projects && !listing && !view.projects.some((p) => p.title?.trim()))
      setAttr(area, 'hidden', '');
  }
  if (view?.uiText) {
    doc ??= parse(html);
    renderLabels(doc, view.uiText);
    changed = true;
  }
  return changed ? serialize(doc) : html;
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
  const jobs = [data, ...Object.values(data?.translations || {})].flatMap((view) =>
    workHistory(view)
      .filter(({ job }) => !job.example)
      .map(({ job }) => ({ lang: view.lang, job })),
  );
  if (!posts.length && !editions.length && !jobs.length) return xml;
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
    posts.filter((post) => !post.standalone).map((post) => post.lang),
    'blog',
  );
  addListing(
    editions.map((view) => view.lang),
    'portfolio',
  );
  addListing(
    jobs.map(({ lang }) => lang),
    'experience',
  );
  for (const { job, lang } of jobs) {
    if (!existing.has(xmlText(origin + '/' + lang + '/experience/' + job.slug + '/')))
      cluster(experienceRoutes(data, job, lang));
  }
  for (const view of editions)
    for (const project of view.projects.filter(indexable)) {
      if (existing.has(xmlText(origin + projectLink(project, view.lang)))) continue;
      cluster(
        project.page
          ? sourceProjectRoutes(data, project.page)
          : projectRoutes(data, project, view.lang),
      );
    }
  for (const post of new Map(
    posts.map((post) => [(post.standalone ? 'pages/' : 'posts/') + post.slug, post]),
  ).values()) {
    cluster(articleRoutes(data, post));
  }
  if (!additions.length) return xml;
  return xml.replace('</urlset>', () => additions.join('\n') + '\n</urlset>');
}
