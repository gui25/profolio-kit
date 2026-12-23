import { skillIcon } from './skills.js';
export { skillIcon, symbolFor, symbols } from './skills.js';
// Shared DOM bindings for the generated portfolio and its sandboxed editor preview.
const all = (d, s) => Array.from(d.querySelectorAll(s));
function write(el, value) {
  if (el && value !== undefined && value !== null) el.textContent = value;
}
export function fromExample(doc, page) {
  const get = (s) => doc.querySelector(s)?.textContent.trim() || '';
  const view = {
    ...page,
    role: get('.hero-copy .eyebrow span'),
    bio: get('.hero-copy .intro'),
    name: get('#name'),
    accent: '#ff6929',
    about: get('.bio p'),
    contactTitle: get('#contact-heading'),
    contactText: get('#contact .wrap > p'),
    skills: all(doc, '.technologies li').map((n) => n.textContent.trim()),
    jobs: all(doc, '.position').map((n) => ({
      company: n.querySelector('.company bdi').textContent,
      title: n.querySelector('.description h4').textContent,
      description: n.querySelector('.description > p').textContent,
    })),
    projects: all(doc, '#portfolio .story').map((n) => ({
      title: n.querySelector('h3').textContent,
      description: n.querySelector('p').textContent,
      url: new URL(
        n.getAttribute('href'),
        doc.querySelector('link[rel=stylesheet]')?.href || location.origin,
      ).href,
      image: '',
    })),
  };
  return view;
}
export function pageSlug(project) {
  return (
    project.page || project.url.match(/\/[a-z]{2}(?:-[A-Z]{2})?\/portfolio\/([a-z0-9-]+)\/?$/)?.[1]
  );
}
export function projectLink(project, lang) {
  if (project.page) return '/' + lang + '/portfolio/' + project.page + '/';
  if (project.id && project.body?.trim()) return '/' + lang + '/portfolio/?project=' + project.id;
  return project.url;
}
export function articleLink(post) {
  return (
    '/' +
    post.lang +
    '/blog/' +
    (post.page ? post.page + '/' : '?post=' + encodeURIComponent(post.slug))
  );
}

export function audioDefaults(section) {
  const tracks = JSON.parse(section.querySelector('.track-name').dataset.tracks);
  return {
    caption: section.querySelector('.eyebrow').textContent,
    title: section.querySelector('h2').textContent,
    address: section.querySelector('.address').textContent,
    artist: section.querySelector('.artist').textContent,
    track1: tracks[0],
    track2: tracks[1],
    track3: tracks[2],
  };
}
export function applyAudio(section, options) {
  const q = (sel) => section.querySelector(sel);
  const set = (sel, value) => {
    const node = q(sel);
    if (value === undefined || node.textContent === value) return;
    const icon = node.querySelector('svg');
    node.replaceChildren(...(icon ? [icon] : []), value);
  };
  set('.eyebrow', options.caption);
  set('h2', options.title);
  if (options.title) {
    section.setAttribute('aria-label', options.title);
    q('.demo').setAttribute('aria-label', options.title);
    q('.demo-tools').setAttribute('aria-label', options.title);
  }
  set('.address', options.address);
  set('.artist', options.artist);
  const name = q('.track-name');
  const tracks = JSON.parse(name.dataset.tracks).map(
    (value, i) => options['track' + (i + 1)] ?? value,
  );
  name.dataset.tracks = JSON.stringify(tracks);
  set('.track-name', tracks[Number(q('.demo').dataset.track || 0)]);
}
export function audioSlots(doc) {
  return [
    ...doc.querySelectorAll('main > :is(.hero,#experience,#portfolio,#blog,#about,#contact)'),
  ];
}

