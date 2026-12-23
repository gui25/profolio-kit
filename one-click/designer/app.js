import { studioRequest, fingerprint, reconcile, watchPublished } from './sync.js';
import {
  defaults,
  normalize,
  labels,
  themes,
  languages,
  readImage,
  load,
  save,
  lastBase,
} from './state.js';
import { renderSite } from './render.js';
import { backup, download, zipSite, zipEditable } from './publish.js';

const $ = (id) => document.getElementById(id);
const requested = new URLSearchParams(location.search).get('lang') || navigator.language;
const pt = requested.startsWith('pt');
const t = (en, br) => (pt ? br : en);
document.documentElement.lang = t('en', 'pt-BR');
const panel = $('panel'),
  frame = $('preview'),
  dialog = $('dialog'),
  sheet = $('sheet');
const source = document.documentElement.dataset.portfolio;
const native = source ? await import('./native.js') : null;
const templates = new Map();
const siteOrigin = source === 'self' || !source ? location.origin : source;
const publicURL = () => new URL('/' + currentPage().lang + '/', siteOrigin).href;
let seeded = false;
async function preparePage(view) {
  if (!native || view.jobs) return view;
  const doc = await template(view.lang);
  const seed = native.fromExample(doc, view);
  const demo =
    view.name === 'Profolio Kit' &&
    ['Um estúdio para portfólios multilíngues', 'A multilingual portfolio studio'].includes(
      view.role,
    );
  if (!demo) Object.assign(seed, view);
  return Object.assign(view, seed);
}
async function prepareSite(model) {
  if (!native || !model) return model;
  for (const view of [model, ...Object.values(model.translations || {})])
    if (!view.jobs) await preparePage(view);
  return normalize(model);
}

