import {
  parse,
  previewNode,
  readPreview,
  mountPreview,
  previewTypes,
  previewTemplates,
  paragraph,
  renderNode,
  renderBody,
  joinBlocks,
  safeTarget,
  mountLabs,
} from './rich.js';
import { readImage, audioLimits } from './state.js';
import { audioDefaults } from './native.js';

export function audioFields(parent, t, values, onInput, includeTitle = false) {
  const fields = el(parent, 'div', 'audio-fields');
  const inputs = {};
  for (const [key, label] of [
    ['caption', t('Label above the title', 'Texto acima do título')],
    ...(includeTitle ? [['title', t('Title', 'Título')]] : []),
    ['address', t('Player header', 'Cabeçalho do player')],
    ['artist', t('Artist', 'Artista')],
    ...[1, 2, 3].map((i) => ['track' + i, t('Track ', 'Faixa ') + i]),
  ]) {
    const input = el(el(fields, 'label', '', label), 'input');
    input.type = 'text';
    input.maxLength = audioLimits[key];
    input.value = values[key] || '';
    input.dataset.audioField = key;
    input.oninput = () => onInput?.(key, input.value, input);
    inputs[key] = input;
  }
  return {
    fields,
    inputs,
    read: () =>
      Object.fromEntries(Object.entries(inputs).map(([key, input]) => [key, input.value.trim()])),
  };
}

function el(parent, tag, css = '', text) {
  const node = parent.ownerDocument.createElement(tag);
  node.className = css;
  if (text != null) node.textContent = text;
  parent.append(node);
  return node;
}
function btn(parent, label, action, css = '', symbol = label) {
  const button = el(parent, 'button', css, symbol);
  button.type = 'button';
  button.title = label;
  button.setAttribute('aria-label', label);
  button.onclick = action;
  return button;
}
const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const cell = () => ({ type: 'tableCell', children: [] });
const row = (n = 2) => ({ type: 'tableRow', children: Array.from({ length: n }, cell) });
function make(kind) {
  if (kind === 'text') return paragraph();
  if (/^h[23]$/.test(kind)) return { type: 'heading', depth: Number(kind[1]), children: [] };
  if (kind === 'quote') return { type: 'blockquote', children: [paragraph()] };
  if (['bullet', 'ordered', 'task'].includes(kind))
    return {
      type: 'list',
      ordered: kind === 'ordered',
      start: kind === 'ordered' ? 1 : null,
      spread: false,
      children: [
        {
          type: 'listItem',
          checked: kind === 'task' ? false : null,
          spread: false,
          children: [paragraph()],
        },
      ],
    };
  if (kind === 'rule') return { type: 'thematicBreak' };
  if (kind === 'table')
    return { type: 'table', align: [null, null], children: [row(), row(), row()] };
  if (kind === 'image')
    return { type: 'paragraph', children: [{ type: 'image', alt: '', url: '' }] };
  if (kind === 'code') return { type: 'code', lang: '', value: '' };
  return {
    type: 'mdxJsxFlowElement',
    name: kind,
    attributes: [],
    children: kind === 'Callout' ? [paragraph()] : [],
  };
}
// Read only supported inline formatting. Never save browser-generated HTML.
function inline(root) {
  const children = [];
  for (const child of root.childNodes) {
    if (child.nodeType === 3) {
      if (child.data) children.push({ type: 'text', value: child.data.replace(/\u00a0/g, ' ') });
      continue;
    }
    const tag = child.localName;
    if (!child.textContent && !['br', 'img'].includes(tag) && !child.querySelector('img')) continue;
    const type = {
      b: 'strong',
      strong: 'strong',
      em: 'emphasis',
      i: 'emphasis',
      strike: 'delete',
      s: 'delete',
      del: 'delete',
    }[tag];
    if (tag === 'br') {
      if (child.nextSibling) children.push({ type: 'break' });
    } else if (tag === 'code') children.push({ type: 'inlineCode', value: child.textContent });
    else if (tag === 'img')
      children.push({ type: 'image', url: child.dataset.path, alt: child.alt });
    else if (tag === 'a' && safeTarget(child.getAttribute('href')))
      children.push({ type: 'link', url: child.getAttribute('href'), children: inline(child) });
    else if (type) children.push({ type, children: inline(child) });
    else children.push(...inline(child));
  }
  return children;
}
function caret(field, end = false) {
  if (!field) return;
  field.focus({ preventScroll: true });
  if (field.isContentEditable) {
    const range = field.ownerDocument.createRange();
    range.selectNodeContents(field);
    range.collapse(!end);
    const selection = field.ownerDocument.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }
  field.scrollIntoView({ block: 'nearest' });
}

