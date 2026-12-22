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
const tools = [t('Design', 'Design'), t('Profile', 'Perfil'), t('Projects', 'Projetos')];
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
  tab = 0,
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
  cloudTimer,
  needsUpload = false;
let published = null,
  base = null,
  hasDraft = false,
  conflict = false;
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
const requestedTheme = cloud ? null : new URLSearchParams(location.search).get('theme');
if (themes.includes(requestedTheme)) {
  if (data.theme !== requestedTheme) {
    past.push(snapshot(data));
    data.theme = requestedTheme;
    status(t('Trying a theme · Edit to save', 'Testando tema · Edite para salvar'));
  }
  const url = new URL(location.href);
  url.searchParams.delete('theme');
  history.replaceState(null, '', url);
}
function snapshot(d) {
  return {
    ...d,
    projects: d.projects.map((p) => ({ ...p })),
    skills: [...d.skills],
    labels: { ...d.labels },
  };
}
function remember(key) {
  if (!key || key !== group) {
    past.push(snapshot(data));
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
          else if (!needsUpload) status(t('Synced · Vercel', 'Sincronizado · Vercel'));
          else if (!conflict) {
            status(t('Local · Sync pending', 'Local · Sincronização pendente'));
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
  to.push(snapshot(data));
  data = from.pop();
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
function paint(reset = false) {
  clearTimeout(timer);
  if (!reset) scroll = frame.contentWindow?.scrollY || 0;
  else scroll = 0;
  frame.srcdoc = renderSite(data);
}
frame.onload = () => {
  const doc = frame.contentDocument;
  if (!doc) return;
  doc.addEventListener('click', (e) => {
    const a = e.target.closest('a');
    if (!a) return;
    e.preventDefault();
    const href = a.getAttribute('href');
    if (href.startsWith('#')) doc.getElementById(href.slice(1))?.scrollIntoView();
  });
  if (anchor) {
    doc.getElementById(anchor)?.scrollIntoView({ block: 'start' });
    anchor = null;
  } else frame.contentWindow.scrollTo(0, scroll);
  for (const e of doc.querySelectorAll('[data-edit]')) {
    const k = e.dataset.edit;
    if (!['name', 'role', 'bio'].includes(k)) continue;
    e.contentEditable = 'plaintext-only';
    e.setAttribute('aria-label', fieldNames[k]);
    e.oninput = () => {
      remember(e);
      data[k] = e.innerText.slice(0, max[k]);
      if (e.innerText.length > max[k]) e.textContent = data[k];
      if (k === 'name') doc.querySelector('.brand').textContent = data.name;
      const field = $('input-' + k);
      if (field) field.value = data[k];
      update(false, false);
    };
    e.onblur = () => {
      group = null;
    };
  }
};
function input(parent, model, key) {
  const wrap = el('label', parent, fieldNames[key]);
  const e = el(['bio', 'description'].includes(key) ? 'textarea' : 'input', wrap);
  e.maxLength = max[key];
  if (model === data) e.id = 'input-' + key;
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
  const wrap = el('label', parent, t('Image · JPEG, PNG or WebP', 'Imagem · JPEG, PNG ou WebP'));
  const file = el('input', wrap);
  file.type = 'file';
  file.accept = 'image/jpeg,image/png,image/webp';
  file.onchange = async () => {
    if (!file.files.length) return;
    try {
      const image = await readImage(file.files[0]);
      if (model !== data && !data.projects.includes(model)) return;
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
    select.value = data[key];
    select.onchange = () => {
      change(() => {
        data[key] = select.value;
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
    input.checked = data[key];
    label.className = 'toggle';
    input.onchange = () => {
      change(() => {
        data[key] = input.checked;
      }, false);
      scrollToSection(key === 'motion' ? 'home' : data.skillsFirst ? 'skills' : 'projects');
    };
  }
}
let anchor;
function scrollToSection(id) {
  anchor = id;
}

function designs() {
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
          data.theme = id;
        }, false);
        for (const b of grid.children) b.setAttribute('aria-pressed', String(b === tile));
        paint(true);
      },
      'tile',
    );
    tile.setAttribute('aria-pressed', String(id === data.theme));
    const thumb = el('div', tile);
    thumb.className = 'thumb';
    thumb.setAttribute('aria-hidden', 'true');
    const f = el('iframe', thumb);
    f.setAttribute('sandbox', '');
    f.tabIndex = -1;
    f.title = id;
    f.inert = true;
    f.srcdoc = renderSite({ ...defaults(), theme: id, accent: data.accent, motion: false });
    el('span', tile, id[0].toUpperCase() + id.slice(1));
  }
  composition();
  el('h2', panel, t('Accent color', 'Cor de destaque'));
  const row = el('div', panel);
  row.className = 'row';
  const picker = el('input', row);
  picker.type = 'color';
  picker.value = data.accent;
  picker.setAttribute('aria-label', t('Custom color', 'Cor personalizada'));
  const hex = el('output', row, data.accent.toUpperCase());
  const colors = el('div', panel);
  colors.className = 'row';
  function mark() {
    picker.value = data.accent;
    hex.value = data.accent.toUpperCase();
    for (const b of colors.children)
      b.setAttribute('aria-pressed', String(b.title === data.accent));
  }
  picker.oninput = () => {
    remember(picker);
    data.accent = picker.value;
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
          data.accent = b.title;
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
  el('h2', panel, t('Your profile', 'Seu perfil'));
  const chooser = el('select', el('label', panel, t('Page labels', 'Idioma dos títulos de seção')));
  for (const [id, lang] of Object.entries(languages)) chooser.add(new Option(lang, id));
  chooser.value = data.lang;
  chooser.onchange = () =>
    change(() => {
      data.lang = chooser.value;
      data.labels = labels(data.lang);
    }, false);
  for (const k of ['name', 'role', 'bio', 'email', 'skills']) input(panel, data, k);
  upload(panel, data);
}
function projects() {
  el('h2', panel, tools[2]);
  const add = act(
    panel,
    t('+ Add project', '+ Adicionar projeto'),
    () =>
      change(() => {
        data.projects.unshift({ title: '', description: '', url: '', image: '' });
      }),
    'outline',
  );
  add.disabled = data.projects.length >= 12;
  let source;
  data.projects.forEach((p, i) => {
    const box = el('fieldset', panel);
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
        data.projects.splice(b, 0, data.projects.splice(a, 1)[0]);
      });
    }
    for (const delta of [-1, 1]) {
      const b = act(row, delta < 0 ? '↑' : '↓', () => move(i, i + delta), 'outline');
      b.disabled = !data.projects[i + delta];
      b.setAttribute(
        'aria-label',
        delta < 0 ? t('Move up', 'Mover para cima') : t('Move down', 'Mover para baixo'),
      );
    }
    act(row, t('Remove', 'Remover'), () => change(() => data.projects.splice(i, 1)));
    for (const k of ['title', 'description', 'url']) input(box, p, k);
    upload(box, p);
  });
}
function draw() {
  const y = panel.scrollTop;
  panel.replaceChildren();
  for (const [i, b] of [...$('tabs').children].entries())
    b.setAttribute('aria-pressed', String(i === tab));
  [designs, profile, projects][tab]();
  panel.scrollTop = y;
}
tools.forEach((name, i) =>
  act($('tabs'), name, () => {
    tab = i;
    draw();
    panel.scrollTop = 0;
    frame.contentDocument?.getElementById(i === 2 ? 'projects' : 'home')?.scrollIntoView();
  }),
);
let device = window.innerWidth <= 780 ? '390px' : '100%';
function resizePreview() {
  const box = frame.parentElement;
  const css = getComputedStyle(box);
  const available = box.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
  const width = device === '100%' ? Math.max(1000, available) : parseInt(device);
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
full.textContent = t('Expand ↗', 'Ampliar ↗');
full.onclick = () => {
  full.textContent = document.body.classList.toggle('wide')
    ? t('← Edit', '← Editar')
    : t('Expand ↗', 'Ampliar ↗');
};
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
files.textContent = t('Files', 'Arquivos');
files.onclick = () => {
  open(t('Local draft', 'Rascunho local'));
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
        'Compare with the live version. Loading it replaces the draft and can be undone.',
        'Compare com o site. Carregar a versão publicada substitui o rascunho e pode ser desfeito.',
      ),
    );
    const preview = el('iframe', sheet);
    preview.setAttribute('sandbox', '');
    preview.title = t('Published version', 'Versão publicada');
    preview.style.width = '100%';
    preview.srcdoc = renderSite(published);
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
  if (published)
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
    const next = normalize(JSON.parse(await file.text()));
    dialog.close();
    change(() => {
      data = next;
    });
  } catch (err) {
    alert(err.message);
  }
};
const publish = $('publish');
publish.textContent = t('Publish ↗', 'Publicar ↗');
publish.onclick = () =>
  validated((d) => {
    open(t('Publish a page', 'Publicar uma página'));
    if (cloud) {
      el(
        'p',
        sheet,
        t(
          'This makes the visible profile, email, images and projects public. Draft changes stay private until you publish again.',
          'Seu perfil, e-mail, imagens e projetos visíveis ficarão públicos. As próximas edições continuam privadas até você publicar de novo.',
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
            if (sending || !cloudReady || conflict || dirty) throw Error('busy');
            if (needsUpload || !remoteTag) await pushDraft(true);
            if (needsUpload || !remoteTag || conflict || dirty || !cloudReady) throw Error('busy');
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
      send.disabled = conflict || !cloudReady || sending;
    }
    el(
      'p',
      sheet,
      t(
        'Review your public email and images. The basic ZIP contains only the visible page.',
        'Confira seu e-mail público e as imagens. O ZIP básico inclui só a página visível.',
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
      const [hash, local] = await Promise.all([fingerprint(incoming), fingerprint(data)]);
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
        past = [];
        future = [];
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
    setTimeout(() => pullDraft(), 200);
  }
}
function scheduleCloud() {
  clearTimeout(cloudTimer);
  if (needsUpload && !conflict) cloudTimer = setTimeout(() => pushDraft(), 5000);
}
async function pullDraft(initial = false) {
  if (sending || dirty || dialog.open || document.hidden || conflict) return;
  sending = true;
  const id = rev;
  try {
    const remote = await studioRequest('read', cloudReady ? remoteTag : null);
    if (id !== rev || dirty || dialog.open) return;
    if (remote.unchanged) {
      if (needsUpload) scheduleCloud();
      return;
    }
    const fresh = remote.data ? normalize(remote.data) : null;
    const [hash, local] = await Promise.all([fingerprint(fresh), fingerprint(data)]);
    if (id !== rev || dirty || dialog.open) return;
    remoteTag = remote.revision;
    cloudReady = true;
    published = fresh;
    if (!fresh) {
      if (!needsUpload && !hasDraft)
        status(t('Connected · New draft', 'Conectado · Novo rascunho'));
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
      needsUpload = true;
      scheduleCloud();
      return;
    }
    base = hash;
    needsUpload = false;
    if (action === 'pull') {
      data = snapshot(fresh);
      past = [];
      future = [];
      group = null;
      if (!initial) {
        buttons();
        draw();
        paint();
      }
    }
    if (hasDraft && lastBase() !== base) await save(data, base);
    status(t('Synced · Vercel', 'Sincronizado · Vercel'));
  } catch (e) {
    cloudError(e);
  } finally {
    sending = false;
    if (needsUpload && id !== rev) scheduleCloud();
  }
}
async function pushDraft(force = false) {
  if (sending || conflict || dirty || (!force && !needsUpload)) return;
  if (!cloudReady) {
    await pullDraft();
    return;
  }
  sending = true;
  const id = rev;
  try {
    const current = normalize(data);
    status(t('Syncing…', 'Sincronizando…'));
    const result = await studioRequest('save', remoteTag, current);
    if (!result.revision) throw Error('missing revision');
    remoteTag = result.revision;
    published = current;
    base = await fingerprint(current);
    if (id === rev) {
      needsUpload = false;
      queue = queue.catch(() => {}).then(() => save(current, base));
      await queue;
      hasDraft = true;
      if (id === rev) status(t('Synced · Vercel', 'Sincronizado · Vercel'));
    }
  } catch (e) {
    cloudError(e);
  } finally {
    sending = false;
    if (id !== rev) scheduleCloud();
  }
}
if (cloud) {
  const refresh = () => {
    if (!document.hidden && navigator.onLine && !dialog.open && !needsUpload) pullDraft();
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
  $('files').before(manual);
}