async function template(lang, blog = false) {
  const key = lang + (blog ? '/blog' : '');
  if (!templates.has(key)) {
    if (!Object.hasOwn(languages, lang)) throw Error('Language unavailable');
    const canonical = new URL('/' + key + '/', siteOrigin);
    let res;
    try {
      res = await fetch(canonical, {
        credentials: 'omit',
        cache: 'no-cache',
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) throw Error();
    } catch {
      if (source === 'self' || lang !== 'pt-BR') throw Error('Portfolio unavailable');
      res = await fetch(blog ? './blog.html' : './portfolio.html');
      if (!res.ok) throw Error('Portfolio unavailable');
    }
    const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
    doc
      .querySelectorAll('script,link:not([rel=stylesheet]),noscript,.studio-gallery')
      .forEach((el) => el.remove());
    for (const node of doc.querySelectorAll('[src],link[href]')) {
      const key = node.hasAttribute('src') ? 'src' : 'href';
      node.setAttribute(key, new URL(node.getAttribute(key), canonical).href);
    }
    if (!doc.querySelector(blog ? '.listing' : '.hero-copy')) throw Error('Unexpected page');
    templates.set(key, doc);
  }
  return templates.get(key);
}
const tools = [t('Design', 'Design'), t('Profile', 'Perfil'), t('Projects', 'Projetos'), 'Blog'];
const palette = [
  'ff743d',
  'e14933',
  'db2763',
  'da64ab',
  '9b65df',
  '714cee',
  '485ef7',
  '1487ef',
  '029fa7',
  '167b68',
  '52a555',
  'b5cf48',
  'e9aa22',
  'a97152',
  '57576a',
  '202124',
];
const fieldNames = {
  about: t('About', 'Sobre'),
  contactTitle: t('Contact heading', 'Título do contato'),
  contactText: t('Contact text', 'Texto do contato'),
  company: t('Organization', 'Organização'),
  name: t('Name', 'Nome'),
  role: t('Headline', 'Título'),
  bio: t('Introduction', 'Apresentação'),
  email: 'Email',
  title: t('Title', 'Título'),
  description: t('Description', 'Descrição'),
  url: 'Link (https://)',
  skills: t('Skills, separated by commas', 'Habilidades separadas por vírgula'),
};
const max = {
  about: 2500,
  contactTitle: 180,
  contactText: 800,
  company: 120,
  name: 100,
  role: 160,
  bio: 1200,
  email: 254,
  title: 120,
  description: 600,
  url: 2048,
  skills: 1952,
};
function sample() {
  const d = defaults();
  if (Object.hasOwn(languages, requested)) d.lang = requested;
  if (pt) {
    d.lang = 'pt-BR';
    d.role = 'Um estúdio para portfólios multilíngues';
    d.bio =
      'Crie um portfólio no navegador. Escolha um visual, edite seus projetos e leve seu trabalho com você.';
    const texts = [
      ['Studio visual', 'Edite sua apresentação e organize os projetos com prévia em tempo real.'],
      ['Laboratório de temas', 'Explore cores, contrastes e tipografia.'],
      [
        '30 idiomas',
        'Veja a página em outros idiomas e experimente a leitura da direita para a esquerda.',
      ],
    ];
    d.projects.forEach((p, i) => {
      [p.title, p.description] = texts[i];
      p.url = p.url.replace('/en/', '/pt-BR/');
    });
  }
  d.labels = labels(d.lang);
  return d;
}
function el(tag, parent, text) {
  const e = document.createElement(tag);
  if (text != null) e.textContent = text;
  parent.append(e);
  return e;
}
function act(parent, text, fn, css = '') {
  const e = el('button', parent, text);
  e.className = css;
  e.type = 'button';
  e.onclick = fn;
  return e;
}
function status(text, error = false) {
  $('status').textContent = text;
  $('status').title = text;
  $('status').toggleAttribute('data-error', error);
}
function error(e) {
  if (e.name === 'DraftConflictError')
    return status(
      t(
        'Draft changed in another tab. Back up and reload.',
        'Outra aba alterou o rascunho. Faça backup e recarregue.',
      ),
      true,
    );

  status(t('Not saved · ', 'Não salvo · ') + e.message, true);
}
let data = sample(),
  tab = native ? 1 : 0,
  past = [],
  future = [],
  rev = 0,
  dirty = false,
  group = null,
  queue = Promise.resolve(),
  timer,
  scroll = 0;
const cloud = document.documentElement.dataset.cloud === 'true';
let remoteTag = null,
  cloudReady = false,
  sending = false,
  transfer = Promise.resolve(),
  finishTransfer,
  cloudTimer,
  needsUpload = false;
let published = null,
  base = null,
  hasDraft = false,
  conflict = false;
const reader = cloud && !native ? await import('./reader.js') : null;
let edition = null,
  postIndex = 0;
function currentPage(doc = data) {
  return doc.translations?.[edition] ?? doc;
}
function profileOnly(doc) {
  const { translations, posts, ...page } = currentPage(doc);
  return page;
}
function postsHere() {
  return (data.posts || []).filter((post) => post.lang === currentPage().lang);
}
function startTransfer() {
  sending = true;
  transfer = new Promise((resolve) => {
    finishTransfer = resolve;
  });
}
function endTransfer() {
  sending = false;
  finishTransfer();
}
const isPublished = document.documentElement.dataset.published === 'true';
const publishedURL = new URL('./published.json', import.meta.url);
function syncMessage(text, warning = false) {
  const line = $('syncMessage');
  line.textContent = text;
  line.hidden = !text;
  line.toggleAttribute('data-error', warning);
}
function warnConflict() {
  conflict = true;
  status(t('Review changes', 'Revisar alterações'), true);
  if (native) {
    syncMessage(t('Another device saved changes.', 'Outro dispositivo salvou alterações.'), true);
    act($('syncMessage'), t('Compare', 'Comparar'), () => files.click(), 'outline');
    return;
  }
  if (cloud)
    return syncMessage(
      t(
        'Another device changed this draft. Compare in Files.',
        'Outro dispositivo editou este rascunho. Compare em Arquivos.',
      ),
      true,
    );
  syncMessage(
    t(
      'The site has changed. Your draft is safe. Compare versions in Files.',
      'O site mudou. Rascunho preservado. Compare em Arquivos.',
    ),
    true,
  );
}
if (isPublished) {
  try {
    const response = await fetch(publishedURL, {
      signal: AbortSignal.timeout(12000),
      cache: 'no-store',
    });
    if (!response.ok) throw Error();
    published = normalize(await response.json());
    data = snapshot(published);
    base = await fingerprint(published);
  } catch {
    status(
      t(
        'Cannot read published page. Reload or restore a backup.',
        'Falha ao ler a página publicada. Recarregue ou restaure um backup.',
      ),
      true,
    );
  }
}
try {
  const last = await load();
  if (last) {
    hasDraft = true;
    data = last;
    if (isPublished) {
      const action = published ? reconcile(lastBase(), await fingerprint(last), base) : 'local';
      if (action === 'pull' || action === 'equal') {
        data = snapshot(published);
        if (lastBase() !== base) await save(data, base);
      } else {
        base = lastBase();
        if (action === 'conflict') warnConflict();
      }
    }
  }
  if (last) status(t('Local draft restored', 'Rascunho local recuperado'));
  else if (published) status(t('Published version', 'Versão publicada'));
  else if (!document.documentElement.dataset.published) status(t('Local draft', 'Rascunho local'));
} catch {
  status(t('Storage unavailable · Keep a backup', 'Sem armazenamento · Faça backup'), true);
}
if (cloud) {
  base = lastBase();
  await pullDraft(true);
}
if (native) {
  if (data.translations?.[requested]) edition = requested;
  try {
    if (!data.jobs) seeded = true;
    data = await prepareSite(data);
    await template(currentPage().lang);
  } catch {
    syncMessage(
      t(
        'Portfolio unavailable. Reload to retry.',
        'Portfólio indisponível. Atualize para tentar de novo.',
      ),
      true,
    );
  }
}
const requestedTheme = cloud ? null : new URLSearchParams(location.search).get('theme');
if (themes.includes(requestedTheme)) {
  if (data.theme !== requestedTheme) {
    past.push(historyEntry());
    data.theme = requestedTheme;
    status(t('Trying a theme · Edit to save', 'Testando tema · Edite para salvar'));
  }
  const url = new URL(location.href);
  url.searchParams.delete('theme');
  history.replaceState(null, '', url);
}
function snapshot(d) {
  return structuredClone(d);
}
function historyEntry() {
  return { data: snapshot(data), edition, postIndex };
}
function remember(key) {
  if (!key || key !== group) {
    past.push(historyEntry());
    if (past.length > 35) past.shift();
  }
  group = key;
  future.length = 0;
}
function buttons() {
  $('undo').disabled = !past.length;
  $('redo').disabled = !future.length;
}
function update(rebuild = true, preview = true, remote = false) {
  if (cloud && !remote) {
    needsUpload = true;
    clearTimeout(cloudTimer);
  }

  buttons();
  if (rebuild) draw();
  if (preview) paint();
  dirty = true;
  if (!conflict) syncMessage('');
  const id = ++rev;
  let current;
  try {
    current = normalize(data);
  } catch (e) {
    error(e);
    return;
  }
  status(t('Saving…', 'Salvando…'));
  const atBase = base;
  queue = queue
    .catch(() => {})
    .then(async () => {
      if (id !== rev) return;
      try {
        await save(current, atBase);
        hasDraft = true;
        if (id === rev) {
          dirty = false;
          if (!cloud) status(t('Saved on this device', 'Salvo neste dispositivo'));
          else if (!needsUpload) status(t('Saved', 'Salvo'));
          else if (!conflict) {
            status(t('Saving…', 'Salvando…'));
            scheduleCloud();
          }
        }
      } catch (e) {
        if (id === rev) error(e);
      }
    });
}
window.addEventListener('beforeunload', (e) => {
  if (dirty || (cloud && needsUpload)) {
    e.preventDefault();
    e.returnValue = true;
  }
});
function change(fn, rebuild = true) {
  remember();
  fn();
  update(rebuild);
}
function timeTravel(from, to) {
  if (!from.length) return;
  group = null;
  to.push(historyEntry());
  ({ data, edition, postIndex } = from.pop());
  update();
}
for (const [id, text, from, to] of [
  ['undo', t('Undo', 'Desfazer'), past, future],
  ['redo', t('Redo', 'Refazer'), future, past],
]) {
  $(id).title = text;
  $(id).setAttribute('aria-label', text);
  $(id).onclick = () => timeTravel(from, to);
}
function paint(reset = false, showIndex = false) {
  clearTimeout(timer);
  if (!reset) scroll = frame.contentWindow?.scrollY || 0;
  else scroll = 0;
  if (native) {
    const view = currentPage();
    const lang = view.lang;
    const blog = tab === 3;
    const post = blog && !showIndex ? postsHere()[postIndex] : null;
    const key = lang + (blog ? '/blog' : '');
    if (!templates.has(key) || !view.jobs) {
      frame.srcdoc =
        '<body style="background:#101010;color:white;font:16px system-ui;padding:24px">' +
        t('Loading preview…', 'Carregando prévia…');
      Promise.all([template(lang, blog), preparePage(view)])
        .then(() => {
          if (currentPage() === view && (tab === 3) === blog) paint(true, showIndex);
        })
        .catch(() => {
          if (currentPage() === view && (tab === 3) === blog)
            frame.srcdoc =
              '<body style="background:#101010;color:white;font:16px system-ui;padding:24px">' +
              t(
                'Preview unavailable. Reopen to retry.',
                'Prévia indisponível. Feche e abra a prévia para tentar novamente.',
              );
        });
      return;
    }
    const doc = templates.get(key).cloneNode(true);
    native.applyPage(doc, view, data.posts, '/' + key + '/', true, post);
    frame.srcdoc = '<!doctype html>' + doc.documentElement.outerHTML;
    return;
  }
  if (reader && (tab === 3 || data.posts?.length || data.translations)) {
    const post = tab === 3 && !showIndex ? postsHere()[postIndex] : null;
    const query = {
      lang: currentPage().lang,
      ...(post ? { post: post.slug } : tab === 3 ? { blog: '' } : {}),
    };
    // A private preview of a draft never changes its publication status.
    const model = {
      ...data,
      posts: (data.posts || []).map((item) => (item === post ? { ...item, draft: false } : item)),
    };
    // A temporarily empty date while typing must not interrupt the rest of the editor.
    if (model.posts.some((item) => !Number.isFinite(Date.parse(item.date + 'T00:00:00Z')))) return;
    const doc = reader.renderReader(model, new URLSearchParams(query), renderSite, languages);
    frame.srcdoc = '<!doctype html>' + doc.documentElement.outerHTML;
  } else frame.srcdoc = renderSite(currentPage());
}
frame.onload = () => {
  const doc = frame.contentDocument;
  if (!doc) return;
  doc.addEventListener('click', (e) => {
    const a = e.target.closest('a');
    if (!a) return;
    e.preventDefault();
    const href = a.getAttribute('href');
    if (!href) return;
    if (native && href.includes('/blog/?post=')) {
      const slug = new URL(href, siteOrigin).searchParams.get('post');
      const idx = postsHere().findIndex((item) => item.slug === slug);
      if (idx >= 0) {
        postIndex = idx;
        tab = 3;
        draw();
        paint(true);
      }
      return;
    }
    if (native && href.endsWith('/blog/')) {
      paint(true, true);
      return;
    }
    if (href.startsWith('#')) doc.getElementById(href.slice(1))?.scrollIntoView();
    if (reader && href.startsWith('?lang=')) {
      const target = new URL(href, location.href);
      const params = target.searchParams;
      const lang = params.get('lang');
      edition = data.translations?.[lang] ? lang : null;
      postIndex = Math.max(
        0,
        postsHere().findIndex((item) => item.slug === params.get('post')),
      );
      tab = params.has('post') || params.has('blog') ? 3 : target.hash === '#projects' ? 2 : 1;
      anchor = target.hash.slice(1);
      draw();
      panel.scrollTop = 0;
      paint(true, params.has('blog'));
    }
  });
  if (anchor) {
    doc.getElementById(anchor)?.scrollIntoView({ block: 'start' });
    anchor = null;
  } else frame.contentWindow.scrollTo(0, scroll);
  if (native) {
    doc.querySelector('.theme-button')?.addEventListener('click', () => {
      doc.documentElement.dataset.theme =
        doc.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    });
    for (const el of doc.querySelectorAll('button[data-dialog]'))
      el.onclick = () => doc.getElementById(el.dataset.dialog)?.showModal?.();
    for (const close of doc.querySelectorAll('dialog button'))
      close.onclick = () => close.closest('dialog').close();
    doc
      .querySelector('[data-print]')
      ?.addEventListener('click', () => window.open(publicURL(), '_blank', 'noopener'));
  }
  if (touchMode()) {
    if (!document.body.classList.contains('wide')) enableVisualEditing(doc);
    return;
  }
  if (tab === 3) return;
  for (const e of doc.querySelectorAll('[data-edit]')) {
    const k = e.dataset.edit;
    if (!['name', 'role', 'bio'].includes(k)) continue;
    e.contentEditable = 'plaintext-only';
    e.setAttribute('aria-label', fieldNames[k]);
    e.oninput = () => {
      remember(e);
      currentPage()[k] = e.innerText.slice(0, max[k]);
      if (e.innerText.length > max[k]) e.textContent = currentPage()[k];
      if (!native && k === 'name') doc.querySelector('.brand').textContent = currentPage().name;
      const field = $('input-' + k);
      if (field) field.value = currentPage()[k];
      update(false, false);
    };
    e.onblur = () => {
      group = null;
    };
  }
};
function input(parent, model, key) {
  const wrap = el(
    'label',
    parent,
    native && model === currentPage()
      ? {
          role: t('Text above the name', 'Texto acima do nome'),
          bio: t('Short description', 'Descrição curta'),
          name: t('Name', 'Nome'),
        }[key] || fieldNames[key]
      : fieldNames[key],
  );
  const e = el(
    ['bio', 'about', 'contactText', 'description'].includes(key) ? 'textarea' : 'input',
    wrap,
  );
  e.maxLength = max[key];
  const page = currentPage();
  const job = page.jobs?.indexOf(model) ?? -1;
  if (model === page) e.id = 'input-' + key;
  e.name =
    (model === page
      ? 'profile'
      : job >= 0
        ? 'job-' + job
        : 'project-' + page.projects.indexOf(model)) +
    '-' +
    key;
  e.autocomplete = key === 'email' ? 'section-portfolio-contact email' : 'off';
  if (key === 'email' || key === 'url') e.type = key;
  e.value = key === 'skills' ? model.skills.join(', ') : model[key];
  e.oninput = () => {
    remember(e);
    model[key] =
      key === 'skills'
        ? e.value
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean)
        : e.value;
    update(false, false);
    clearTimeout(timer);
    timer = setTimeout(() => paint(), 130);
  };
  e.onblur = () => {
    group = null;
  };
}
function upload(parent, model) {
  if (native) {
    const current =
      model.image ||
      (model === currentPage()
        ? currentPage().projects[0]?.image ||
          templates.get(model.lang)?.querySelector('.hero-project img')?.src
        : '');
    if (current) {
      const thumb = el('img', parent);
      thumb.src = current;
      thumb.alt = '';
      thumb.className = 'current-image';
    }
  }
  const wrap = el('label', parent, t('Image · JPEG, PNG or WebP', 'Imagem · JPEG, PNG ou WebP'));
  const file = el('input', wrap);
  file.type = 'file';
  file.accept = 'image/jpeg,image/png,image/webp';
  file.onchange = async () => {
    if (!file.files.length) return;
    try {
      const image = await readImage(file.files[0]);
      if (model !== currentPage() && !currentPage().projects.includes(model)) return;
      change(() => {
        model.image = image;
      });
    } catch (e) {
      alert(e.message);
    }
  };
  if (model.image)
    act(
      parent,
      t('Remove image', 'Remover imagem'),
      () =>
        change(() => {
          model.image = '';
        }),
      'outline',
    );
}
function composition() {
  el('h2', panel, t('Composition', 'Composição'));
  for (const [key, label, values, names] of [
    [
      'hero',
      t('Opening', 'Abertura'),
      ['auto', 'split', 'reverse', 'center', 'banner', 'text', 'poster'],
      t(
        ['Theme default', 'Split', 'Image first', 'Centered', 'Banner', 'Text only', 'Poster'],
        [
          'Padrão do tema',
          'Dividida',
          'Imagem à esquerda',
          'Centralizada',
          'Faixa',
          'Só texto',
          'Pôster',
        ],
      ),
    ],
    [
      'grid',
      t('Project layout', 'Grade de projetos'),
      ['auto', 'cards', 'list', 'mosaic', 'stack', 'compact', 'gallery'],
      t(
        ['Theme default', 'Cards', 'List', 'Mosaic', 'Stack', 'Compact', 'Gallery'],
        ['Padrão do tema', 'Cartões', 'Lista', 'Mosaico', 'Empilhado', 'Compacto', 'Galeria'],
      ),
    ],
  ]) {
    const select = el('select', el('label', panel, label));
    select.id = key;
    values.forEach((v, i) => select.add(new Option(names[i], v)));
    select.value = currentPage()[key];
    select.onchange = () => {
      change(() => {
        currentPage()[key] = select.value;
      }, false);
      scrollToSection(key === 'hero' ? 'home' : 'projects');
    };
  }
  for (const [key, name] of [
    ['skillsFirst', t('Skills before projects', 'Habilidades antes dos projetos')],
    ['motion', t('Motion effects', 'Animações')],
  ]) {
    const label = el('label', panel, name);
    const input = el('input', label);
    input.type = 'checkbox';
    input.checked = currentPage()[key];
    label.className = 'toggle';
    input.onchange = () => {
      change(() => {
        currentPage()[key] = input.checked;
      }, false);
      scrollToSection(
        key === 'motion' ? 'home' : currentPage().skillsFirst ? 'skills' : 'projects',
      );
    };
  }
}
let anchor;
function scrollToSection(id) {
  anchor = id;
}

