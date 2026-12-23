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
export function applyPage(doc, page, posts, path, preview = false, previewPost = null) {
  const q = (s) => doc.querySelector(s);
  const lang = page.lang;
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
      ...page.skills.map((skill) => {
        const item = items.find((n) => n.textContent.trim() === skill);
        if (item) return item.cloneNode(true);
        const li = doc.createElement('li');
        li.textContent = skill;
        return li;
      }),
    );
    stack.parentElement.hidden = !page.skills.length;
  }
  all(doc, '.position').forEach((item, i) => {
    const job = page.jobs?.[i];
    if (!job) return;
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
      if (first.url) feature.href = first.url;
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
          const old = cards.find((c) => p.url.endsWith(c.getAttribute('href')));
          const node = (old || cards[i % cards.length]).cloneNode(true);
          if (!old) {
            node.querySelector('.byline')?.remove();
            node.querySelector('.story-tags')?.remove();
            node.dataset.tags = '[]';
          }
          if (p.url) node.href = p.url;
          else node.removeAttribute('href');
          write(node.querySelector('h2,h3'), p.title);
          write(node.querySelector('p'), p.description);
          art(node.querySelector('.art'), p);
          return node;
        }),
      );
  }
  const matched = page.projects.find(
    (p) =>
      p.url &&
      URL.canParse(p.url, location.origin) &&
      new URL(p.url, location.origin).pathname === path,
  );
  if (matched && path.startsWith(root + 'portfolio/')) {
    write(q('#entry-title'), matched.title);
    write(q('.deck'), matched.description);
    art(q('.reading > .art'), matched);
  }
  const blog = q('#blog .story-list') || (path === root + 'blog/' ? q('#results') : null);
  const entries = (posts || [])
    .filter((p) => p.lang === lang && !p.draft)
    .sort((a, b) => b.date.localeCompare(a.date));
  if (blog)
    for (const entry of entries.reverse()) {
      const a = doc.createElement('a');
      a.className = 'story';
      a.dataset.tags = '[]';
      a.href = root + 'blog/?post=' + encodeURIComponent(entry.slug);
      for (const [tag, value] of [
        ['time', entry.date],
        [q('#results') ? 'h2' : 'h3', entry.title],
        ['p', entry.body.slice(0, 140)],
      ]) {
        const el = doc.createElement(tag);
        el.textContent = value;
        a.append(el);
      }
      blog.prepend(a);
    }
  if (path === root + 'blog/') {
    const selected = preview
      ? previewPost
      : entries.find((p) => p.slug === new URLSearchParams(location.search).get('post'));
    if (selected) {
      const pane = q('.listing');
      const back = doc.createElement('a');
      back.href = root + 'blog/';
      back.textContent = '← Blog';
      const title = doc.createElement('h1');
      title.textContent = selected.title;
      const body = doc.createElement('p');
      body.textContent = selected.body;
      pane.replaceChildren(back, title, body);
      pane.classList.add('live-article');
      doc.title = selected.title + ' — ' + page.name;
    }
  }
}
