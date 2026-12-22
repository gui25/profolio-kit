import { sourceLocale } from '../translation/source.ts';
import { openTranslations, automatic, setAutomatic } from './translations.tsx';
import { t, initialLanguage, localizeLibrary } from './language.ts';
localizeLibrary();
import type { DocumentEntry, Kind } from '../../src/publishing/content.ts';
import type { Library, RecordVersion } from '../store.ts';
import { mountLabs } from '../../src/ui/labs.ts';
import { api, control, get, message, symbol, type Glyph } from './dom.ts';
import { blocks, fit } from './blocks.ts';

const input = (name: string) => get<HTMLInputElement>('#' + name);
const btn = (name: string) => get<HTMLButtonElement>('#' + name);
const dialog = (name: string) => get<HTMLDialogElement>('#' + name);
const form = get<HTMLFormElement>('#entry');
const title = get<HTMLTextAreaElement>('#title');
const description = get<HTMLTextAreaElement>('#description');
const library = get('#library');
const editor = get('#workbench');
const catalog = get('#catalog');
const lang = get<HTMLSelectElement>('#locale');
const cover = get<HTMLImageElement>('#cover-thumb');
const statuses = { draft: t.draft, published: t.ready, sample: t.sample };
const hints = {
  draft: t.draftHint,
  published: t.readyHint,
  sample: t.sampleHint,
};
const state = {
  items: [] as Library['entries'],
  deleted: [] as Library['deleted'],
  filter: 'all',
  dirty: false,
  busy: false,
  kind: 'blog' as Kind,
  original: null as RecordVersion | null,
  autoSlug: true,
};
const textFields = [
  'date',
  'cover',
  'slug',
  'url',
  'repository',
  'status',
  'seoTitle',
  'seoDescription',
] as const;
const ref = (record: RecordVersion) => ({
  kind: record.entry.kind,
  locale: record.entry.locale,
  slug: record.entry.slug,
  version: record.version,
});
function dateNow() {
  const date = new Date();
  return new Date(date.valueOf() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
function slugify(value: string) {
  return value
    .normalize('NFKD')
    .replace(/\p{Mark}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 90)
    .replace(/^-|-$/g, '');
}
function showStatus() {
  get('#state-hint').textContent = hints[input('status').value as DocumentEntry['status']];
}
function dirty(value = true) {
  state.dirty = value;
  get('#dirty').textContent = value ? t.dirty : state.original ? t.saved : '';
}
function upload(callback: (url: string) => void) {
  const picker = input('upload');
  picker.value = '';
  picker.onchange = async () => {
    const file = picker.files?.[0];
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      message(t.uploadHint);
      return;
    }
    try {
      const { url } = await api<{ url: string }>('image', file);
      callback(url);
    } catch (error) {
      message(error);
    }
  };
  picker.click();
}
const body = blocks(() => dirty(), upload);
function coverPreview() {
  const url = input('cover').value.trim();
  const valid = /^(?:https:\/\/|\/(?:portfolio|media|covers)\/)/i.test(url);
  cover.hidden = !valid;
  if (valid) cover.src = url;
  else cover.removeAttribute('src');
  get('#cover-hint').textContent = valid ? t.replaceCover : t.cover;
}
function ask(question: string, reason: string, action: string) {
  const modal = dialog('confirm');
  get('#question').textContent = question;
  get('#reason').textContent = reason;
  btn('confirm-action').textContent = action;
  modal.returnValue = '';
  modal.showModal();
  return new Promise<boolean>((resolve) =>
    modal.addEventListener('close', () => resolve(modal.returnValue === 'ok'), { once: true }),
  );
}
function canLeave() {
  return !state.dirty || ask(t.discardTitle, t.discardBody, t.discard);
}
function mode(edit: boolean) {
  library.hidden = get('#browse-actions').hidden = edit;
  editor.hidden = get('#edit-actions').hidden = !edit;
  const name = edit ? (state.kind === 'blog' ? t.article : t.project) : t.library;
  document.title = 'Profolio Studio · ' + name;
  get('#page-name').textContent = name;
  window.scrollTo(0, 0);
}
function read(): DocumentEntry {
  return {
    kind: state.kind,
    locale: lang.value,
    slug: input('slug').value.trim(),
    title: title.value.trim(),
    description: description.value.trim(),
    date: input('date').value,
    tags: input('tags')
      .value.split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    cover: input('cover').value.trim(),
    url: input('url').value.trim(),
    repository: input('repository').value.trim(),
    status: input('status').value as DocumentEntry['status'],
    body: body.value(),
    seoTitle: input('seoTitle').value.trim(),
    seoDescription: input('seoDescription').value.trim(),
  };
}
/** Body direction follows the translation. Keep Studio controls in the UI locale. */
function syncWritingLanguage() {
  get('#translation-choice').hidden = lang.value !== sourceLocale;
  input('translate-on-save').checked = automatic();
  const id = lang.value;
  const direction = ['ar', 'he', 'fa'].includes(id) ? 'rtl' : 'ltr';
  for (const field of [
    title,
    description,
    get('#blocks'),
    input('seoTitle'),
    get('#seoDescription'),
    get('#raw'),
  ]) {
    field.lang = id;
    field.dir = direction;
  }
  for (const key of ['slug', 'cover', 'url', 'repository']) input(key).dir = 'ltr';
  input('tags').dir = 'auto';
  fit(title);
  fit(description);
}
lang.addEventListener('change', syncWritingLanguage);

async function open(kind: Kind, record?: RecordVersion, duplicate = false) {
  if (state.busy || !(await canLeave())) return;
  dialog('new-dialog').close();
  const doc = record?.entry;
  state.kind = kind;
  state.original = duplicate ? null : (record ?? null);
  form.reset();
  mode(true);
  get('#kind-name').textContent = kind === 'blog' ? t.article : t.project;
  get('#links').hidden = kind !== 'portfolio';
  input('slug').placeholder = kind === 'blog' ? 'article' : 'project';
  get('#existing-actions').hidden = !state.original;
  state.autoSlug = !record;
  title.value = (doc?.title ?? '') + (duplicate ? ' · ' + t.copy : '');
  description.value = doc?.description ?? '';
  lang.value = doc?.locale ?? sourceLocale;
  syncWritingLanguage();
  for (const name of textFields) input(name).value = doc?.[name] ?? '';
  input('tags').value = doc?.tags.join(', ') ?? '';
  if (!doc || duplicate) {
    input('status').value = 'draft';
    input('date').value = dateNow();
    if (duplicate) {
      input('seoTitle').value = '';
      input('seoDescription').value = '';
    }
    if (doc) input('slug').value = slugify(doc.slug.slice(0, 85) + '-copy');
  }
  showStatus();
  coverPreview();
  fit(title);
  fit(description);
  dirty(duplicate);
  title.focus({ preventScroll: true });
  await body.load(doc?.body ?? '');
}
function element(name: string, text: string, style = '') {
  const node = document.createElement(name);
  node.textContent = text;
  if (style) node.className = style;
  return node;
}
async function restore(id: string) {
  await api('restore', { id });
  await refresh();
  message(t.restored);
}
async function remove(record: RecordVersion) {
  if (!(await ask(t.confirmDelete, '“' + record.entry.title + '” ' + t.deleteHint, t.trash)))
    return;
  await api('remove', ref(record));
  dirty(false);
  await home();
  message(t.deleted);
}
function draw() {
  catalog.replaceChildren();
  const filter = state.filter;
  const search = input('search').value.trim().toLowerCase();
  const trash = filter === 'trash';
  const docs = trash ? state.deleted : state.items;
  const selected = get<HTMLSelectElement>('#filter-language').value;
  const families = new Set(
    state.items
      .filter((r) => r.entry.locale === sourceLocale)
      .map((r) => r.entry.kind + '/' + r.entry.slug),
  );
  for (const item of docs) {
    const doc = item.entry;
    if (selected && doc.locale !== selected) continue;
    if (
      !selected &&
      !search &&
      !trash &&
      filter !== 'draft' &&
      doc.locale !== sourceLocale &&
      families.has(doc.kind + '/' + doc.slug)
    )
      continue;
    if (
      !(
        trash ||
        filter === 'all' ||
        doc.kind === filter ||
        (filter === 'draft' && doc.status === 'draft')
      )
    )
      continue;
    if (![doc.title, doc.slug, ...doc.tags].join(' ').toLowerCase().includes(search)) continue;
    const shell = element('article', '', 'item');
    const main = document.createElement('button');
    const art = element('span', '', 'card-art');
    if (doc.cover) {
      const img = new Image();
      img.alt = '';
      img.src = doc.cover;
      art.append(img);
    } else art.textContent = 'P.';
    const label = element('span', '', 'details');
    const meta = element('span', '', 'meta');
    const type = element('span', doc.kind === 'blog' ? t.blog : t.portfolio);
    const date = new Date(doc.date + 'T12:00:00').toLocaleDateString(initialLanguage, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
    meta.append(type, element('time', date));
    label.append(
      meta,
      element('strong', doc.title),
      element('span', doc.description || t.noDescription, 'excerpt'),
    );
    main.append(art, label);
    const foot = element('div', '', 'item-foot');
    foot.append(
      element('span', statuses[doc.status], 'badge ' + doc.status),
      element('span', doc.locale, 'locale'),
      element('span', '', 'grow'),
    );
    if ('id' in item) {
      main.setAttribute('aria-label', t.restore + ' ' + doc.title + ' · ' + t.trash);
      main.addEventListener('click', () => void restore(item.id));
      const undo = control('restore', t.restore + ' ' + doc.title, () => void restore(item.id));
      undo.append(t.restore);
      foot.append(undo);
    } else {
      main.addEventListener('click', () => void open(doc.kind, item));
      foot.append(
        control('edit', t.edit + ' ' + doc.title, () => void open(doc.kind, item)),
        control('duplicate', t.copy + ' ' + doc.title, () => void open(doc.kind, item, true)),
        control('trash', t.delete + ' ' + doc.title, () => void remove(item)),
      );
    }
    shell.append(main, foot);
    catalog.append(shell);
  }
  if (!catalog.childElementCount)
    catalog.append(element('p', search ? t.empty : trash ? t.trashEmpty : t.noPages, 'empty'));
}
async function refresh() {
  const data = await api<Library & { languages: [string, string][] }>('list');
  state.items = data.entries;
  state.deleted = data.deleted;
  const filter = get<HTMLSelectElement>('#filter-language');
  const previous = filter.value;
  filter.replaceChildren(
    new Option(t.language + ' · ' + t.auto, ''),
    ...data.languages.map(([id, name]) => new Option(name, id)),
  );
  filter.value = previous;
  filter.onchange = draw;
  lang.replaceChildren(...data.languages.map(([id, name]) => new Option(name, id)));
  draw();
}
async function home() {
  if (state.busy || !(await canLeave())) return;
  dirty(false);
  mode(false);
  await refresh();
}
async function save() {
  if (state.busy || editor.hidden || !form.reportValidity()) return;
  state.busy = true;
  const submitted = read();
  btn('save').disabled = true;
  try {
    const result = await api<RecordVersion>('save', {
      entry: submitted,
      original: state.original ? ref(state.original) : null,
    });
    state.original = result;
    state.autoSlug = false;
    get('#existing-actions').hidden = false;
    dirty(JSON.stringify(submitted) !== JSON.stringify(read()));
    message(
      t.saved +
        ' · content/' +
        result.entry.kind +
        '/' +
        result.entry.locale +
        '/' +
        result.entry.slug +
        '.mdx',
    );
    if (submitted.locale === sourceLocale && !state.dirty && automatic())
      void showTranslations(true);
  } catch (error) {
    message(error);
  } finally {
    state.busy = false;
    btn('save').disabled = false;
  }
}

const frame = get<HTMLIFrameElement>('#preview iframe');
let preview: { page: string; card: string; css: string };
let isCard = false;
let light = false;
function renderPreview() {
  btn('preview-page').setAttribute('aria-pressed', String(!isCard));
  btn('preview-card').setAttribute('aria-pressed', String(isCard));
  const singleBlog = isCard && state.kind === 'blog';
  const style = singleBlog ? 'max-width:390px;margin:3rem auto;' : '';
  frame.onload = () => {
    const doc = frame.contentDocument!;
    doc
      .querySelectorAll('a')
      .forEach((a) => a.addEventListener('click', (event) => event.preventDefault()));
    mountLabs(doc);
  };
  frame.srcdoc = `<!doctype html><html lang="${lang.value}" dir="${['ar', 'fa', 'he'].includes(lang.value) ? 'rtl' : 'ltr'}" data-theme="${light ? 'light' : 'dark'}"><head>
 <link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/reader.css"><style>${preview.css ?? ''}</style></head><body>
 <main class="${isCard ? 'wrap section' : ''}" style="${style}">${isCard ? preview.card : preview.page}</main></body></html>`;
}
async function showPreview() {
  const doc = read();
  doc.title ||= t.untitled;
  doc.date ||= dateNow();
  doc.slug ||= 'preview';
  try {
    preview = await api('preview', doc);
    isCard = false;
    renderPreview();
    dialog('preview').showModal();
  } catch (error) {
    message(error);
  }
}

for (const el of document.querySelectorAll<HTMLElement>('[data-icon]'))
  el.innerHTML = symbol(el.dataset.icon as Glyph);
for (const button of document.querySelectorAll<HTMLElement>('[data-close]'))
  button.onclick = () => button.closest('dialog')?.close();
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-kind]')) {
  button.onclick = () => {
    state.filter = button.dataset.kind!;
    document
      .querySelectorAll('[data-kind]')
      .forEach((other) => other.setAttribute('aria-pressed', String(other === button)));
    draw();
  };
}
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-view]')) {
  button.onclick = () => {
    catalog.classList.toggle('rows', button.dataset.view === 'rows');
    document
      .querySelectorAll('[data-view]')
      .forEach((other) => other.setAttribute('aria-pressed', String(other === button)));
  };
}
btn('home').onclick = btn('leave').onclick = () => void home();
btn('add').onclick = () => dialog('new-dialog').showModal();
btn('new-blog').onclick = () => void open('blog');
btn('new-project').onclick = () => void open('portfolio');
async function showTranslations(auto = false) {
  const original = state.original;
  if (!original || state.dirty) {
    message(t.saveFirst);
    return;
  }
  const { kind, slug, locale } = original.entry;
  await openTranslations({
    ui: initialLanguage,
    active: locale,
    scope: { kind, slug },
    auto,
    expected: locale === sourceLocale ? original.version : undefined,
    async sync() {
      const library = await api<Library>('list');
      state.items = library.entries;
      const current = state.items.find(
        (r) => r.entry.kind === kind && r.entry.slug === slug && r.entry.locale === locale,
      );
      if (current && state.original?.version !== current.version && !state.dirty)
        await open(kind, current);
    },
    async edit(id) {
      const library = await api<Library>('list');
      const item = library.entries.find(
        (r) => r.entry.kind === kind && r.entry.slug === slug && r.entry.locale === id,
      );
      if (item) await open(kind, item);
      else {
        const template =
          library.entries.find(
            (r) =>
              r.entry.kind === kind && r.entry.slug === slug && r.entry.locale === sourceLocale,
          ) ?? original;
        await open(kind, template, true);
        lang.value = id;
        input('slug').value = slug;
        input('date').value = template.entry.date;
        title.value = template.entry.title;
        syncWritingLanguage();
        title.focus();
      }
    },
  });
  input('translate-on-save').checked = automatic();
}
input('translate-on-save').onchange = () => setAutomatic(input('translate-on-save').checked);
btn('translations').onclick = () => void showTranslations();
btn('save').onclick = () => void save();
btn('remove').onclick = () => void remove(state.original!);
btn('duplicate').onclick = () => void open(state.kind, state.original!, true);
btn('choose-cover').onclick = () =>
  upload((url) => {
    input('cover').value = url;
    coverPreview();
    dirty();
  });