function designs() {
  if (native) {
    el('h2', panel, t('Experience', 'Experiência'));
    for (const job of currentPage().jobs || []) {
      const group = el('details', panel);
      group.className = 'project-edit';
      el('summary', group, job.company);
      for (const k of ['company', 'title', 'description']) input(group, job, k);
    }
    el('h2', panel, t('About', 'Sobre')).style.marginTop = '24px';
    if (currentPage().jobs)
      for (const k of ['about', 'contactTitle', 'contactText']) input(panel, currentPage(), k);
  } else {
    el('h2', panel, t('Visual identity', 'Identidade visual'));
    el(
      'p',
      panel,
      t('Switch layouts without losing your work.', 'Troque o layout sem perder seu conteúdo.'),
    );
    const grid = el('div', panel);
    grid.className = 'grid';
    for (const id of themes) {
      const tile = act(
        grid,
        '',
        () => {
          change(() => {
            currentPage().theme = id;
          }, false);
          for (const b of grid.children) b.setAttribute('aria-pressed', String(b === tile));
          paint(true);
        },
        'tile',
      );
      tile.setAttribute('aria-pressed', String(id === currentPage().theme));
      const thumb = el('div', tile);
      thumb.className = 'thumb';
      thumb.setAttribute('aria-hidden', 'true');
      const f = el('iframe', thumb);
      f.setAttribute('sandbox', '');
      f.tabIndex = -1;
      f.title = id;
      f.inert = true;
      f.srcdoc = renderSite({
        ...defaults(),
        theme: id,
        accent: currentPage().accent,
        motion: false,
      });
      el('span', tile, id[0].toUpperCase() + id.slice(1));
    }
    composition();
  }
  el('h2', panel, t('Accent color', 'Cor de destaque'));
  const row = el('div', panel);
  row.className = 'row';
  const picker = el('input', row);
  picker.type = 'color';
  picker.value = currentPage().accent;
  picker.setAttribute('aria-label', t('Custom color', 'Cor personalizada'));
  const hex = el('output', row, currentPage().accent.toUpperCase());
  const colors = el('div', panel);
  colors.className = 'row';
  function mark() {
    picker.value = currentPage().accent;
    hex.value = currentPage().accent.toUpperCase();
    for (const b of colors.children)
      b.setAttribute('aria-pressed', String(b.title === currentPage().accent));
  }
  picker.oninput = () => {
    remember(picker);
    currentPage().accent = picker.value;
    mark();
    update(false);
  };
  picker.onchange = () => {
    group = null;
  };
  for (const code of palette) {
    const b = act(
      colors,
      '',
      () => {
        change(() => {
          currentPage().accent = b.title;
        }, false);
        mark();
      },
      'swatch',
    );
    b.title = '#' + code;
    b.style.backgroundColor = b.title;
    b.setAttribute('aria-label', b.title);
  }
  mark();
  el(
    'p',
    panel,
    t(
      'Click the name, headline or introduction in the preview to edit.',
      'Clique no nome, título ou apresentação na prévia para editar.',
    ),
  );
}
function profile() {
  el('h2', panel, native ? t('Introduction', 'Apresentação') : t('Your profile', 'Seu perfil'));
  if (native) {
    const lang = act(
      panel,
      languages[currentPage().lang] + ' ⌄',
      () => files.click(),
      'language-choice',
    );
    lang.setAttribute(
      'aria-label',
      t('Change language', 'Mudar idioma') + ' · ' + languages[currentPage().lang],
    );
  }
  if (!edition && !native) {
    const chooser = el(
      'select',
      el('label', panel, t('Page labels', 'Idioma dos títulos de seção')),
    );
    for (const [id, lang] of Object.entries(languages))
      if (!data.translations?.[id]) chooser.add(new Option(lang, id));
    chooser.value = currentPage().lang;
    chooser.onchange = () =>
      change(() => {
        for (const post of data.posts || []) if (post.lang === data.lang) post.lang = chooser.value;
        currentPage().lang = chooser.value;
        currentPage().labels = labels(currentPage().lang);
      }, cloud || !!data.translations);
  }
  if (native) {
    for (const k of ['role', 'name', 'bio']) input(panel, currentPage(), k);
    for (const [title, fields] of [
      [t('Featured image', 'Imagem de destaque'), []],
      [t('Skills', 'Habilidades'), ['skills']],
      [t('Email', 'E-mail de contato'), ['email']],
    ]) {
      const group = el('details', panel);
      group.className = 'project-edit';
      el('summary', group, title);
      if (!fields.length) upload(group, currentPage());
      for (const k of fields) input(group, currentPage(), k);
    }
  } else {
    for (const k of ['name', 'role', 'bio', 'email', 'skills']) input(panel, currentPage(), k);
    upload(panel, currentPage());
  }
  if (edition) {
    const remove = act(
      panel,
      t('Remove translation', 'Remover tradução'),
      () =>
        change(() => {
          delete data.translations[edition];
          edition = null;
        }),
      'outline',
    );
    remove.disabled = postsHere().length > 0;
    if (remove.disabled)
      el(
        'p',
        panel,
        t('Remove posts in this language first.', 'Remova os artigos neste idioma primeiro.'),
      );
  }
}
function projects() {
  el('h2', panel, tools[2]);
  const add = act(
    panel,
    t('+ Add project', '+ Adicionar projeto'),
    () =>
      change(() => {
        currentPage().projects.unshift({ title: '', description: '', url: '', image: '' });
      }),
    'outline',
  );
  add.disabled = currentPage().projects.length >= 12;
  let source;
  currentPage().projects.forEach((p, i) => {
    const groupBox = el('details', panel);
    groupBox.className = 'project-edit';
    groupBox.open = i === 0 && (!touchMode() || !p.title);
    const summary = el('summary', groupBox);
    if (native) {
      const cover =
        p.image ||
        templates.get(currentPage().lang)?.querySelectorAll('#portfolio .story img')[i]?.src;
      if (cover) {
        const thumb = el('img', summary);
        thumb.alt = '';
        thumb.src = cover;
        thumb.className = 'project-thumb';
      }
    } else el('span', summary, String(i + 1).padStart(2, '0'));
    const label = el('b', summary, p.title || t('Untitled project', 'Projeto sem título'));
    if (native) {
      const edit = el('span', summary);
      edit.className = 'edit-label';
      edit.innerHTML = lineIcon(penPath);
    }
    const box = el('fieldset', groupBox);
    box.oninput = () =>
      (label.textContent = p.title || t('Untitled project', 'Projeto sem título'));
    const row = el('div', box);
    row.className = 'row';
    const handle = el('strong', row, '⠿ ' + (i + 1));
    handle.draggable = true;
    handle.style.cursor = 'grab';
    handle.ondragstart = (e) => {
      source = i;
      e.dataTransfer.setData('text/plain', String(i));
    };
    handle.ondragend = () => {
      source = undefined;
    };
    box.ondragover = (e) => {
      if (source != null) e.preventDefault();
    };
    box.ondrop = (e) => {
      if (source == null) return;
      e.preventDefault();
      move(source, i);
    };
    function move(a, b) {
      change(() => {
        currentPage().projects.splice(b, 0, currentPage().projects.splice(a, 1)[0]);
      });
    }
    for (const delta of [-1, 1]) {
      const b = act(
        row,
        delta < 0 ? t('Move up', 'Subir') : t('Move down', 'Descer'),
        () => move(i, i + delta),
        'outline',
      );
      b.disabled = !currentPage().projects[i + delta];
      b.setAttribute(
        'aria-label',
        delta < 0 ? t('Move up', 'Mover para cima') : t('Move down', 'Mover para baixo'),
      );
    }
    act(row, t('Remove', 'Remover'), () => {
      if (confirm(t('Remove this project?', 'Remover este projeto?')))
        change(() => currentPage().projects.splice(i, 1));
    });
    for (const k of ['title', 'description', 'url']) input(box, p, k);
    upload(box, p);
  });
}
function editions(parent = panel) {
  const row = el('div', parent);
  row.className = 'edition';
  const picker = el('select', row);
  picker.id = 'edition';
  picker.setAttribute('aria-label', t('Editing language', 'Idioma em edição'));
  for (const id of [data.lang, ...Object.keys(data.translations || {})])
    picker.add(
      new Option(languages[id] + (id === data.lang ? t(' · Main', ' · Principal') : ''), id),
    );
  picker.value = currentPage().lang;
  picker.onchange = () => {
    edition = picker.value === data.lang ? null : picker.value;
    postIndex = 0;
    group = null;
    draw();
    paint(true);
    if (native) {
      dialog.close();
      $('files').focus();
    } else $('edition').focus();
  };
  const add = act(
    row,
    t('+ Language', '+ Idioma'),
    () => {
      open(t('Add language', 'Adicionar idioma'));
      el(
        'p',
        sheet,
        t(
          'Copy the current profile and projects. Section labels are translated automatically. Edit your texts in each language before publishing.',
          'Copie o perfil e os projetos atuais. Os títulos de seção são traduzidos automaticamente. Edite seus textos em cada idioma antes de publicar.',
        ),
      );
      const select = el('select', el('label', sheet, t('New language', 'Novo idioma')));
      for (const [id, lang] of Object.entries(languages))
        if (id !== data.lang && !data.translations?.[id]) select.add(new Option(lang, id));
      act(
        sheet,
        t('Create translation', 'Criar tradução'),
        () => {
          const lang = select.value;
          dialog.close();
          change(() => {
            data.translations ??= {};
            data.translations[lang] = {
              ...snapshot(profileOnly(data)),
              lang,
              labels: labels(lang),
            };
            edition = lang;
            postIndex = 0;
            tab = 1;
          });
          panel.scrollTop = 0;
          $('input-name').focus();
        },
        'main',
      );
      select.focus();
    },
    'outline',
  );
  add.disabled = picker.length >= Object.keys(languages).length;
}
function blog() {
  const entries = postsHere();
  if (!entries[postIndex]) postIndex = 0;
  const post = entries[postIndex];
  const row = el('div', panel);
  row.className = 'blog-heading';
  el('h2', row, 'Blog');
  const add = act(
    row,
    t('+ New post', '+ Novo artigo'),
    () => {
      change(() => {
        const now = new Date();
        const date = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
          .toISOString()
          .slice(0, 10);
        let n = entries.length + 1;
        while (entries.some((p) => p.slug === 'post-' + n)) n++;
        data.posts ??= [];
        data.posts.unshift({
          lang: currentPage().lang,
          slug: 'post-' + n,
          title: '',
          date,
          body: '',
          draft: true,
        });
        postIndex = 0;
      });
      $('post-title').focus();
    },
    'outline',
  );
  add.disabled = (data.posts?.length || 0) >= 100;
  if (!post) {
    el(
      'p',
      panel,
      t(
        'Create your first article in this language. New posts start as private drafts.',
        'Crie seu primeiro artigo neste idioma. Novos artigos começam como rascunhos privados.',
      ),
    );
    return;
  }
  if (reader && entries.some((item) => !item.draft)) {
    act(panel, t('Preview blog index', 'Ver lista de artigos'), () => paint(true, true), 'outline');
  }
  const picker = el('select', el('label', panel, t('Article', 'Artigo')));
  picker.id = 'post-picker';
  function caption(item) {
    return (item.draft ? t('Draft · ', 'Rascunho · ') : '') + (item.title || item.slug);
  }
  entries.forEach((item, i) => picker.add(new Option(caption(item), String(i))));
  picker.selectedIndex = postIndex;
  picker.onchange = () => {
    postIndex = picker.selectedIndex;
    group = null;
    draw();
    paint(true);
    $('post-picker').focus();
  };
  const wrap = el(
    'label',
    panel,
    t('Include on next publication', 'Incluir na próxima publicação'),
  );
  wrap.className = 'toggle';
  const ready = el('input', wrap);
  ready.type = 'checkbox';
  ready.checked = !post.draft;
  const note = el('p', panel);
  function availability() {
    const complete = !!(post.title.trim() && post.body.trim());
    ready.disabled = !complete && post.draft;
    note.textContent = !complete
      ? t(
          'Fill in the title and text to enable publication.',
          'Preencha o título e o texto para liberar a publicação.',
        )
      : post.draft
        ? t(
            'Private draft. Publishing the site will hide this article.',
            'Rascunho privado. Publicar o site ocultará este artigo.',
          )
        : t(
            'This article will appear when you publish the site.',
            'Este artigo aparecerá ao publicar o site.',
          );
    picker.options[postIndex].text = caption(post);
  }
  ready.onchange = () => {
    change(() => {
      post.draft = !ready.checked;
    }, false);
    availability();
  };
  availability();
  for (const [key, label, limit] of [
    ['title', t('Title', 'Título'), 120],
    ['slug', t('Link slug · a-z, 0-9, -', 'Endereço · a-z, 0-9, -'), 80],
    ['date', t('Date', 'Data'), 10],
    ['body', t('Article text', 'Texto do artigo'), 30000],
  ]) {
    const field = el(key === 'body' ? 'textarea' : 'input', el('label', panel, label));
    if (key === 'date') field.type = 'date';
    if (key === 'slug') {
      field.pattern = '[a-z0-9]+(-[a-z0-9]+)*';
      field.required = true;
      field.spellcheck = false;
      field.autocapitalize = 'none';
    }
    if (key === 'body') field.rows = 10;
    if (key === 'title' || key === 'body') field.dir = 'auto';
    field.id = 'post-' + key;
    field.maxLength = limit;
    field.value = post[key];
    field.oninput = () => {
      remember(field);
      post[key] = field.value;
      if (!(post.title.trim() && post.body.trim())) {
        post.draft = true;
        ready.checked = false;
      }
      availability();
      update(false, false);
      clearTimeout(timer);
      timer = setTimeout(() => paint(), 150);
    };
    field.onblur = () => {
      group = null;
    };
  }
  act(
    panel,
    t('Remove article', 'Remover artigo'),
    () =>
      change(() => {
        data.posts.splice(data.posts.indexOf(post), 1);
        postIndex = 0;
      }),
    'outline',
  );
}
function draw() {
  const y = panel.scrollTop;
  panel.replaceChildren();
  if (!data.translations?.[edition]) edition = null;
  const multilingual = cloud || !!data.translations || !!data.posts;
  $('tabs').children[3].hidden = !multilingual;
  if (!multilingual && tab === 3) tab = 1;
  if (multilingual && !native) editions();
  for (const [i, b] of [...$('tabs').children].entries())
    b.setAttribute('aria-pressed', String(i === tab));
  [designs, profile, projects, blog][tab]();
  panel.scrollTop = y;
}
if (native) {
  tools[0] = t('About', 'Sobre');
  tools[1] = t('Home', 'Início');
  document.querySelector('.brand').href = siteOrigin + '/' + currentPage().lang + '/';
  document.querySelector('.brand').target = '_blank';
  document.querySelector('.brand').rel = 'noopener noreferrer';
}
tools.forEach((name, i) =>
  act($('tabs'), name, () => {
    if (touchMode()) {
      showFields(i);
      return;
    }
    const repaint = tab === 3 || i === 3;
    tab = i;
    draw();
    if (repaint) paint(true);
    panel.scrollTop = 0;
    frame.contentDocument
      ?.getElementById(
        i === 2 ? (native ? 'portfolio' : 'projects') : native && i === 0 ? 'experience' : 'home',
      )
      ?.scrollIntoView();
  }),
);
let device = window.innerWidth <= 780 ? '390px' : '100%';
function resizePreview() {
  const box = frame.parentElement;
  const css = getComputedStyle(box);
  const available = box.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
  if (available <= 0) return;
  const width =
    device === '100%'
      ? Math.max(1000, available)
      : device === '390px'
        ? narrow.matches
          ? available
          : Math.min(390, available)
        : parseInt(device);
  const ratio = Math.min(1, Math.max(1, available) / width);
  frame.style.width = width + 'px';
  frame.style.height = (box.clientHeight - parseFloat(css.paddingBottom)) / ratio + 'px';
  frame.style.transform = 'scale(' + ratio + ')';
}
new ResizeObserver(resizePreview).observe(frame.parentElement);
for (const [name, size] of [
  ['Desktop', '100%'],
  ['Tablet', '768px'],
  [t('Phone', 'Celular'), '390px'],
]) {
  const btn = act($('sizes'), name, () => {
    for (const b of $('sizes').children) b.setAttribute('aria-pressed', String(b === btn));
    device = size;
    resizePreview();
  });
  btn.setAttribute('aria-pressed', String(size === device));
}

