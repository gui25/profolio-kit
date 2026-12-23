import {
  parse,
  paragraph,
  renderNode,
  renderBody,
  joinBlocks,
  safeTarget,
  mountLabs,
} from './rich.js';
import { readImage } from './state.js';

function el(parent, tag, css = '', text) {
  const node = document.createElement(tag);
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
    const range = document.createRange();
    range.selectNodeContents(field);
    range.collapse(!end);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }
  field.scrollIntoView({ block: 'nearest' });
}

export function compose({
  previewOnly = false,
  entry,
  origin,
  t,
  lang,
  kind,
  canAttach,
  onEdit,
  onClose,
}) {
  const modal = el(document.body, 'dialog', 'composer');
  modal.id = 'composer';
  modal.setAttribute('aria-label', t('Edit content', 'Editar conteúdo'));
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
  const top = el(modal, 'div', 'doc-top');
  const crumb = el(top, 'strong', '', kind + ' · ' + lang);
  crumb.dir = 'auto';
  const view = btn(
    top,
    t('Preview', 'Prévia'),
    () => {
      preview = !preview;
      draw();
      scroller.scrollTop = 0;
    },
    'doc-view',
  );
  const finish = btn(top, t('Done', 'Concluir'), () => modal.close(), 'main');
  const tools = el(modal, 'div', 'doc-tools');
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
        const sel = getSelection();
        const field =
          sel.anchorNode?.parentElement?.closest('[contenteditable]') || document.activeElement;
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
        document.execCommand(command, false, url);
      },
      'doc-' + command,
      symbol,
    );
    button.onmousedown = (e) => e.preventDefault();
  };
  format('bold', t('Bold', 'Negrito'), 'B');
  format('italic', t('Italic', 'Itálico'), 'I');
  format('createLink', t('Link', 'Link'), '↗');
  const back = btn(tools, t('Undo', 'Desfazer'), () => travel(undo, redo), 'doc-undo', '↶');
  const next = btn(tools, t('Redo', 'Refazer'), () => travel(redo, undo), 'doc-redo', '↷');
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
  const notice = el(modal, 'div', 'doc-warn');
  notice.setAttribute('role', 'alert');
  function warn(text) {
    notice.textContent = text;
  }
  const scroller = el(modal, 'div', 'doc-scroll');
  const page = el(scroller, 'div', 'doc-page');
  const title = el(page, 'textarea', 'doc-title');
  title.rows = 1;
  title.dir = 'auto';
  title.maxLength = 140;
  title.value = entry.title;
  title.placeholder = t('Untitled', 'Sem título');
  title.setAttribute('aria-label', t('Page title', 'Título da página'));
  const fit = () => {
    title.style.height = 'auto';
    title.style.height = title.scrollHeight + 2 + 'px';
  };
  const resize = new ResizeObserver(fit);
  resize.observe(page);
  el(
    page,
    'div',
    'doc-help',
    t('Type / or tap + to insert a block', 'Digite / ou toque em + para inserir blocos'),
  );
  const paper = el(page, 'div', 'blocks prose');
  paper.dir = ['ar', 'he', 'fa'].includes(lang) ? 'rtl' : 'ltr';
  const append = btn(
    page,
    t('Add a block', 'Adicionar bloco'),
    () => menuAt(blocks.at(-1), append),
    'doc-append',
    t('＋  Add a block', '＋  Adicionar bloco'),
  );
  const pop = el(modal, 'div', 'doc-menu');
  pop.hidden = true;
  const choices = [
    ['text', 'T', t('Text', 'Texto'), 'paragraph parágrafo'],
    ['h2', 'H2', t('Heading', 'Título'), 'section seção'],
    ['h3', 'H3', t('Subheading', 'Subtítulo'), 'heading'],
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
  let previous = { body: entry.body || '', mdx: !!entry.mdx, title: entry.title, media };
  function availability() {
    back.disabled = !undo.length;
    next.disabled = !redo.length;
  }
  function emit(key) {
    let body;
    try {
      body = joinBlocks(blocks);
    } catch {
      warn(t('Check this block.', 'Confira este bloco.'));
      return;
    }
    if (Object.keys(media).some((key) => !body.includes('](' + key + ')')))
      media = Object.fromEntries(
        Object.entries(media).filter(([key]) => body.includes('](' + key + ')')),
      );
    const current = { body, mdx: true, title: title.value, media };
    if (body === previous.body && current.title === previous.title && previous.media === media)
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
    to.push(previous);
    previous = from.pop();
    media = previous.media;
    title.value = previous.title;
    blocks = parse(previous.body, !previous.mdx);
    group = null;
    onEdit(previous);
    draw();
    fit();
  }
  title.oninput = () => {
    title.value = title.value.replace(/\n/g, ' ');
    fit();
    emit(title);
  };
  title.onkeydown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      focusBlock(blocks[0]);
    }
  };
  function closeMenu(clear = true) {
    const trigger = menuAnchor?.slash;
    menuAnchor = null;
    pop.hidden = true;
    pop.replaceChildren();
    if (trigger && clear && trigger.textContent.startsWith('/')) trigger.replaceChildren();
  }
  function place(trigger) {
    const rect = trigger.getBoundingClientRect(),
      box = modal.getBoundingClientRect();
    const below = box.bottom - rect.bottom - 12,
      above = rect.top - box.top - 12;
    const down = below > 290 || below >= above;
    pop.style.maxHeight = Math.max(110, Math.min(370, down ? below : above)) + 'px';
    pop.style.left =
      Math.max(6, Math.min(rect.left - box.left, box.width - pop.offsetWidth - 8)) + 'px';
    pop.style.top =
      Math.max(4, down ? rect.bottom - box.top + 5 : rect.top - box.top - pop.offsetHeight - 5) +
      'px';
  }
  function menuAt(block, trigger, slash = null, actions = false) {
    if (menuAnchor?.slash !== slash) closeMenu();
    menuAnchor = { block, trigger, slash };
    pop.hidden = false;
    pop.replaceChildren();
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
      el(b, 'span', '', symbol);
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
      option(t('Duplicate', 'Duplicar'), '⧉', () => {
        const copy = structuredClone(block);
        blocks.splice(index + 1, 0, copy);
        redraw(copy);
      });
      option(t('Delete block', 'Excluir bloco'), '×', () => remove(block));
    } else {
      const literal = slash?.textContent || '';
      const query = fold(literal.slice(1).trim());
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
        if (key.endsWith('Lab')) button.firstChild.className = 'doc-interactive';
      }
      if (!pop.childElementCount) {
        option(t('Keep as text', 'Manter como texto'), 'T', () => {
          block.node = paragraph(literal);
          delete block.raw;
          redraw(block, true);
        });
      }
      pop.firstElementChild?.classList.add('chosen');
    }
    place(trigger);
    pop.scrollTop = 0;
  }
  function insert(after, kind) {
    const block = { node: make(kind) };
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
    field.oninput = sync;
    field.onpaste = (e) => {
      e.preventDefault();
      const file = e.clipboardData.files[0];
      if (file?.type.startsWith('image/')) {
        attach(file, block, true);
        return;
      }
      document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
    };
    field.ondrop = (e) => {
      if (!drag) e.preventDefault();
    };
    function split() {
      if (menuAnchor?.slash === field) {
        pop.querySelector('button.chosen')?.click();
        return;
      }
      const selection = getSelection();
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
      if (menuAnchor?.slash === field && ['Enter', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
        e.preventDefault();
        const options = [...pop.querySelectorAll('button')];
        if (e.key === 'Enter') return options[selected]?.click();
        if (!options.length) return;
        selected = (selected + (e.key === 'ArrowUp' ? -1 : 1) + options.length) % options.length;
        options.forEach((b, i) => b.classList.toggle('chosen', i === selected));
        options[selected].scrollIntoView({ block: 'nearest' });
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
      const value = await readImage(file);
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
    if (node.type === 'code') {
      wrap.classList.add('doc-code');
      const language = el(wrap, 'input', 'doc-language');
      language.placeholder = t('Language', 'Linguagem');
      language.setAttribute('aria-label', language.placeholder);
      language.maxLength = 32;
      language.value = node.lang || '';
      language.oninput = () => {
        node.lang = language.value.replace(/[^a-z0-9_+.#-]/gi, '');
        changed(language);
      };
      const code = el(wrap, 'textarea');
      code.placeholder = t('Paste or type code', 'Cole ou digite o código');
      code.setAttribute('aria-label', t('Code', 'Código'));
      code.spellcheck = false;
      code.dir = 'ltr';
      code.value = node.value;
      const size = () => {
        code.style.height = 'auto';
        code.style.height = Math.max(94, code.scrollHeight + 3) + 'px';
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
      if (image.url) renderNode(wrap, image, { media, origin });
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
    view.textContent = preview ? t('Edit', 'Editar') : t('Preview', 'Prévia');
    view.setAttribute('aria-label', view.textContent);
    modal.classList.toggle('reading-doc', preview);
    tools.hidden = append.hidden = title.readOnly = preview;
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
      if (paper.contains(document.activeElement))
        document.activeElement.scrollIntoView({ block: 'nearest' });
    } else {
      modal.style.height = modal.style.top = modal.style.marginBlock = '';
    }
  }
  viewport?.addEventListener('resize', fitViewport);
  viewport?.addEventListener('scroll', fitViewport);
  modal.onpointerdown = (e) => {
    if (menuAnchor && !pop.contains(e.target) && e.target !== menuAnchor.trigger) closeMenu();
  };
  modal.onkeydown = (e) => {
    if (e.key === 'Escape' && menuAnchor) {
      e.preventDefault();
      e.stopPropagation();
      closeMenu();
      return;
    }
    if (e.key === 'Escape') e.stopPropagation();
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      e.shiftKey ? travel(redo, undo) : travel(undo, redo);
    }
  };
  paper.onclick = (e) => {
    if (!preview && e.target.closest('a')) e.preventDefault();
  };
  modal.onclose = () => {
    observer.disconnect();
    resize.disconnect();
    viewport?.removeEventListener('resize', fitViewport);
    viewport?.removeEventListener('scroll', fitViewport);
    modal.remove();
    onClose();
  };
  modal.showModal();
  draw();
  fit();
  fitViewport();
  if (!entry.title) title.focus();
  else {
    modal.tabIndex = -1;
    modal.focus();
  }
}