btn('show-preview').onclick = () => void showPreview();
btn('preview-card').onclick = () => {
  isCard = true;
  renderPreview();
};
btn('preview-page').onclick = () => {
  isCard = false;
  renderPreview();
};
btn('theme').onclick = () => {
  light = !light;
  renderPreview();
};
btn('mobile-preview').onclick = () => {
  const active = frame.classList.toggle('mobile');
  btn('mobile-preview').setAttribute('aria-pressed', String(active));
};
btn('site').onclick = async () => {
  if (document.documentElement.hasAttribute('data-cloud')) {
    document.dispatchEvent(new Event('studio:review'));
    return;
  }
  const trigger = btn('site');
  trigger.disabled = true;
  message(t.building);
  try {
    await api('build');
    location.assign('/' + initialLanguage + '/');
  } finally {
    trigger.disabled = false;
  }
};
input('cover').oninput = coverPreview;
input('search').oninput = draw;
input('status').onchange = showStatus;
input('slug').oninput = () => {
  state.autoSlug = false;
};
title.oninput = () => {
  if (state.autoSlug) input('slug').value = slugify(title.value);
  fit(title);
};
title.onkeydown = (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    description.focus();
  }
};
description.oninput = () => fit(description);
form.oninput = (event) => {
  if (event.target !== input('translate-on-save')) dirty();
};
window.addEventListener('resize', () => {
  if (!editor.hidden) {
    fit(title);
    fit(description);
  }
});
form.onsubmit = (event) => {
  event.preventDefault();
  void save();
};
window.addEventListener('unhandledrejection', (event) => {
  message(event.reason);
  event.preventDefault();
});
window.addEventListener('beforeunload', (event) => {
  if (state.dirty) {
    event.preventDefault();
    event.returnValue = true;
  }
});
window.addEventListener('keydown', (event) => {
  if (
    (event.metaKey || event.ctrlKey) &&
    event.key.toLowerCase() === 's' &&
    !editor.hidden &&
    !document.querySelector('dialog[open]')
  ) {
    event.preventDefault();
    void save();
  }
});
window.addEventListener('pageshow', (event) => {
  if (event.persisted && editor.hidden) void refresh();
});
void refresh();