const full = $('fullscreen');
const narrow = matchMedia('(max-width: 780px)');
const switchView = el('button', document.querySelector('.tools'));
switchView.id = 'view-mode';
const eye =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
$('publish').before(switchView);
const touchMode = () => native && narrow.matches;
const editorDrawer = el('dialog', document.body);
editorDrawer.id = 'edit-drawer';
const drawerBar = el('div', editorDrawer);
drawerBar.className = 'drawer-bar';
const drawerTitle = el('strong', drawerBar);
drawerTitle.id = 'drawer-title';
editorDrawer.setAttribute('aria-labelledby', 'drawer-title');
const historyTools = el('div', drawerBar);
historyTools.className = 'history-actions';
const done = act(drawerBar, t('Done', 'Concluir'), () => editorDrawer.close(), 'main');
done.autofocus = true;
const aside = document.querySelector('aside');
const hint = el(
  'span',
  document.querySelector('.studio-header'),
  t('Tap a pencil to edit', 'Toque no lápis para editar'),
);
hint.className = 'tap-hint';
const navIcons = [
  'M4 5h16v14H4z M4 10h16 M10 10v9',
  'M3 11 12 3l9 8v10h-6v-7H9v7H3z',
  'M3 6h7l2 2h9v12H3z',
  'M5 3h14v18H5z M9 8h6 M9 12h6 M9 16h4',
];
const penPath = 'M4 20l4-1L21 6l-3-3L5 16z M15 6l3 3';
function lineIcon(path) {
  return (
    '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" aria-hidden="true"><path d="' +
    path +
    '"/></svg>'
  );
}
if (native) {
  Array.from($('tabs').children).forEach((button, i) =>
    button.insertAdjacentHTML('afterbegin', lineIcon(navIcons[i])),
  );
}
function placeEditor() {
  const phone = touchMode();
  document.body.classList.toggle('visual-mobile', !!phone);
  if (phone) {
    editorDrawer.append(panel);
    historyTools.append($('undo'), $('redo'));
  } else {
    if (editorDrawer.open) editorDrawer.close();
    aside.append(panel);
    $('files').before($('undo'), $('redo'));
  }
}
function showFields(index, section = '', item = 0) {
  if (!touchMode()) return;
  const previous = tab;
  tab = index;
  draw();
  if (previous !== tab && (previous === 3 || tab === 3)) paint(true);
  drawerTitle.textContent = tools[index];
  if (!editorDrawer.open) editorDrawer.showModal();
  panel.scrollTop = 0;
  let target;
  const groups = [...panel.querySelectorAll('details.project-edit')];
  if (section === 'cover' || section === 'skills' || section === 'email') {
    target = groups[{ cover: 0, skills: 1, email: 2 }[section]];
  } else if (section === 'project' || section === 'job') target = groups[item];
  else if (section === 'about') target = $('input-about')?.parentElement;
  else if (section === 'contact') target = $('input-contactTitle')?.parentElement;
  if (target) {
    if (target.tagName === 'DETAILS') {
      for (const group of groups) group.open = group === target;
      if (target.parentElement === panel) {
        for (const sibling of panel.children) if (sibling !== target) sibling.hidden = true;
        drawerTitle.textContent =
          target.querySelector('summary').textContent.trim() || tools[index];
        target.classList.add('focused-item');
      }
    }
    requestAnimationFrame(() => {
      panel.scrollTop = target.offsetTop - 10;
    });
  }
}
editorDrawer.onclick = (e) => {
  if (e.target === editorDrawer && e.clientY < editorDrawer.getBoundingClientRect().top)
    editorDrawer.close();
};
editorDrawer.onclose = () => {
  if (!touchMode()) return;
  if (tab === 3) paint(true, true);
  if (conflict) files.click();
};
function enableVisualEditing(doc) {
  const css = el('style', doc.head);
  css.textContent =
    '.studio-target{position:relative;cursor:pointer}.studio-pencil{position:absolute!important;inset-inline-end:6px;top:6px;z-index:5;display:grid!important;place-items:center;background:#fff!important;color:#181819!important;border:1px solid #1112!important;box-shadow:0 2px 10px #0003;width:40px;height:40px;border-radius:50%;padding:0!important;line-height:1}.studio-pencil svg{width:19px;height:19px}.studio-target:focus-visible{outline:2px solid #ff743d}.hero-copy>.studio-pencil{top:18px}.hero-copy .eyebrow{padding-inline-end:42px}.hero-project>.studio-pencil{inset-inline-end:16px;top:16px}.studio-pencil:before{content:"";position:absolute;inset:-4px}';
  function bind(selector, index, section, label) {
    doc.querySelectorAll(selector).forEach((node, i) => {
      node.classList.add('studio-target');
      const pen = doc.createElement('span');
      pen.className = 'studio-pencil';
      pen.tabIndex = 0;
      pen.setAttribute('role', 'button');
      pen.setAttribute('aria-label', t('Edit ', 'Editar ') + label);
      pen.innerHTML = lineIcon(penPath);
      node.prepend(pen);
      const edit = (e) => {
        if (
          e.target.closest('button,a,summary') &&
          !e.target.closest('.studio-pencil') &&
          node.tagName !== 'A'
        )
          return;
        e.preventDefault();
        e.stopPropagation();
        showFields(index, section, i);
      };
      pen.onkeydown = (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          showFields(index, section, i);
        }
      };
      node.addEventListener('click', edit, true);
    });
  }
  bind('.hero-copy', 1, 'profile', t('introduction', 'apresentação'));
  bind('.hero-project', 1, 'cover', t('featured image', 'imagem de destaque'));
  bind('#portfolio .story', 2, 'project', t('project', 'projeto'));
  bind('.position', 0, 'job', t('experience', 'experiência'));
  bind('.bio', 0, 'about', t('about', 'sobre'));
  bind('#contact .wrap', 0, 'contact', t('contact', 'contato'));
  bind('#tech', 1, 'skills', t('skills', 'habilidades'));
  bind('#blog', 3, 'blog', 'blog');
}