export function applyPage(
  doc,
  page,
  posts,
  path,
  preview = false,
  previewPost = null,
  rich,
  origin = '',
) {
  const q = (s) => doc.querySelector(s);
  const lang = page.lang;
  const audio = q('main > .sample-demo');
  if (audio && page.webAudio) {
    if (page.webAudio.hidden) {
      audio.remove();
      q('body > #source')?.remove();
    } else {
      applyAudio(audio, page.webAudio);
      const slot = audioSlots(doc).find((node) => (node.id || 'home') === page.webAudio.after);
      if (slot && slot.nextElementSibling !== audio) slot.after(audio);
    }
  }
  const root = '/' + lang + '/';
  doc.documentElement.style.setProperty('--accent', page.accent);
  if (doc.documentElement.dataset.theme !== 'light')
    doc.documentElement.style.setProperty('--hot', page.accent);
  for (const [key, sel] of [
    ['name', '#name'],
    ['role', '.hero-copy .eyebrow span'],
    ['bio', '.hero-copy .intro'],
    ['about', '.bio p'],
    ['contactTitle', '#contact-heading'],
    ['contactText', '#contact .wrap > p'],
  ]) {
    const el = q(sel);
    if (!el) continue;
    if (key === 'name') {
      const cursor = el.querySelector('.cursor');
      write(el, page.name);
      if (cursor) el.append(cursor);
    } else write(el, page[key]);
    if (preview) el.dataset.edit = key;
  }
  if (q('#name')) doc.title = page.name + ' — ' + page.role;
  if (page.email && q('.contact-actions')) {
    const mail = doc.createElement('a');
    mail.className = 'button primary';
    mail.href = 'mailto:' + page.email;
    mail.textContent = page.email;
    q('.contact-actions').replaceChildren(mail);
  }
  const stack = q('.technologies');
  if (stack) {
    const items = all(stack, 'li');
    stack.replaceChildren(
      ...page.skills.map((skill, index) => {
        const item = items.find((n) => n.textContent.trim() === skill);
        const symbol = page.skillIcons?.[index];
        if (item && !symbol) return item.cloneNode(true);
        const li = doc.createElement('li');
        const label = doc.createElement('bdi');
        label.textContent = skill;
        li.append(skillIcon(doc, skill, symbol), label);
        return li;
      }),
    );
    stack.parentElement.hidden = !page.skills.length;
  }
  all(doc, '.position').forEach((item, i) => {
    const job = page.jobs?.[i];
    if (!job) return;
    const company = item.querySelector('.company');
    company?.querySelector('.custom-icon')?.remove();
    if (job.icon) company?.prepend(skillIcon(doc, job.company, job.icon));
    write(item.querySelector('.company bdi'), job.company);
    write(item.querySelector('.description :is(h3,h4)'), job.title);
    write(item.querySelector('.description > p'), job.description);
  });
  const art = (node, p) => {
    if (!node) return;
    if (p.image) {
      const img = doc.createElement('img');
      img.src = p.image;
      img.alt = '';
      node.replaceChildren(img);
    } else {
      const label = node.querySelector('.art-title');
      if (label)
        for (const child of label.childNodes)
          if (child.nodeType === 3 && child.textContent.trim()) child.textContent = p.title;
    }
  };
  const feature = q('.hero-project');
  const first = page.projects[0];
  if (feature) {
    feature.hidden = !first && !page.image;
    if (first) {
      write(feature.querySelector('bdi'), first.title);
      if (projectLink(first, lang)) feature.href = projectLink(first, lang);
      else feature.removeAttribute('href');
    }
    art(feature.querySelector('.art'), { ...first, image: page.image || first?.image });
  }
  const list = q('#portfolio .story-list') || (path === root + 'portfolio/' ? q('#results') : null);
  if (list) {
    const cards = all(list, '.story');
    if (cards.length)
      list.replaceChildren(
        ...page.projects.map((p, i) => {
          const target = projectLink(p, lang);
          const old = cards.find((c) => target.endsWith(c.getAttribute('href')));
          const node = (old || cards[i % cards.length]).cloneNode(true);
          if (!old) {
            node.querySelector('.byline')?.remove();
            node.querySelector('.story-tags')?.remove();
            node.dataset.tags = '[]';
          }
          if (target) node.href = target;
          else node.removeAttribute('href');
          write(node.querySelector('h2,h3'), p.title);
          write(node.querySelector('p'), p.description);
          art(node.querySelector('.art'), p);
          if (preview) node.dataset.project = String(i);
          return node;
        }),
      );
  }
  const entries = (posts || [])
    .filter((p) => p.lang === lang && !p.draft)
    .sort((a, b) => b.date.localeCompare(a.date));
  const blog = q('#blog .story-list') || (path === root + 'blog/' ? q('#results') : null);
  if (blog)
    for (const entry of [...entries].reverse()) {
      const link = articleLink(entry);
      const old = all(blog, '.story').find((c) => c.getAttribute('href') === link);
      const card = old || doc.createElement('a');
      if (!old) {
        card.className = 'story';
        card.dataset.tags = '[]';
        card.href = link;
        for (const tag of ['time', q('#results') ? 'h2' : 'h3', 'p'])
          card.append(doc.createElement(tag));
        blog.prepend(card);
      }
      write(card.querySelector('time'), entry.date);
      if (card.querySelector('time')) card.querySelector('time').dateTime = entry.date;
      write(card.querySelector('h2,h3'), entry.title);
      write(
        card.querySelector('p'),
        entry.description ?? entry.body.replace(/<[^>]*>|[#*`]/g, '').slice(0, 140),
      );
    }
  const params = new URLSearchParams(location.search);
  const project =
    path.startsWith(root + 'portfolio/') &&
    page.projects.find((p) =>
      p.page
        ? path === root + 'portfolio/' + p.page + '/'
        : p.url &&
          URL.canParse(p.url, location.origin) &&
          new URL(p.url, location.origin).pathname === path &&
          !!q('#entry-title'),
    );
  const article = entries.find((p) => p.page && path === articleLink(p));
  const detail = project || article;
  const paintBody = (body, item) => {
    if (!body) return;
    body.lang = lang;
    body.dir = doc.documentElement.dir || 'auto';
    if (rich && item.mdx) rich.renderBody(body, item, origin);
    else write(body, item.body);
  };
  if (detail && q('#entry-title')) {
    write(q('#entry-title'), detail.title);
    write(q('.deck'), detail.description);
    if (project) {
      art(q('.reading > .art'), project);
      if (project.page && project.url && new URL(project.url).pathname !== path) {
        const link = doc.createElement('a');
        link.className = 'button secondary';
        link.href = project.url;
        link.rel = 'noopener noreferrer';
        link.textContent = new URL(project.url).hostname + ' ↗';
        q('.deck')?.after(link);
      }
    }
    if (article) {
      write(q('.entry-top time'), article.date);
      if (q('.entry-top time')) q('.entry-top time').dateTime = article.date;
    }
    if (detail.blockPreviews) {
      for (const el of all(doc, '.reading > .workshop, .reading > #source, .reading > .ws-links'))
        el.remove();
    }
    if (detail.body !== undefined) paintBody(q('.prose'), detail);
    doc.title = detail.title + ' — ' + page.name;
    const meta = q('meta[name="description"]');
    if (meta && detail.description) meta.content = detail.description;
  }
  const next = q('.sibling');
  if (next) {
    const href = next.getAttribute('href');
    const sibling =
      entries.find((p) => articleLink(p) === href) ||
      page.projects.find((p) => projectLink(p, lang).endsWith(href));
    if (sibling) write(next.querySelector('bdi'), sibling.title);
  }
  const portfolio = path === root + 'portfolio/';
  const selected = preview
    ? previewPost
    : portfolio
      ? page.projects.find((p) => p.id && p.id === params.get('project'))
      : entries.find((p) => p.slug === params.get('post'));
  if (selected && (portfolio || path === root + 'blog/') && q('.listing')) {
    const pane = q('.listing');
    const back = doc.createElement('a');
    back.href = root + (portfolio ? 'portfolio/' : 'blog/');
    back.textContent = '← ' + (portfolio ? page.labels.projects : 'Blog');
    const title = doc.createElement('h1');
    title.id = 'list-title';
    title.textContent = selected.title;
    const body = doc.createElement('div');
    body.className = 'prose';
    paintBody(body, selected);
    pane.replaceChildren(back, title);
    if (selected.description) {
      const deck = doc.createElement('p');
      deck.className = 'deck';
      deck.textContent = selected.description;
      pane.append(deck);
    }
    if (portfolio && selected.url) {
      const link = doc.createElement('a');
      link.href = selected.url;
      link.rel = 'noopener noreferrer';
      link.textContent = new URL(selected.url).hostname + ' ↗';
      pane.append(link);
    }
    pane.append(body);
    pane.classList.add('live-article');
    doc.title = selected.title + ' — ' + page.name;
  }
}