// The editor owns the controls. The original document supplies the entire page,
// including its responsive layout, typography, theme and optional workshop.
export async function compose(options) {
  const { t, loadPage, onClose, origin, lang, kind, theme, setPreviewTheme } = options;
  if (document.getElementById('composer')) return;
  const modal = el(document.body, 'dialog', 'composer');
  modal.id = 'composer';
  modal.setAttribute('aria-label', t('Edit content', 'Editar conteúdo'));
  modal.dataset.theme = theme;
  const waiting = el(modal, 'div', 'doc-loading');
  const message = el(waiting, 'span', '', t('Opening page…', 'Abrindo página…'));
  message.setAttribute('role', 'status');
  btn(waiting, t('Back', 'Voltar'), () => modal.close());
  const iframe = el(modal, 'iframe', 'doc-surface');
  iframe.title = t('Page content', 'Conteúdo da página');
  iframe.setAttribute('sandbox', 'allow-same-origin');
  iframe.hidden = true;
  modal.onclose = () => {
    modal.remove();
    onClose();
  };
  modal.showModal();
  let source;
  try {
    source = await loadPage();
  } catch {
    // A cached catalog can still be edited when a particular route is offline.
    source = document.implementation.createHTMLDocument();
    source.documentElement.lang = lang;
    source.documentElement.dir = ['ar', 'fa', 'he'].includes(lang) ? 'rtl' : 'ltr';
    for (const path of ['/style.css', '/reader.css', '/live.css']) {
      const link = el(source.head, 'link');
      link.rel = 'stylesheet';
      link.href = origin + path;
    }
    const article = el(source.body, 'article', 'reading wrap');
    const head = el(article, 'div', 'measure');
    el(head, 'div', 'section-link', kind);
    el(head, 'h1').id = 'entry-title';
    el(head, 'p', 'deck');
    el(article, 'div', 'prose measure');
  }
  if (!modal.open) return;
  const style = el(source.head, 'link');
  style.rel = 'stylesheet';
  style.href = new URL('./composer.css', import.meta.url).href;
  source.documentElement.dataset.editing = 'true';
  setPreviewTheme(source, theme);
  // Nested workshop previews inherit the same script restrictions.
  for (const node of source.querySelectorAll('iframe')) {
    node.removeAttribute('src');
    node.removeAttribute('srcdoc');
    node.setAttribute('sandbox', 'allow-same-origin');
  }
  iframe.onload = () => {
    if (!modal.open) return;
    iframe.onload = null;
    const doc = iframe.contentDocument;
    if (!doc?.querySelector('.prose')) {
      message.textContent = t('Page unavailable.', 'Página indisponível.');
      return;
    }
    waiting.remove();
    iframe.hidden = false;
    const win = iframe.contentWindow;
    const root = doc.documentElement;
    const toggle = doc.querySelector('.theme-button');
    toggle?.addEventListener('click', () => {
      modal.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light';
      setPreviewTheme(doc, modal.dataset.theme);
    });
    for (const button of doc.querySelectorAll('[data-dialog]'))
      button.addEventListener('click', () =>
        doc.getElementById(button.dataset.dialog)?.showModal(),
      );
    for (const box of doc.querySelectorAll('dialog')) {
      box
        .querySelectorAll('form[method=dialog] button')
        .forEach((button) => (button.onclick = () => box.close()));
      box.onclick = (e) => {
        if (e.target === box) box.close();
      };
    }
    doc.addEventListener('click', (e) => {
      const link = e.target.closest('a');
      if (!link) return;
      e.preventDefault();
      if (link.closest('.prose') && !root.classList.contains('reading-doc')) return;
      if (link.hash && link.getAttribute('href')?.startsWith('#')) {
        doc.getElementById(link.hash.slice(1))?.scrollIntoView();
      } else if (link.matches('.section-link,.list-back,.brand,.live-article > a:first-child')) {
        modal.close();
      } else {
        const href = link.getAttribute('href');
        if (href && safeTarget(href))
          window.open(new URL(href, origin).href, '_blank', 'noopener,noreferrer');
      }
    });
    const header = doc.querySelector('header');
    if (header) {
      const meter = el(header, 'div', 'reading-progress');
      const progress = () => {
        const bottom =
          doc.querySelector('.prose').getBoundingClientRect().bottom +
          win.scrollY -
          win.innerHeight;
        meter.style.transform = 'scaleX(' + Math.min(1, win.scrollY / Math.max(bottom, 1)) + ')';
      };
      win.addEventListener('scroll', progress, { passive: true });
    }
    editPage(modal, doc, options);
  };
  iframe.srcdoc = '<!doctype html>' + source.documentElement.outerHTML;
}