function mode(wide) {
  placeEditor();
  document.body.classList.toggle('wide', wide);
  if (native && narrow.matches && frame.srcdoc) {
    device = '390px';
    paint(false, true);
  }
  $('stage').inert = !native && narrow.matches && !wide;
  document.querySelector('aside').inert = wide;
  full.textContent = wide ? t('← Edit', '← Editar') : t('Expand', 'Ampliar');
  switchView.innerHTML = wide ? t('← Edit', '← Editar') : eye + t('Preview', 'Prévia');
  switchView.setAttribute('aria-expanded', String(wide));
  switchView.setAttribute('aria-controls', 'stage');
  switchView.hidden = !narrow.matches;
  requestAnimationFrame(resizePreview);
}
mode(false);
narrow.addEventListener('change', () => mode(false));
full.onclick = switchView.onclick = () => mode(!document.body.classList.contains('wide'));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !dialog.open) mode(false);
});
$('dialog').querySelector('.close').setAttribute('aria-label', t('Close', 'Fechar'));
$('tabs').setAttribute('aria-label', t('Editor sections', 'Seções do editor'));
function open(title) {
  sheet.replaceChildren();
  el('h2', sheet, title);
  dialog.showModal();
}
function validated(fn) {
  try {
    fn(normalize(data));
  } catch (e) {
    dialog.close();
    error(e);
  }
}
const files = $('files');
files.textContent = native ? '•••' : t('Files', 'Arquivos');
if (native) files.setAttribute('aria-label', t('More options', 'Mais opções'));
files.onclick = () => {
  open(native ? t('Options', 'Opções') : t('Local draft', 'Rascunho local'));
  if (native) {
    if (!conflict) editions(sheet);
    const visit = el('a', sheet, t('Open live website ↗', 'Abrir site publicado ↗'));
    visit.className = 'link';
    visit.href = publicURL();
    visit.target = '_blank';
    visit.rel = 'noopener noreferrer';
    if (!conflict)
      act(
        sheet,
        t('Sync now', 'Sincronizar agora'),
        () => {
          dialog.close();
          $('syncButton')?.click();
        },
        'outline',
      );
  }
  el(
    'p',
    sheet,
    t(
      cloud
        ? 'Your draft is private to this Vercel workspace. Keep a backup.'
        : 'Your draft stays in this browser. Keep a private backup before switching devices or clearing browser data.',
      cloud
        ? 'Seu rascunho é privado neste espaço da Vercel. Guarde um backup.'
        : 'Seu rascunho fica neste navegador. Guarde um backup privado antes de mudar de dispositivo ou limpar os dados.',
    ),
  );
  act(
    sheet,
    t('Download JSON backup', 'Baixar backup JSON'),
    () => validated((d) => download(backup(d), 'profolio.json')),
    'main',
  );
  act(sheet, t('Restore backup', 'Restaurar backup'), () => $('restore').click());
  if (conflict && published) {
    el(
      'p',
      sheet,
      t(
        cloud
          ? 'Compare the other draft before choosing which to keep.'
          : 'Compare with the live version. Loading it replaces the draft and can be undone.',
        cloud
          ? 'Compare com o outro rascunho e escolha qual manter.'
          : 'Compare com o site. Carregar a versão publicada substitui o rascunho e pode ser desfeito.',
      ),
    );
    const preview = el('iframe', sheet);
    preview.setAttribute('sandbox', '');
    preview.title = t('Published version', 'Versão publicada');
    preview.style.width = '100%';
    if (native) {
      const view = currentPage(published);
      template(view.lang)
        .then((page) => {
          const doc = page.cloneNode(true);
          native.applyPage(doc, view, published.posts, '/' + view.lang + '/', true);
          preview.srcdoc = '<!doctype html>' + doc.documentElement.outerHTML;
        })
        .catch(() => preview.remove());
    } else preview.srcdoc = renderSite(published);
    act(
      sheet,
      cloud
        ? t('Replace cloud draft with mine', 'Substituir rascunho da nuvem pelo meu')
        : t('Keep this draft', 'Manter este rascunho'),
      async () => {
        base = await fingerprint(published);
        conflict = false;
        syncMessage('');
        dialog.close();
        update(false, false);
      },
    );
  }
  if (published && (!native || conflict))
    act(
      sheet,
      cloud
        ? t('Use cloud draft', 'Usar rascunho da nuvem')
        : t('Load published version', 'Carregar versão publicada'),
      async () => {
        base = await fingerprint(published);
        conflict = false;
        syncMessage('');
        dialog.close();
        change(() => {
          data = snapshot(published);
        });
      },
    );
  if (native) return;
  act(sheet, t('Start over with sample', 'Voltar ao exemplo'), () => {
    dialog.close();
    change(() => {
      data = sample();
    });
  });
};
$('restore').onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    if (file.size > 16 * 1024 * 1024) throw Error(t('File too large', 'Arquivo muito grande'));
    const next = await prepareSite(normalize(JSON.parse(await file.text())));
    dialog.close();
    change(() => {
      data = next;
    });
  } catch (err) {
    alert(err.message);
  }
};
const publish = $('publish');
publish.textContent = t('Publish', 'Publicar');
publish.onclick = () =>
  validated((documentData) => {
    const d = profileOnly(documentData);
    open(cloud ? t('Publish site', 'Publicar site') : t('Publish a page', 'Publicar uma página'));
    if (cloud) {
      el(
        'p',
        sheet,
        t(
          'All languages, email addresses, visible images, projects and posts marked for publication will be public. Draft posts stay private.',
          'Todos os idiomas, e-mails, imagens visíveis, projetos e artigos marcados para publicação ficarão públicos. Artigos em rascunho continuam privados.',
        ),
      );
      const send = act(
        sheet,
        t('Save and publish on Vercel', 'Salvar e publicar na Vercel'),
        async () => {
          send.disabled = true;
          try {
            clearTimeout(cloudTimer);
            await queue;
            await transfer;
            if (sending || !cloudReady || conflict || dirty) throw Error('busy');
            if (needsUpload || !remoteTag || seeded) await pushDraft(true);
            if (needsUpload || !remoteTag || conflict || dirty || !cloudReady || seeded) {
              dialog.close();
              return;
            }
            const result = await studioRequest('publish', remoteTag);
            if (!result.published) throw Error('failed');
            dialog.close();
            syncMessage(
              t(
                'Published · Changes may take up to a minute to appear.',
                'Publicado · A atualização pode levar um minuto.',
              ),
            );
          } catch (e) {
            dialog.close();
            cloudError(e);
          } finally {
            send.disabled = false;
          }
        },
        'main',
      );
      send.disabled = conflict || !cloudReady;
    }
    if (native) return;
    el(
      'p',
      sheet,
      t(
        'Check your email and images. ZIP files include only the selected profile, without blog posts.',
        'Confira o e-mail e as imagens. Os ZIPs incluem apenas o perfil selecionado, sem artigos do blog.',
      ),
    );
    const wrap = el(
      'label',
      sheet,
      t('Include Studio at /designer/', 'Incluir Studio em /designer/'),
    );
    wrap.className = 'toggle';
    const include = el('input', wrap);
    include.type = 'checkbox';
    include.checked = Boolean(published);
    el(
      'p',
      sheet,
      t(
        'Anyone can open a local copy of the published content. Only someone with access to your Vercel project can replace the live site. Keep a JSON backup of private edits.',
        'Qualquer pessoa poderá abrir uma cópia local do conteúdo publicado. Só quem tem acesso ao projeto na Vercel pode atualizar o site online. Guarde o backup JSON das edições privadas.',
      ),
    );
    act(
      sheet,
      t('1. Download site ZIP', '1. Baixar site ZIP'),
      async () => {
        if (!include.checked) {
          download(zipSite(renderSite(d)), 'profolio.zip');
          return;
        }
        const publicPage = snapshot(d);
        if (d.hero === 'text') publicPage.image = '';
        if (d.grid === 'compact')
          publicPage.projects.forEach((p) => {
            p.image = '';
          });
        try {
          const file = await zipEditable(renderSite(publicPage), publicPage);
          download(file, 'profolio-studio.zip');
        } catch {
          alert(
            t(
              'Could not package Studio. Retry or export just the page.',
              'Não foi possível incluir o Studio. Tente novamente ou exporte somente a página.',
            ),
          );
        }
      },
      'main',
    );
    el(
      'p',
      sheet,
      t(
        'For a new site, drop the ZIP on Vercel Drop and confirm. For updates, drop the ZIP on the existing project without Git.',
        'Para um novo site, solte o ZIP no Vercel Drop e confirme. Para atualizar, solte o ZIP no projeto existente sem Git.',
      ),
    );
    for (const [title, url] of [
      [
        t('2. New site · Vercel Drop ↗', '2. Novo site · Vercel Drop ↗'),
        'https://vercel.com/drop',
      ],
      [
        t('Update · Vercel dashboard ↗', 'Atualizar · Painel da Vercel ↗'),
        'https://vercel.com/dashboard',
      ],
    ]) {
      const a = el('a', sheet, title);
      a.className = 'link';
      a.href = url;
      a.target = '_blank';
      a.rel = 'noreferrer';
    }
  });
