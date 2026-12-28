// Both the static head and the live reader derive metadata from this public edition only.
const joined = (...values) =>
  values
    .map((v) => v?.trim())
    .filter(Boolean)
    .join(' — ');
const summary = (value) => Array.from(value.replace(/\s+/gu, ' ').trim()).slice(0, 320).join('');

export function sourceProjectRoutes(data, slug) {
  const routes = new Map();
  for (const page of [data, ...Object.values(data.translations || {})]) {
    if (
      page.projects.some(
        (p) =>
          p.page === slug &&
          p.title.trim() &&
          (p.body?.trim() || p.seo?.title?.trim() || p.seo?.description?.trim()),
      )
    )
      routes.set(page.lang, '/' + page.lang + '/portfolio/' + slug + '/');
  }
  const fallback = routes.get('en') || routes.get('pt-BR') || routes.values().next().value;
  if (fallback) routes.set('x-default', fallback);
  return routes;
}
export function editionMetadata(data, path, canonical, label, search = '') {
  const [, lang, section, slug] = path.split('/');
  const page =
    lang === data.lang
      ? data
      : Object.hasOwn(data.translations ?? {}, lang)
        ? data.translations[lang]
        : null;
  if (
    !page ||
    (!page.jobs && section !== 'portfolio' && !page.listings?.[section]) ||
    !canonical ||
    !path.endsWith('/')
  )
    return;
  const url = new URL(canonical);
  // Cross-language fallback articles retain the metadata of their canonical source.
  if (url.pathname !== path) return;
  const posts = (data.posts || [])
    .filter((item) => item.lang === lang && !item.standalone && !item.draft)
    .sort((a, b) => b.date.localeCompare(a.date));
  const query = new URLSearchParams(search);
  let name, description, title, kind, entry;
  if (!section) {
    title = page.seo?.title?.trim() || joined(page.name, page.role);
    description = page.seo?.description?.trim() || page.bio;
    name = title;
    kind = 'WebPage';
  } else {
    const blog = section === 'blog';
    if (!blog && section !== 'portfolio' && section !== 'experience') return;
    const items = blog ? posts : section === 'portfolio' ? page.projects : page.jobs;
    const key = blog ? 'post' : 'project';
    const id = query.get(key);
    if (section !== 'experience' && (slug || id)) {
      entry = items.find((item) =>
        slug ? item.page === slug : !item.page && (blog ? item.slug : item.id) === id,
      );
      if (!entry) return;
      if (!slug) url.searchParams.set(key, id);
      kind = blog ? 'BlogPosting' : 'CreativeWork';
      name = entry.title;
      title = entry.seo?.title?.trim() || joined(name, page.name);
      description = entry.seo?.description?.trim() || entry.description?.trim() || name;
    } else {
      if (slug || !label) return;
      kind = 'CollectionPage';
      const listing = page.listings?.[section];
      name = listing?.title?.trim() || label;
      title = joined(name, page.name);
      description =
        listing?.description?.trim() ||
        [name, ...(items || []).slice(0, 3).map((item) => item.title)].filter(Boolean).join(' · ');
    }
  }
  if (!title || !description) return;
  description = summary(description);
  const meta = {
    description,
    'og:title': title,
    'twitter:title': title,
    'og:description': description,
    'twitter:description': description,
    'og:url': url.href,
    'og:site_name': page.name,
    'og:type': entry ? 'article' : 'website',
  };
  if (entry?.image && section === 'portfolio' && slug) {
    const ext = entry.image.startsWith('data:image/png;')
      ? 'png'
      : entry.image.startsWith('data:image/jpeg;')
        ? 'jpg'
        : 'webp';
    meta['og:image'] = meta['twitter:image'] = url.href + 'cover.' + ext;
    meta['og:image:alt'] = meta['twitter:image:alt'] = entry.title;
  }
  const structured = {
    '@context': 'https://schema.org',
    '@type': kind,
    name,
    description,
    url: url.href,
    inLanguage: lang,
  };
  if (entry?.date) meta['article:published_time'] = entry.date;
  if (entry) {
    if (meta['og:image']) structured.image = meta['og:image'];
    structured.headline = name;
    if (entry.date) structured.datePublished = entry.date;
  }
  if (!section && page.name && page.name !== 'Profolio Kit') {
    structured['@type'] = 'ProfilePage';
    structured.mainEntity = {
      '@type': 'Person',
      '@id': url.origin + '/#person',
      name: page.name,
      jobTitle: page.role,
    };
    meta['og:type'] = 'profile';
  }
  return { title, meta, structured, canonical: url.href, query: !!url.search };
}
export function structuredText(info, existing) {
  const schema = { ...info.structured };
  if (existing && !info.query) {
    const prev = JSON.parse(existing);
    if (prev.url === schema.url && prev.inLanguage === schema.inLanguage) {
      if (prev.image && !schema.image) schema.image = prev.image;
      if (prev['@id']) schema['@id'] = prev['@id'];
      if (prev.breadcrumb) schema.breadcrumb = prev.breadcrumb;
      if (prev.mainEntityOfPage?.breadcrumb) {
        const page = prev.mainEntityOfPage;
        page.name = info.title;
        const last = page.breadcrumb.itemListElement.at(-1);
        if (last?.item === schema.url) last.name = schema.name;
        schema.mainEntityOfPage = page;
      }
      if (!schema.datePublished && prev.datePublished) schema.datePublished = prev.datePublished;
    }
  }
  return JSON.stringify(schema).replaceAll('<', '\\u003c');
}
export function updateMetadata(doc, data, location) {
  const canonical = doc.querySelector('link[rel="canonical"]');
  const info = editionMetadata(
    data,
    location.pathname,
    canonical?.href,
    doc.querySelector('#list-title')?.textContent,
    location.search,
  );
  if (!info) return;
  doc.title = info.title;
  canonical.href = info.canonical;
  for (const node of doc.head.querySelectorAll('meta[name],meta[property]')) {
    const key = node.getAttribute('property') || node.name;
    if (Object.hasOwn(info.meta, key)) node.content = info.meta[key];
  }
  if (info.query) {
    for (const link of doc.head.querySelectorAll(
      'link[hreflang],meta[property="og:locale:alternate"]',
    ))
      link.remove();
  }
  let existing;
  for (const node of doc.head.querySelectorAll('script[type="application/ld+json"]')) {
    if (!info.query && JSON.parse(node.textContent)['@type'] === 'BreadcrumbList') continue;
    existing = node.textContent;
    node.remove();
  }
  const schema = doc.createElement('script');
  schema.type = 'application/ld+json';
  schema.textContent = structuredText(info, existing);
  doc.head.append(schema);
}