function editPage(
  modal,
  doc,
  { previewOnly = false, entry, origin, t, canAttach, onEdit, onClose },
) {
  const win = doc.defaultView;
  const root = doc.documentElement;
  let blocks = parse(entry.body || '', !entry.mdx);
  let media = { ...entry.media };
  let preview = previewOnly,
    active,
    drag,
    menuAnchor,
    selected = 0,
    group;
  const undo = [],
    redo = [];
  const top = el(doc.body, 'div', 'doc-dock');
  top.setAttribute('role', 'group');
  top.setAttribute('aria-label', t('Editor', 'Editor'));
  const tools = el(top, 'div', 'doc-tools');
  const view = btn(
    top,
    t('Preview', 'Prévia'),
    () => {
      // Keep the current passage in view, including when editing far down the page.
      const y = win.scrollY;
      preview = !preview;
      draw();
      win.scrollTo({ top: y, behavior: 'instant' });
    },
    'doc-view',
  );
  btn(top, previewOnly ? t('Back', 'Voltar') : t('Done', 'Concluir'), () => modal.close(), 'main');
  const add = btn(
    tools,
    t('Insert block', 'Inserir bloco'),
    () => menuAt(active || blocks.at(-1), add),
    'doc-insert',
    '＋',
  );
  btn(
    tools,
    t('Insert code', 'Inserir código'),
    () => insert(active || blocks.at(-1), 'code'),
    'doc-code-shortcut',
    '</>',
  );
  const format = (command, label, symbol) => {
    const button = btn(
      tools,
      label,
      () => {
        const sel = doc.getSelection();
        const field =
          sel.anchorNode?.parentElement?.closest('[contenteditable]') || doc.activeElement;
        if (!field?.isContentEditable || !paper.contains(field)) return;
        let url;
        if (command === 'createLink') {
          url = prompt(t('Paste an HTTPS link', 'Cole um link HTTPS'), 'https://');
          if (!url) return;
          if (!safeTarget(url)) {
            warn(t('Check the link.', 'Confira o link.'));
            return;
          }
        }
        doc.execCommand(command, false, url);
      },
      'doc-' + command,
      symbol,
    );
    button.onmousedown = (e) => e.preventDefault();
    if (command !== 'createLink') {
      doc.addEventListener('selectionchange', () => {
        button.setAttribute(
          'aria-pressed',
          String(paper.contains(doc.activeElement) && doc.queryCommandState(command)),
        );
      });
    }
  };
  format('bold', t('Bold', 'Negrito'), 'B');
  format('italic', t('Italic', 'Itálico'), 'I');
  format('createLink', t('Link', 'Link'), '↗');
  const back = btn(tools, t('Undo', 'Desfazer'), () => travel(undo, redo), 'doc-undo', '↶');
  const next = btn(tools, t('Redo', 'Refazer'), () => travel(redo, undo), 'doc-redo', '↷');
  const drawIcon = (button, path) => {
    button.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + path + '"/></svg>';
  };
  drawIcon(
    tools.querySelector('.doc-createLink'),
    'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71 M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71',
  );
  drawIcon(back, 'M9 4 4 9l5 5M4 9h10a6 6 0 0 1 0 12h-2');
  drawIcon(next, 'M15 4 20 9l-5 5M20 9H10a6 6 0 0 0 0 12h2');
  const jump = btn(
    tools,
    t('Edit text', 'Editar texto'),
    () => {
      const first = paper.querySelector('[contenteditable], textarea');
      first?.focus({ preventScroll: true });
      (first || paper).scrollIntoView({ block: 'start', behavior: 'instant' });
    },
    'doc-jump',
    t('Edit text ↓', 'Editar texto ↓'),
  );
  el(
    tools,
    'small',
    'doc-tip',
    t('Type / on a new line to insert a block', 'Digite / em uma nova linha para inserir um bloco'),
  );
  const saved = el(tools, 'small', 'doc-status');
  const status = document.getElementById('status');
  function syncStatus() {
    saved.textContent = status.textContent;
    saved.toggleAttribute('data-error', status.hasAttribute('data-error'));
  }
  const observer = new MutationObserver(syncStatus);
  observer.observe(status, { childList: true, attributes: true, subtree: true });
  syncStatus();
  const notice = el(doc.body, 'div', 'doc-warn');
  notice.setAttribute('role', 'alert');
  function warn(text) {
    notice.textContent = text;
  }
  const paper = doc.querySelector('.prose');
  paper.classList.add('blocks');
  function locateText() {
    const first = paper.querySelector('[contenteditable],textarea');
    const below = !!first && first.getBoundingClientRect().top > win.innerHeight - 100;
    jump.hidden = !below;
    tools.classList.toggle('before-content', below);
  }
  const layout = new ResizeObserver(locateText);
  layout.observe(doc.body);
  win.addEventListener('scroll', locateText, { passive: true });
  win.addEventListener('resize', locateText);
  const page = paper.parentElement;
  const title = page.querySelector('#entry-title, #list-title');
  title.classList.add('doc-title');
  title.textContent = entry.title;
  const description = page.querySelector('.deck') || doc.createElement('p');
  if (!description.parentElement) {
    description.className = 'deck';
    title.after(description);
  }
  description.textContent = entry.description || '';
  title.dataset.placeholder = t('Untitled', 'Sem título');
  description.dataset.placeholder = t('Add a summary', 'Escreva um resumo');
  title.setAttribute('aria-label', t('Page title', 'Título da página'));
  description.setAttribute('aria-label', t('Summary', 'Resumo'));
  title.dir = description.dir = 'auto';
  const append = btn(
    page,
    t('Add a block', 'Adicionar bloco'),
    () => menuAt(blocks.at(-1), append),
    'doc-append',
    t('＋  Add a block', '＋  Adicionar bloco'),
  );
  paper.after(append);
  const pop = el(doc.body, 'div', 'doc-menu');
  pop.hidden = true;
  pop.id = 'block-menu';
  pop.setAttribute('role', 'group');
  const choices = [
    ['text', 'T', t('Text', 'Texto'), 'paragraph parágrafo'],
    ['h2', 'H2', t('Heading', 'Título'), 'section seção'],
    ['h3', 'H3', t('Subheading', 'Subtítulo'), 'heading'],
    [
      'LivePreview',
      '◫',
      t('Live preview', 'Prévia ao vivo'),
      'demo exemplo interativo workshop live preview',
    ],
    [
      'WebAudio',
      '♫',
      t('Web Audio demo', 'Demonstração Web Audio'),
      'audio web demo player music música som exemplo',
    ],
    ['MotionLab', '◉', t('Interactive motion', 'Animação interativa'), 'motion lab'],
    ['ButtonLab', 'Aa', t('Interactive button', 'Botão interativo'), 'button lab'],
    ['GridLab', '⊞', t('Interactive grid', 'Grade interativa'), 'grid lab'],
    ['code', '</>', t('Code', 'Código'), 'code snippet'],
    ['image', '▧', t('Image', 'Imagem'), 'foto upload photo'],
    ['bullet', '•', t('Bulleted list', 'Lista'), 'bullet marcadores'],
    ['ordered', '1.', t('Numbered list', 'Lista numerada'), 'number'],
    ['task', '☑', t('To-do list', 'Lista de tarefas'), 'checklist'],
    ['quote', '❝', t('Quote', 'Citação'), 'quote'],
    ['Callout', '!', t('Callout', 'Destaque'), 'aviso nota'],
    ['table', '▦', t('Table', 'Tabela'), 'table'],
    ['rule', '―', t('Divider', 'Divisor'), 'linha line'],
  ];
  let previous = {
    body: entry.body || '',
    mdx: !!entry.mdx,
    title: entry.title,
    description: entry.description || '',
    media,
  };
  function availability() {
    back.disabled = !undo.length;
    next.disabled = !redo.length;
  }
  function emit(key) {
    let body;
    try {
      body = key === title || key === description ? previous.body : joinBlocks(blocks);
    } catch {
      warn(t('Check this block.', 'Confira este bloco.'));
      return;
    }
    if (Object.keys(media).some((key) => !body.includes('](' + key + ')')))
      media = Object.fromEntries(
        Object.entries(media).filter(([key]) => body.includes('](' + key + ')')),
      );
    const current = {
      body,
      mdx: body === previous.body ? previous.mdx : true,
      title: title.textContent,
      description: description.textContent,
      media,
    };
    if (
      body === previous.body &&
      current.title === previous.title &&
      current.description === previous.description &&
      previous.media === media
    )
      return;
    if (!key || group !== key) {
      undo.push(previous);
      if (undo.length > 60) undo.shift();
    }
    redo.length = 0;
    group = key;
    previous = current;
    warn('');
    availability();
    onEdit(current);
  }
  function travel(from, to) {
    if (!from.length || preview) return;
    const index = blocks.indexOf(active);
    const focus = [title, description].includes(doc.activeElement) ? doc.activeElement : null;
    to.push(previous);
    previous = from.pop();
    media = previous.media;
    title.textContent = previous.title;
    description.textContent = previous.description;
    blocks = parse(previous.body, !previous.mdx);
    group = null;
    onEdit(previous);
    draw();
    if (focus) caret(focus, true);
    else if (index >= 0) focusBlock(blocks[Math.min(index, blocks.length - 1)], true);
  }
  for (const field of [title, description]) {
    const limit = field === title ? 140 : 600;
    field.oninput = (e) => {
      if (e.isComposing) return;
      const value = field.textContent.replace(/[\r\n]+/g, ' ').slice(0, limit);
      if (field.textContent !== value || !value) {
        field.textContent = value;
        caret(field, true);
      }
      emit(field);
    };
    field.oncompositionend = () => field.oninput({});
    const advance = () => (field === title ? caret(description) : focusBlock(blocks[0]));
    field.onbeforeinput = (e) => {
      if (!e.isComposing && ['insertParagraph', 'insertLineBreak'].includes(e.inputType)) {
        e.preventDefault();
        advance();
      }
    };
    field.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        advance();
      }
    };
  }
  function closeMenu(clear = true) {
    const trigger = menuAnchor?.slash;
    const owner = menuAnchor?.trigger;
    if (owner) {
      owner.removeAttribute('aria-controls');
      owner.removeAttribute('aria-expanded');
      owner.removeAttribute('aria-activedescendant');
    }
    menuAnchor = null;
    pop.hidden = true;
    pop.replaceChildren();
    if (trigger && clear && trigger.textContent.startsWith('/')) trigger.replaceChildren();
  }
  function place(trigger) {
    const rect = trigger.getBoundingClientRect(),
      box = { left: 0, top: 0, width: win.innerWidth, bottom: win.innerHeight };
    const below = Math.min(box.bottom, top.getBoundingClientRect().top) - rect.bottom - 12,
      above = rect.top - box.top - 12;
    const down = below > 290 || below >= above;
    pop.style.maxHeight = Math.max(110, Math.min(370, down ? below : above)) + 'px';
    pop.style.left =
      Math.max(6, Math.min(rect.left - box.left, box.width - pop.offsetWidth - 8)) + 'px';
    pop.style.top =
      Math.max(4, down ? rect.bottom - box.top + 5 : rect.top - box.top - pop.offsetHeight - 5) +
      'px';
  }
  function duplicate(block) {
    const copy = structuredClone(block);
    blocks.splice(blocks.indexOf(block) + 1, 0, copy);
    redraw(copy);
  }
  function selectOption(index) {
    const available = [...pop.querySelectorAll('button:not(:disabled)')];
    if (!available.length) return;
    selected = (index + available.length) % available.length;
    available.forEach((button, i) => {
      button.id = 'block-option-' + i;
      button.classList.toggle('chosen', i === selected);
    });
    const current = available[selected];
    const field = menuAnchor.slash || pop.querySelector('input');
    if (field) field.setAttribute('aria-activedescendant', current.id);
    const bounds = current.getBoundingClientRect();
    const frame = pop.getBoundingClientRect();
    const floor =
      field && field !== menuAnchor.slash
        ? field.parentElement.getBoundingClientRect().bottom
        : frame.top;
    if (bounds.bottom > frame.bottom - 6) pop.scrollTop += bounds.bottom - frame.bottom + 6;
    else if (bounds.top < floor + 5) pop.scrollTop += bounds.top - floor - 5;
  }
  function keepLiteral() {
    if (!menuAnchor?.slash) return closeMenu();
    const { block, slash } = menuAnchor;
    closeMenu(false);
    block.node.children = inline(slash);
    delete block.raw;
    emit(slash);
  }
  function menuAt(block, trigger, slash = null, actions = false) {
    if (menuAnchor?.slash !== slash) closeMenu();
    menuAnchor = { block, trigger, slash };
    pop.hidden = false;
    pop.replaceChildren();
    trigger.setAttribute('aria-expanded', 'true');
    trigger.setAttribute('aria-controls', pop.id);
    pop.setAttribute(
      'aria-label',
      actions ? t('Block actions', 'Ações do bloco') : t('Insert block', 'Inserir bloco'),
    );
    selected = 0;
    const index = blocks.indexOf(block);
    const option = (label, symbol, fn) => {
      const b = btn(
        pop,
        label,
        () => {
          closeMenu();
          fn();
        },
        '',
        '',
      );
      el(b, 'span', '', symbol).setAttribute('aria-hidden', 'true');
      el(b, 'b', '', label);
      b.onmousedown = (e) => e.preventDefault();
      return b;
    };
    if (actions === 'convert') {
      for (const [key, symbol, label] of choices) {
        if (!['text', 'h2', 'h3', 'quote', 'bullet', 'ordered', 'task', 'Callout'].includes(key))
          continue;
        option(label, symbol, () => {
          const target = make(key);
          const content = block.node.children;
          const field =
            target.type === 'list'
              ? target.children[0].children[0]
              : ['blockquote', 'mdxJsxFlowElement'].includes(target.type)
                ? target.children[0]
                : target;
          field.children = content;
          block.node = target;
          delete block.raw;
          redraw(block, true);
        });
      }
    } else if (actions) {
      if (readPreview(block.node))
        option(t('Edit preview', 'Editar prévia'), '◫', () => configure(block));
      if (
        ['paragraph', 'heading'].includes(block.node.type) &&
        !block.node.children.some((c) => c.type === 'image')
      )
        option(t('Turn into…', 'Transformar em…'), 'T', () =>
          menuAt(block, trigger, null, 'convert'),
        );
      option(t('Move up', 'Mover para cima'), '↑', () => move(block, index - 1)).disabled =
        index === 0;
      option(t('Move down', 'Mover para baixo'), '↓', () => move(block, index + 1)).disabled =
        index === blocks.length - 1;
      option(t('Duplicate', 'Duplicar'), '⧉', () => duplicate(block));
      option(t('Delete block', 'Excluir bloco'), '×', () => remove(block)).classList.add('danger');
    } else {
      let search;
      if (!slash) {
        const bar = el(pop, 'div', 'block-search');
        search = el(bar, 'input');
        search.type = 'search';
        search.placeholder = t('Find a block', 'Buscar bloco');
        search.setAttribute('aria-label', search.placeholder);
        search.autocomplete = 'off';
        search.spellcheck = false;
        search.oninput = filter;
        if (win.matchMedia('(pointer:fine)').matches) search.focus({ preventScroll: true });
      }
      function filter() {
        for (const choice of pop.querySelectorAll('button,.no-results')) choice.remove();
        const literal = slash?.textContent || '';
        const query = fold((search ? search.value : literal.slice(1)).trim());
        const rank = ([key, , label, terms]) =>
          fold(label).startsWith(query)
            ? 0
            : fold(key + ' ' + terms)
                  .split(' ')
                  .some((word) => word.startsWith(query))
              ? 1
              : 2;
        for (const [key, icon, label, terms] of [...choices].sort((a, b) => rank(a) - rank(b))) {
          if (!fold(label + ' ' + key + ' ' + terms).includes(query)) continue;
          const button = option(label, icon, () => insert(block, key));
          if (key.endsWith('Lab') || key === 'LivePreview' || key === 'WebAudio')
            button.firstChild.className = 'doc-interactive';
        }
        if (!pop.querySelector('button') && search) {
          search.removeAttribute('aria-activedescendant');
          el(
            pop,
            'p',
            'no-results',
            t('No matching blocks', 'Nenhum bloco encontrado'),
          ).setAttribute('role', 'status');
        } else if (!pop.querySelector('button')) {
          option(t('Keep as text', 'Manter como texto'), 'T', () => {
            block.node = paragraph(literal);
            delete block.raw;
            redraw(block, true);
          });
        }
        place(trigger);
        pop.scrollTop = 0;
        selectOption(0);
      }
      filter();
      return;
    }
    place(trigger);
    pop.scrollTop = 0;
    selectOption(0);
  }
  function configure(existing, after, initialType = 'button') {
    const current = existing && readPreview(existing.node);
    const sheet = el(doc.body, 'dialog', 'preview-settings');
    const heading = el(
      sheet,
      'h2',
      '',
      current ? t('Edit preview', 'Editar prévia') : t('Live preview', 'Prévia ao vivo'),
    );
    heading.id = 'preview-heading';
    sheet.setAttribute('aria-labelledby', heading.id);
    const name = el(el(sheet, 'label', '', t('Title', 'Título')), 'input');
    name.value = current?.title || '';
    name.maxLength = 100;
    name.placeholder = t('Live preview', 'Prévia ao vivo');
    const select = el(
      el(sheet, 'label', '', t('Interactive example', 'Exemplo interativo')),
      'select',
    );
    for (const [key, pair] of Object.entries(previewTypes)) {
      const option = el(select, 'option', '', t(...pair));
      option.value = key;
    }
    select.value = current?.type || initialType;
    const audio = audioFields(sheet, t, current?.type === 'web-audio' ? current.state : {});
    const syncAudio = () => {
      audio.fields.hidden = select.value !== 'web-audio';
      name.placeholder = audio.fields.hidden
        ? t('Live preview', 'Prévia ao vivo')
        : audio.title || 'Web Audio';
      if (!audio.fields.hidden && (!current || current.type === 'web-audio'))
        info.textContent = t(
          'Rename the three built-in tracks. Visitors can play them and explore the layers.',
          'Personalize os nomes das três faixas incluídas. Os visitantes podem ouvir e explorar as camadas.',
        );
    };
    const info = el(
      sheet,
      'p',
      '',
      t(
        'Change the controls on the page to set the initial values.',
        'Ajuste os controles na página para definir os valores iniciais.',
      ),
    );
    select.onchange = () => {
      info.textContent =
        current && current.type !== select.value
          ? t(
              'Switching examples resets the controls.',
              'Trocar o exemplo redefine os ajustes da prévia.',
            )
          : t(
              'Adjust controls directly on the page.',
              'Ajuste os controles diretamente na página.',
            );
      syncAudio();
    };
    syncAudio();
    const footer = el(sheet, 'div', 'preview-footer');
    btn(footer, t('Cancel', 'Cancelar'), () => sheet.close());
    const confirm = btn(
      footer,
      current ? t('Save', 'Salvar') : t('Insert', 'Inserir'),
      () => {
        const node = previewNode(
          select.value,
          name.value.trim(),
          select.value === 'web-audio'
            ? audio.read()
            : current?.type === select.value
              ? current.state
              : {},
        );
        sheet.close();
        if (existing) {
          existing.node = node;
          delete existing.raw;
          redraw(existing);
        } else insert(after, 'LivePreview', node);
      },
      'confirm-preview',
    );
    confirm.disabled = true;
    previewTemplates(origin, doc.documentElement.lang)
      .then((available) => {
        for (const opt of select.options) opt.disabled = !Object.hasOwn(available, opt.value);
        if (available['web-audio']) {
          const page = new DOMParser().parseFromString(available['web-audio'], 'text/html');
          const defaults = audioDefaults(page.querySelector('.sample-demo'));
          audio.title = defaults.title;
          for (const [key, field] of Object.entries(audio.inputs)) {
            if (
              !field.value &&
              !(current?.type === 'web-audio' && Object.hasOwn(current.state, key))
            )
              field.value = defaults[key];
          }
        }
        if (select.selectedOptions[0]?.disabled && !current) select.value = 'button';
        syncAudio();
        confirm.disabled = false;
      })
      .catch(() => {
        info.textContent = t(
          'Could not load examples. Try again.',
          'Não foi possível carregar os exemplos. Tente novamente.',
        );
        confirm.disabled = true;
      });
    sheet.onclose = () => sheet.remove();
    sheet.showModal();
  }
  function insert(after, kind, node) {
    if (kind === 'WebAudio') return configure(null, after, 'web-audio');
    if (kind === 'LivePreview' && !node) return configure(null, after);
    const block = { node: node || make(kind) };
    const empty = after?.node.type === 'paragraph' && !after.node.children.length;
    const at = blocks.indexOf(after);
    blocks.splice(empty ? at : at + 1, empty ? 1 : 0, block);
    if (kind === 'image') {
      draw();
      rowFor(block)?.querySelector('input[type=file]')?.click();
    } else redraw(block);
  }
  function remove(block) {
    const i = blocks.indexOf(block);
    blocks.splice(i, 1);
    if (!blocks.length) blocks.push({ node: paragraph() });
    redraw(blocks[Math.max(0, i - 1)], true);
  }
  function move(block, to) {
    if (to < 0 || to >= blocks.length) return;
    blocks.splice(blocks.indexOf(block), 1);
    blocks.splice(to, 0, block);
    redraw(block);
  }
  const rowFor = (block) => paper.children[blocks.indexOf(block)];
  function focusBlock(block, end = false) {
    active = block;
    const target = rowFor(block);
    if (target?.classList.contains('preview-row')) {
      target.scrollIntoView({ block: 'start' });
      target.querySelector('.preview-edit')?.focus({ preventScroll: true });
      return;
    }
    caret(
      target?.querySelector('textarea') ||
        target?.querySelector('[contenteditable], input:not([type=file])') ||
        target?.querySelector('button'),
      end,
    );
  }
  function redraw(block, end = false) {
    draw();
    emit();
    focusBlock(block, end);
  }

  function editable(field, node, block) {
    if (!['paragraph', 'heading', 'tableCell'].includes(node.type)) return;
    if (node.children.some((n) => n.type === 'image')) return;
    field.contentEditable = 'true';
    field.setAttribute('role', 'textbox');
    field.setAttribute('aria-label', t('Block', 'Bloco'));
    field.dataset.placeholder =
      node.type === 'heading'
        ? t('Heading', 'Título')
        : node.type === 'tableCell'
          ? ''
          : t('Type / for blocks', 'Digite / para inserir blocos');
    field.onfocus = () => {
      active = block;
      group = null;
    };
    const sync = () => {
      if (
        node === block.node &&
        node.type === 'paragraph' &&
        field.textContent.startsWith('/') &&
        !node.children.length &&
        !field.textContent.includes('\n')
      ) {
        menuAt(block, field, field);
        return;
      }
      if (menuAnchor?.slash === field) closeMenu(false);
      node.children = inline(field);
      delete block.raw;
      emit(field);
    };
    field.oninput = (e) => {
      if (e.isComposing) return;
      if (
        node === block.node &&
        node.type === 'paragraph' &&
        e.inputType === 'insertText' &&
        e.data === ' '
      ) {
        const value = field.textContent.replace(/\u00a0/g, ' ');
        const kind = new Map([
          ['# ', 'h2'],
          ['## ', 'h2'],
          ['### ', 'h3'],
          ['- ', 'bullet'],
          ['* ', 'bullet'],
          ['1. ', 'ordered'],
          ['[] ', 'task'],
          ['> ', 'quote'],
          ['``` ', 'code'],
        ]).get(value);
        if (kind) {
          block.node = make(kind);
          delete block.raw;
          redraw(block);
          return;
        }
      }
      sync();
    };
    field.oncompositionend = sync;
    field.onpaste = (e) => {
      e.preventDefault();
      const file = e.clipboardData.files[0];
      if (file?.type.startsWith('image/')) {
        attach(file, block, true);
        return;
      }
      doc.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
    };
    field.ondrop = (e) => {
      if (!drag) e.preventDefault();
    };
    function split() {
      if (menuAnchor?.slash === field) {
        pop.querySelector('button.chosen')?.click();
        return;
      }
      const selection = doc.getSelection();
      if (!selection.rangeCount || !field.contains(selection.anchorNode)) return;
      const part = selection.getRangeAt(0);
      part.deleteContents();
      part.setEnd(field, field.childNodes.length);
      const tail = inline(part.extractContents());
      node.children = inline(field);
      delete block.raw;
      const i = blocks.indexOf(block);
      let next = { node: { type: 'paragraph', children: tail } };
      if (block.node.type === 'list') {
        const list = block.node.children;
        const idx = list.findIndex((item) => item.children.includes(node));
        if (idx !== -1 && node.children.length) {
          list.splice(idx + 1, 0, {
            type: 'listItem',
            checked: typeof list[idx].checked === 'boolean' ? false : null,
            spread: false,
            children: [next.node],
          });
          draw();
          emit();
          active = block;
          caret(rowFor(block).querySelectorAll('li > [contenteditable]')[idx + 1]);
          return;
        }
        if (idx !== -1 && !node.children.length) list.splice(idx, 1);
      }
      blocks.splice(i + 1, 0, next);
      if (block.node.type === 'list' && !block.node.children.length) blocks.splice(i, 1);
      redraw(next);
    }
    field.onbeforeinput = (e) => {
      if (e.inputType === 'insertParagraph' && !e.isComposing && node.type !== 'tableCell') {
        e.preventDefault();
        split();
      }
    };
    field.onkeydown = (e) => {
      if (e.isComposing) return;
      if (
        menuAnchor?.slash === field &&
        ['Enter', 'ArrowUp', 'ArrowDown', 'Escape'].includes(e.key)
      )
        return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        duplicate(block);
        return;
      }
      if (e.altKey && ['ArrowUp', 'ArrowDown'].includes(e.key)) {
        e.preventDefault();
        move(block, blocks.indexOf(block) + (e.key === 'ArrowUp' ? -1 : 1));
        return;
      }
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        if (node.type !== 'tableCell') split();
        return;
      }
      if (e.key === 'Backspace' && !field.textContent && node === block.node && blocks.length > 1) {
        e.preventDefault();
        remove(block);
      }
    };
  }
  async function attach(file, block, after = false) {
    try {
      const url = '/media/studio-' + crypto.randomUUID() + '.webp';
      // Rewrap the iframe File in this realm before validating it.
      const value = await readImage(new Blob([file], { type: file.type }));
      if (!modal.open || !blocks.includes(block)) return;
      if (after) {
        const b = { node: make('image') };
        blocks.splice(blocks.indexOf(block) + 1, 0, b);
        block = b;
      }
      const image = block.node.children[0];
      const updated = { ...media, [url]: value };
      if (
        image?.url &&
        !blocks.some((b) => b !== block && JSON.stringify(b.node).includes(image.url))
      )
        delete updated[image.url];
      if (!canAttach(updated)) throw Error(t('Use a smaller image.', 'Use uma imagem menor.'));
      media = updated;
      block.node.children[0].url = url;
      delete block.raw;
      redraw(block);
    } catch (e) {
      warn(e.message);
    }
  }
  function drawBlock(block) {
    const { node } = block;
    const line = el(paper, 'div', 'doc-block');
    const gutter = el(line, 'div', 'doc-gutter');
    const plus = btn(
      gutter,
      t('Add below', 'Adicionar abaixo'),
      () => menuAt(block, plus),
      '',
      '+',
    );
    const grip = btn(
      gutter,
      t('Block actions', 'Ações do bloco'),
      () => menuAt(block, grip, null, true),
      '',
      '⠿',
    );
    grip.draggable = true;
    grip.ondragstart = (e) => {
      drag = block;
      e.dataTransfer.setData('text/plain', '');
      e.dataTransfer.effectAllowed = 'move';
    };
    grip.ondragend = () => {
      drag = null;
    };
    line.ondragover = (e) => {
      if (drag) {
        e.preventDefault();
        line.classList.add('drop');
      }
    };
    line.ondragleave = () => line.classList.remove('drop');
    line.ondrop = (e) => {
      e.preventDefault();
      line.classList.remove('drop');
      if (drag) move(drag, blocks.indexOf(block));
      drag = null;
    };
    const wrap = el(line, 'div', 'doc-content');
    wrap.onfocusin = () => {
      active = block;
    };
    function changed(key) {
      delete block.raw;
      emit(key);
    }
    const config = readPreview(node);
    if (config) {
      line.classList.add('preview-row');
      const bar = el(wrap, 'div', 'preview-actions');
      bar.append(grip);
      btn(
        bar,
        t('Edit preview', 'Editar prévia'),
        () => configure(block),
        'preview-edit',
        t('Edit', 'Editar'),
      );
      btn(
        bar,
        t('Remove preview', 'Remover prévia'),
        () => remove(block),
        'preview-remove',
        t('Remove', 'Remover'),
      );
      const slot = el(wrap, 'div');
      mountPreview(slot, config, origin, (settings, key, reset) => {
        if (!line.isConnected || !blocks.includes(block)) return;
        block.node = previewNode(config.type, config.title, settings);
        changed(key);
        if (reset) draw();
      });
      return;
    }
    if (node.type === 'code') {
      wrap.classList.add('doc-code');
      const bar = el(wrap, 'div', 'code-bar');
      bar.dir = 'ltr';
      const language = el(bar, 'input', 'doc-language');
      language.placeholder = t('Language', 'Linguagem');
      language.setAttribute('aria-label', language.placeholder);
      language.maxLength = 32;
      language.value = node.lang || '';
      language.oninput = () => {
        node.lang = language.value.replace(/[^a-z0-9_+.#-]/gi, '');
        changed(language);
      };
      const code = el(el(wrap, 'pre'), 'textarea');
      btn(bar, t('Copy code', 'Copiar código'), async (e) => {
        const button = e.currentTarget;
        try {
          await navigator.clipboard.writeText(code.value);
          button.textContent = t('Copied', 'Copiado');
          setTimeout(() => {
            button.textContent = button.title;
          }, 1800);
        } catch {
          code.select();
        }
      });
      code.placeholder = t('Paste or type code', 'Cole ou digite o código');
      code.setAttribute('aria-label', t('Code', 'Código'));
      code.spellcheck = false;
      code.dir = 'ltr';
      code.wrap = 'off';
      code.rows = 1;
      code.value = node.value;
      const size = () => {
        code.style.height = 'auto';
        code.style.height = code.scrollHeight + 'px';
      };
      code.oninput = () => {
        size();
        node.value = code.value;
        changed(code);
      };
      requestAnimationFrame(size);
      return;
    }
    if (
      node.type === 'paragraph' &&
      node.children.length === 1 &&
      node.children[0].type === 'image'
    ) {
      const image = node.children[0];
      wrap.classList.add('doc-image');
      if (image.url) renderNode(el(wrap, 'p'), image, { media, origin });
      const file = el(wrap, 'input');
      file.type = 'file';
      file.hidden = true;
      file.accept = 'image/jpeg,image/png,image/webp';
      file.onchange = () => {
        if (file.files[0]) attach(file.files[0], block);
      };
      file.oncancel = () => {
        if (!image.url) remove(block);
      };
      btn(
        wrap,
        image.url ? t('Replace image', 'Trocar imagem') : t('Choose image', 'Escolher imagem'),
        () => file.click(),
        'outline',
      );
      const alt = el(wrap, 'input');
      alt.value = image.alt;
      alt.placeholder = t('Image description', 'Descrição da imagem');
      alt.setAttribute('aria-label', alt.placeholder);
      alt.oninput = () => {
        image.alt = alt.value;
        changed(alt);
      };
      return;
    }
    renderNode(wrap, node, {
      origin,
      media,
      raw: block.raw,
      taskLabel: t('Task', 'Tarefa'),
      edit: (field, part) => {
        editable(field, part, block);
        if (part.type === 'listItem' && typeof part.checked === 'boolean') {
          const box = field.firstChild;
          box.onchange = () => {
            part.checked = box.checked;
            changed();
          };
        }
      },
    });
    if (node.type === 'table') {
      const actions = el(wrap, 'div', 'doc-table-tools');
      btn(actions, t('+ Row', '+ Linha'), () => {
        node.children.push(row(node.align.length));
        delete block.raw;
        redraw(block);
      });
      btn(actions, t('+ Column', '+ Coluna'), () => {
        node.align.push(null);
        node.children.forEach((r) => r.children.push(cell()));
        delete block.raw;
        redraw(block);
      });
    }
  }
  function draw() {
    closeMenu();
    paper.replaceChildren();
    active = null;
    view.hidden = previewOnly;
    view.title = preview ? t('Edit', 'Editar') : t('Preview', 'Prévia');
    view.setAttribute('aria-label', view.title);
    view.innerHTML = preview
      ? '<svg viewBox="0 0 24 24"><path d="m4 16 12-12 4 4-12 12-5 1zM14 6l4 4"/></svg>'
      : '<svg viewBox="0 0 24 24"><path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
    root.classList.toggle('reading-doc', preview);
    tools.hidden = append.hidden = preview;
    for (const field of [title, description]) {
      if (preview) field.removeAttribute('contenteditable');
      else field.contentEditable = 'plaintext-only';
    }
    description.hidden = preview && !description.textContent;
    if (preview) {
      renderBody(paper, previous, origin);
      return;
    }
    if (!blocks.length) blocks.push({ node: paragraph() });
    blocks.forEach(drawBlock);
    mountLabs(paper);
    availability();
  }
  const viewport = window.visualViewport;
  function fitViewport() {
    if (viewport && matchMedia('(max-width:780px)').matches) {
      modal.style.height = viewport.height + 'px';
      modal.style.top = viewport.offsetTop + 'px';
      modal.style.marginBlock = '0';
      if (menuAnchor) place(menuAnchor.trigger);
      if (paper.contains(doc.activeElement)) doc.activeElement.scrollIntoView({ block: 'nearest' });
    } else {
      modal.style.height = modal.style.top = modal.style.marginBlock = '';
    }
  }
  viewport?.addEventListener('resize', fitViewport);
  viewport?.addEventListener('scroll', fitViewport);
  doc.onpointerdown = (e) => {
    if (menuAnchor && !pop.contains(e.target) && !menuAnchor.trigger.contains(e.target))
      keepLiteral();
  };
  doc.onkeydown = (e) => {
    if (e.isComposing) return;
    if (menuAnchor) {
      const { trigger, slash } = menuAnchor;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (slash?.textContent.length > 1) keepLiteral();
        else closeMenu();
        trigger.focus({ preventScroll: true });
        return;
      }
      if (e.key === 'Tab') {
        keepLiteral();
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        selectOption(selected + (e.key === 'ArrowUp' ? -1 : 1));
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        pop.querySelector('button.chosen')?.click();
        return;
      }
      if (e.target.closest('.doc-menu')) return;
    }
    if (doc.querySelector('dialog[open]')) return;
    if (e.key === 'Escape' && !doc.querySelector('dialog[open]')) {
      e.preventDefault();
      modal.close();
      return;
    }
    if (
      (e.ctrlKey || e.metaKey) &&
      ['z', 'y'].includes(e.key.toLowerCase()) &&
      !e.target.closest('.workshop')
    ) {
      e.preventDefault();
      e.shiftKey || e.key.toLowerCase() === 'y' ? travel(redo, undo) : travel(undo, redo);
    }
  };
  modal.onclose = () => {
    observer.disconnect();
    layout.disconnect();
    win.removeEventListener('scroll', locateText);
    win.removeEventListener('resize', locateText);
    win.removeEventListener('scroll', followMenu);
    viewport?.removeEventListener('resize', fitViewport);
    viewport?.removeEventListener('scroll', fitViewport);
    modal.remove();
    onClose();
  };
  function followMenu() {
    if (menuAnchor) place(menuAnchor.trigger);
  }
  win.addEventListener('scroll', followMenu, { passive: true });
  draw();
  fitViewport();
  locateText();
  if (!entry.title && !previewOnly) title.focus();
  else win.focus();
}