buttons();
draw();
paint();

if (isPublished)
  watchPublished(
    publishedURL,
    async (remote) => {
      const incoming = normalize(remote);
      const revision = rev;
      const [hash, local] = await Promise.all([
        fingerprint(incoming),
        fingerprint(normalize(data)),
      ]);
      if (revision !== rev || dirty || dialog.open) return false;
      const action = reconcile(base, local, hash);
      published = incoming;
      if (action === 'conflict') {
        warnConflict();
        return true;
      }
      if (action === 'local') {
        syncMessage('');
        return true;
      }
      const changed = base !== hash;
      base = hash;
      conflict = false;
      if (action === 'pull') {
        data = snapshot(incoming);
        past.length = future.length = 0;
        group = null;
        buttons();
        draw();
        paint();
      }
      if (changed && hasDraft) update(false, false);
      syncMessage(t('Up to date with the published site', 'Em dia com o site publicado'));
      return true;
    },
    () => {
      if (!conflict)
        syncMessage(
          t(
            'Offline or unable to check the site. Retrying.',
            'Site indisponível. Nova tentativa em breve.',
          ),
          true,
        );
    },
  );

function cloudError(e) {
  const message =
    e.message === '413'
      ? t('Cloud limit 4 MB. Reduce images.', 'Limite de 4 MB. Reduza as imagens.')
      : e.message === '409'
        ? t('Newer version found. Checking…', 'Versão mais recente encontrada. Verificando…')
        : t(
            'Sync incomplete. Keep a backup and retry.',
            'Sincronização incompleta. Guarde um backup e tente novamente.',
          );
  status(message, true);
  if (e.message === '409') {
    cloudReady = false;
    status(t('Checking changes…', 'Conferindo alterações…'));
    setTimeout(async () => {
      if (!dialog.open && !document.hidden) await pullDraft();
      if (!cloudReady) status(t('Retry sync', 'Tentar sincronizar'), true);
    }, 400);
  }
}
function scheduleCloud() {
  clearTimeout(cloudTimer);
  if (needsUpload && !conflict) cloudTimer = setTimeout(() => pushDraft(), 5000);
}
async function pullDraft(initial = false) {
  if (
    sending ||
    dirty ||
    dialog.open ||
    document.hidden ||
    conflict ||
    (!initial && editorDrawer.open)
  )
    return;
  startTransfer();
  const id = rev;
  try {
    const retrying = !cloudReady && !!remoteTag;
    const remote = await studioRequest('read', cloudReady ? remoteTag : null);
    if (id !== rev || dirty || dialog.open) return;
    if (remote.unchanged) {
      if (!needsUpload) status(t('Saved', 'Salvo'));
      if (needsUpload) scheduleCloud();
      return;
    }
    const legacy = remote.data && native && !remote.data.jobs;
    const fresh = remote.data ? await prepareSite(normalize(remote.data)) : null;
    if (legacy) seeded = true;
    const [hash, local] = await Promise.all([fingerprint(fresh), fingerprint(normalize(data))]);
    if (id !== rev || dirty || dialog.open) return;
    remoteTag = remote.revision;
    cloudReady = true;
    published = fresh;
    if (!fresh) {
      if (!needsUpload && !hasDraft) status(t('Connected · New draft', 'Novo rascunho'));
      if (hasDraft || needsUpload) {
        needsUpload = true;
        scheduleCloud();
      }
      return;
    }
    const action = !hasDraft && !needsUpload && !rev ? 'pull' : reconcile(base, local, hash);
    if (action === 'conflict') {
      warnConflict();
      return;
    }
    if (action === 'local') {
      if (!cloudReady || (needsUpload && retrying)) {
        warnConflict();
        return;
      }
      needsUpload = true;
      scheduleCloud();
      return;
    }
    base = hash;
    needsUpload = false;
    if (action === 'pull') {
      data = snapshot(fresh);
      past.length = future.length = 0;
      group = null;
      if (!initial) {
        buttons();
        draw();
        paint();
      }
    }
    if (hasDraft && lastBase() !== base) await save(data, base);
    status(t('Saved', 'Salvo'));
  } catch (e) {
    cloudError(e);
  } finally {
    endTransfer();
    if (needsUpload && id !== rev) scheduleCloud();
  }
}
async function pushDraft(force = false) {
  if (sending || conflict || dirty || (!force && !needsUpload)) return;
  if (native && !currentPage().jobs) {
    status(t('Reload the portfolio', 'Recarregue o portfólio'), true);
    return;
  }
  if (!cloudReady) {
    await pullDraft();
    return;
  }
  startTransfer();
  const id = rev;
  try {
    const current = await prepareSite(normalize(data));
    status(t('Syncing…', 'Sincronizando…'));
    const result = await studioRequest('save', remoteTag, current);
    if (!result.revision) throw Error('missing revision');
    remoteTag = result.revision;
    seeded = false;
    published = current;
    base = await fingerprint(current);
    if (id === rev) {
      needsUpload = false;
      queue = queue.catch(() => {}).then(() => save(current, base));
      await queue;
      hasDraft = true;
      if (id === rev) status(t('Saved', 'Salvo'));
    }
  } catch (e) {
    cloudError(e);
  } finally {
    endTransfer();
    if (id !== rev) scheduleCloud();
  }
}
if (cloud) {
  const refresh = () => {
    if (document.hidden || !navigator.onLine || dialog.open || dirty || conflict || sending) return;
    if (needsUpload && cloudReady) {
      clearTimeout(cloudTimer);
      pushDraft();
    } else pullDraft();
  };
  window.addEventListener('focus', refresh);
  window.addEventListener('online', refresh);
  document.addEventListener('visibilitychange', refresh);
  setInterval(refresh, 120000);
  const manual = act(
    $('status').parentElement,
    t('Sync', 'Sincronizar'),
    async () => {
      clearTimeout(cloudTimer);
      await queue;
      if (conflict) {
        files.click();
        return;
      }
      if (needsUpload && cloudReady) await pushDraft();
      else await pullDraft();
    },
    'outline',
  );
  manual.id = 'syncButton';
  const state = $('status');
  state.setAttribute('role', 'button');
  state.setAttribute('aria-live', 'polite');
  state.tabIndex = 0;
  state.title = manual.textContent;
  state.onclick = () => manual.click();
  state.onkeydown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      manual.click();
    }
  };
  $('files').before(manual);
}
