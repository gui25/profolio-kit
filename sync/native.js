import { skillIcon } from './skills.js';
export { skillIcon, symbolFor, symbols } from './skills.js';
// Shared DOM bindings for the generated portfolio and its sandboxed editor preview.
const all = (d, s) => Array.from(d.querySelectorAll(s));
function write(el, value) {
  if (el && value != null && el.textContent !== value) el.textContent = value;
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
// Only a site's own detail URL can identify a legacy card. Newer entries
// keep their page identity separate from an optional external link.
export function pageSlug(project, origin = globalThis.location?.origin, lang) {
  if (project.page) return project.page;
  if (project.id || !origin || !URL.canParse(project.url, origin)) return;
  const url = new URL(project.url, origin);
  if (url.origin !== new URL(origin).origin || url.search || url.hash) return;
  const match = url.pathname.match(/^\/([a-z]{2}(?:-[A-Z]{2})?)\/portfolio\/([a-z0-9-]+)\/?$/);
  if (match && (!lang || match[1] === lang)) return match[2];
}
function externalURL(value) {
  if (!URL.canParse(value)) return;
  const url = new URL(value);
  if (url.protocol === 'https:' && !url.username && !url.password) return url;
}
export function projectLink(project, lang) {
  if (project.page) return '/' + lang + '/portfolio/' + project.page + '/';
  if (project.id && project.body?.trim()) return '/' + lang + '/portfolio/?project=' + project.id;
  return externalURL(project.url)?.href || '';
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

// Keep editable text, actions and structural markup independent. Only the
// mail control belongs to the email field, even when other links share its row.
function applyEmail(doc, email) {
  for (const actions of all(doc, '#contact .contact-actions, #reach .contact-actions')) {
    const placeholder =
      actions.querySelector('[data-studio-placeholder]') ||
      (actions.hasAttribute('data-setup') &&
        actions.querySelector('.setup-command, a[href^="/designer/"]'));
    if (placeholder) {
      placeholder.dataset.studioPlaceholder = '';
      placeholder.hidden = !!email;
      actions.toggleAttribute('data-setup', !email);
    }
    let mail = actions.querySelector('a[href^="mailto:"], a[data-contact-email]');
    const pair = mail?.closest('.mail-pair');
    const copy = pair?.querySelector('[data-copy]');
    if (pair && !mail.dataset.label) {
      const label = mail.getAttribute('aria-label');
      const previous = mail.getAttribute('href')?.slice(7);
      if (previous && label?.endsWith(previous))
        mail.dataset.label = label.slice(0, -previous.length);
    }
    if (!email) {
      if (pair) {
        pair.hidden = true;
        mail.dataset.contactEmail = '';
        mail.removeAttribute('href');
        mail.removeAttribute('aria-label');
        write(mail.querySelector('bdi'), '');
        if (copy) copy.dataset.copy = '';
      } else mail?.remove();
      continue;
    }
    if (!mail) {
      mail = doc.createElement('a');
      mail.className = 'button primary';
      mail.dataset.contactEmail = '';
      mail.dir = 'ltr';
      actions.prepend(mail);
    }
    if (pair) {
      pair.hidden = false;
      if (copy) copy.dataset.copy = email;
      if (mail.dataset.label) mail.setAttribute('aria-label', mail.dataset.label + email);
    }
    mail.href = 'mailto:' + email;
    write(mail.querySelector('bdi') || mail, email);
  }
}

// Keep the original CTA mounted so clearing an address or undoing a rename
// restores the starter without rebuilding the page or losing the caret.
function profileActions(doc, page) {
  if (page.name === undefined) return;
  const starter = doc.querySelector('.hero-copy .actions a[href^="/designer/"]');
  if (!starter) return;
  const custom = page.name.trim() !== 'Profolio Kit' || !!page.email;
  const section = page.email ? 'contact' : page.projects?.length ? 'portfolio' : '';
  const destination = section && doc.querySelector('header nav a[href="#' + section + '"]');
  let action = starter.parentElement.querySelector('[data-profile-action]');
  starter.hidden = custom;
  if (custom && destination) {
    if (!action) {
      action = doc.createElement('a');
      action.className = 'button primary';
      action.dataset.profileAction = '';
      starter.after(action);
    }
    action.href = '#' + section;
    write(action, destination.textContent);
  } else action?.remove();
  const location = doc.querySelector('.hero-copy .location');
  if (location) location.hidden = custom;
  const credits = doc.querySelector('#about .credentials');
  if (credits?.querySelector('h3[translate=no]')?.textContent === 'Profolio Kit')
    credits.hidden = custom;
  const setup = doc.querySelector('#contact .contact-actions a[href^="/designer/"]');
  if (setup) setup.hidden = custom;
}

const profileFields = {
  name: '.hero-copy #name',
  role: '.hero-copy .eyebrow > span',
  bio: '.hero-copy .intro',
  about: '#about .bio > p',
  contactTitle: '#contact #contact-heading',
  contactText: '#contact .wrap > p',
};
export function applyField(doc, page, key, preview = false) {
  if (key === 'email') {
    applyEmail(doc, page.email);
    profileActions(doc, page);
    return;
  }
  const node = doc.querySelector(profileFields[key]);
  if (node) {
    const cursor = key === 'name' && node.querySelector('.cursor');
    write(node, page[key]);
    if (cursor && !node.contains(cursor)) node.append(cursor);
    if (preview) node.dataset.edit = key;
  }
  if (key === 'name') {
    profileActions(doc, page);
    write(doc.querySelector('footer .footer-inner > span'), '© ' + page.name);
    const brand = doc.querySelector('header .brand');
    if (brand) {
      const label = brand.getAttribute('aria-label');
      if (label?.includes(' · '))
        brand.setAttribute('aria-label', page.name + label.slice(label.lastIndexOf(' · ')));
    }
  }
  if ((key === 'name' || key === 'role') && doc.querySelector('.hero-copy #name'))
    doc.title = page.name + ' — ' + page.role;
  if (key === 'contactTitle') write(doc.querySelector('#reach-title'), page.contactTitle);
  if (key === 'contactText') write(doc.querySelector('#reach .modal > p'), page.contactText);
}

// A row's optional "source" identifies its layout and original details, not its
// current position. Older drafts are still in the order of their source page.
function jobSource(job, index) {
  return job.source === undefined ? index : job.source;
}

function matchesJob(item, job) {
  return (
    item.querySelector('.company bdi')?.textContent === job.company &&
    item.querySelector('.description > :is(h3,h4)')?.textContent === job.title &&
    item.querySelector('.description > p')?.textContent === job.description
  );
}

function clearJobExtras(item, fresh = false) {
  // Preserve real dated records when changing only a title or summary.
  if (!fresh && !item.querySelector('.company .dates:not(:has(time))')) return;
  item.querySelector('.company .dates')?.remove();
  item.querySelector('.description details')?.remove();
  if (item.hasAttribute('data-tags')) item.dataset.tags = '[]';
}

function renderJobs(doc, jobs) {
  const timeline = doc.querySelector('#experience .timeline, .listing .timeline');
  if (!timeline || !jobs) return;
  const originals = all(timeline, '.position');
  const home = !!timeline.closest('#experience');
  if (!originals.length) return;
  timeline.replaceChildren(
    ...jobs.map((job, index) => {
      const source = jobSource(job, index);
      const original = source === null ? null : originals[source];
      const item = (original || originals[0]).cloneNode(true);
      if (!original || !matchesJob(item, job)) clearJobExtras(item, !original);
      item.toggleAttribute('data-print-only', home && index >= 3);
      applyJob(item, job);
      return item;
    }),
  );
}

export function applyJob(item, job, key) {
  if (!job || !item) return;
  if (key && key !== 'icon' && !matchesJob(item, job)) clearJobExtras(item);
  const company = item.querySelector('.company');
  if (!key || key === 'icon') {
    company?.querySelector('.custom-icon')?.remove();
    if (job.icon) company?.prepend(skillIcon(item.ownerDocument, job.company, job.icon));
  }
  if (!key || key === 'company') {
    write(company?.querySelector('bdi'), job.company);
    write(item.querySelector('.description summary .sr-only'), ' · ' + job.company);
  }
  if (!key || key === 'title') write(item.querySelector('.description > :is(h3,h4)'), job.title);
  if (!key || key === 'description') write(item.querySelector('.description > p'), job.description);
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
  for (const key of Object.keys(profileFields)) applyField(doc, page, key, preview);
  applyField(doc, page, 'email');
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
  renderJobs(doc, page.jobs);
  // Removing the final row must not leave dead links or template content.
  for (const [id, rows] of [
    ['experience', page.jobs],
    ['portfolio', page.projects],
  ]) {
    if (!rows || rows.length) continue;
    const section = doc.getElementById(id);
    if (section) section.hidden = true;
    for (const link of all(doc, 'nav a, .list-back')) {
      const href = link.getAttribute('href');
      if (href === '#' + id || href === root + '#' + id || href === root + id + '/') {
        if (link.classList.contains('list-back')) link.href = root;
        else link.hidden = true;
      }
    }
  }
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
  const list = q('#portfolio .story-list') || (path === root + 'portfolio/' ? q('#results') : null);
  const cards = list ? all(list, '.story') : [];
  const site = origin || location.origin;
  const projectPath = (p) => {
    const slug = pageSlug(p, site, lang);
    return slug ? root + 'portfolio/' + slug + '/' : null;
  };
  const cardFor = (p) => cards.find((c) => c.getAttribute('href') === projectPath(p));
  const cover = (node, source, project) => {
    const target = node.querySelector('.art');
    if (!target) return;
    const panel = source?.querySelector('.art')?.cloneNode(true) || doc.createElement('div');
    if (!panel.classList.contains('art')) {
      panel.className = 'art';
      panel.setAttribute('aria-hidden', 'true');
      const label = doc.createElement('span');
      label.className = 'art-title';
      label.dir = 'auto';
      label.textContent = project.title || '';
      panel.append(label);
    }
    art(panel, project);
    target.replaceWith(panel);
  };
  const feature = q('.hero-project');
  const first = page.projects[0];
  if (feature) {
    feature.hidden = !first && !page.image;
    feature.closest('.hero-inner')?.classList.toggle('no-player', feature.hidden);
    const caption = feature.querySelector(':scope > div:last-child:not(.art)');
    if (caption) caption.hidden = !first;
    write(feature.querySelector('bdi'), first?.title || '');
    const target = first && projectLink(first, lang);
    const action = caption?.querySelector(':scope > span:last-child');
    if (action) action.hidden = !target;
    if (target) feature.href = target;
    else feature.removeAttribute('href');
    cover(feature, first && cardFor(first), { ...first, image: page.image || first?.image });
    const img = feature.querySelector('.art img');
    if (img) img.loading = 'eager';
  }
  if (cards.length) {
    list.replaceChildren(
      ...page.projects.map((p, i) => {
        const target = projectLink(p, lang);
        const old = cardFor(p);
        const node = (old || cards[0]).cloneNode(true);
        if (!old) {
          node.querySelector('.byline')?.remove();
          node.querySelector('.story-tags')?.remove();
          node.dataset.tags = '[]';
          cover(node, null, p);
        } else art(node.querySelector('.art'), p);
        if (target) node.href = target;
        else node.removeAttribute('href');
        write(node.querySelector('h2,h3'), p.title);
        write(node.querySelector('p'), p.description);
        if (preview) node.dataset.project = String(i);
        return node;
      }),
    );
  }
  const entries = (posts || [])
    .filter((p) => p.lang === lang && !p.draft)
    .sort((a, b) => b.date.localeCompare(a.date));
  function dateLabel(node, date) {
    if (!node || node.dateTime === date || !Number.isFinite(Date.parse(date))) return;
    node.dateTime = date;
    write(
      node,
      new Intl.DateTimeFormat(lang, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
        calendar: 'gregory',
      }).format(new Date(date)),
    );
  }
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
      dateLabel(card.querySelector('time'), entry.date);
      write(card.querySelector('h2,h3'), entry.title);
      write(
        card.querySelector('p'),
        entry.description ?? entry.body.replace(/<[^>]*>|[#*`]/g, '').slice(0, 140),
      );
    }
  const params = new URLSearchParams(location.search);
  const project =
    path.startsWith(root + 'portfolio/') && page.projects.find((p) => projectPath(p) === path);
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
      const external = externalURL(project.url);
      if (project.page && external && pageSlug({ url: project.url }, site, lang) !== project.page) {
        const link = doc.createElement('a');
        link.className = 'button secondary';
        link.href = project.url;
        link.rel = 'noopener noreferrer';
        link.textContent = external.hostname + ' ↗';
        q('.deck')?.after(link);
      }
    }
    if (article) {
      dateLabel(q('.entry-top time'), article.date);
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
      page.projects.find((p) => projectPath(p) === href);
    if (sibling) write(next.querySelector('bdi'), sibling.title);
  }
  const portfolio = path === root + 'portfolio/';
  const selected = preview
    ? previewPost
    : portfolio
      ? page.projects.find((p) => p.id && p.id === params.get('project'))
      : entries.find((p) => !p.page && p.slug === params.get('post'));
  if (selected && (portfolio || path === root + 'blog/') && q('.listing')) {
    const pane = q('.listing');
    const back = doc.createElement('a');
    back.className = 'list-back';
    back.href = root + (portfolio ? 'portfolio/' : 'blog/');
    back.textContent =
      '← ' + (q('#list-title')?.textContent || (portfolio ? page.labels.projects : 'Blog'));
    const title = doc.createElement('h1');
    title.id = 'list-title';
    title.textContent = selected.title;
    const body = doc.createElement('div');
    body.className = 'prose';
    paintBody(body, selected);
    const top = doc.createElement('div');
    top.className = 'entry-top';
    top.append(back);
    if (!portfolio && selected.date) {
      const time = doc.createElement('time');
      time.className = 'byline';
      dateLabel(time, selected.date);
      top.append(time);
    }
    pane.replaceChildren(top, title);
    if (selected.description) {
      const deck = doc.createElement('p');
      deck.className = 'deck';
      deck.textContent = selected.description;
      pane.append(deck);
    }
    if (portfolio && externalURL(selected.url)) {
      const link = doc.createElement('a');
      link.className = 'button secondary';
      link.href = selected.url;
      link.rel = 'noopener noreferrer';
      link.textContent = new URL(selected.url).hostname + ' ↗';
      pane.append(link);
    }
    if (portfolio && selected.image) {
      const cover = doc.createElement('div');
      cover.className = 'art';
      art(cover, selected);
      pane.append(cover);
    }
    pane.append(body);
    pane.classList.add('live-article');
    doc.title = selected.title + ' — ' + page.name;
  }
}
