import { t } from './language.ts';
import { api, control, get, message } from './dom.ts';

const templates = [
  ['T', t.text, ''],
  ['H2', t.title, '## '],
  ['H3', t.subheading, '### '],
  ['•', t.list, '- '],
  ['❝', t.quote, '> '],
  ['</>', t.code, '```ts\n\n```'],
  ['▧', t.image, '![]()'],
  ['≡', t.table, '| A | B |\n| --- | --- |\n| 1 | 2 |'],
  ['!', t.accent, '<Callout>\n  ' + t.callout + '\n</Callout>'],
  ['▦', t.gridLab, '<GridLab />'],
  ['Aa', t.buttonLab, '<ButtonLab />'],
  ['∿', t.motion, '<MotionLab />'],
];
export function fit(field: HTMLTextAreaElement) {
  field.style.height = 'auto';
  field.style.height = field.scrollHeight + 3 + 'px';
}

export function blocks(onChange: () => void, upload: (add: (url: string) => void) => void) {
  const panel = get('#blocks');
  const menu = get('#insert-menu');
  const raw = get<HTMLTextAreaElement>('#raw');
  const insert = get<HTMLButtonElement>('#append');
  const visualMode = get('#block-mode');
  const rawMode = get('#raw-mode');
  let anchor: HTMLElement | undefined;
  let dragged: HTMLElement | undefined;
  let request = 0;
  let selected = 0;
  const fields = () => Array.from(panel.querySelectorAll('textarea'));
  const value = () =>
    raw.hidden
      ? fields()
          .map((f) => f.value)
          .filter((text) => text.trim())
          .join('\n\n')
      : raw.value;
  const hide = () => {
    menu.hidden = true;
    anchor = undefined;
  };
  const refresh = () => fields().forEach(fit);
  const mark = (field: HTMLTextAreaElement) => {
    field.dataset.style = field.value.startsWith('## ')
      ? 'h2'
      : field.value.startsWith('### ')
        ? 'h3'
        : /^(```|<|\|)/u.test(field.value)
          ? 'code'
          : 'text';
    fit(field);
  };
  function add(text = '', after?: HTMLElement, focus = false, html = '') {
    const block = document.createElement('div');
    block.className = 'block';
    const area = document.createElement('textarea');
    const content = document.createElement('div');
    content.className = 'block-body';
    const face = document.createElement('div');
    face.className = 'face prose';
    face.inert = true;
    // Only insert HTML from the server's validated MDX renderer.
    face.innerHTML = html;
    let rendered = text;
    area.addEventListener('focus', () => fit(area));
    area.addEventListener('blur', async () => {
      const source = area.value;
      if (source === rendered) return;
      rendered = source;
      face.replaceChildren();
      if (!source.trim()) return;
      try {
        const result = await api<{ html: string }>('face', { body: source });
        if (source === area.value && rendered === source) face.innerHTML = result.html;
      } catch (error) {
        message(error);
      }
    });
    content.append(area, face);
    area.rows = 1;
    area.value = text;
    area.setAttribute('aria-label', t.block);
    area.placeholder = t.slash;
    const grip = control('grip', t.drag, () => area.focus());
    grip.draggable = true;
    grip.classList.add('handle');
    grip.addEventListener('dragstart', (e) => {
      dragged = block;
      e.dataTransfer?.setData('text/plain', area.value);
      block.classList.add('dragging');
    });
    grip.addEventListener('dragend', () => {
      dragged = undefined;
      block.classList.remove('dragging');
    });
    block.addEventListener('dragover', (e) => {
      if (dragged) e.preventDefault();
    });
    block.addEventListener('drop', (e) => {
      if (!dragged || dragged === block) return;
      e.preventDefault();
      const rect = block.getBoundingClientRect();
      block.insertAdjacentElement(
        e.clientY > rect.top + rect.height / 2 ? 'afterend' : 'beforebegin',
        dragged,
      );
      onChange();
    });
    const remove = () => {
      const target = block.previousElementSibling ?? block.nextElementSibling;
      block.remove();
      if (target) get('textarea', target).focus();
      else add('', undefined, true);
      onChange();
    };
    const move = (up: boolean) => {
      const neighbor = up ? block.previousElementSibling : block.nextElementSibling;
      if (!neighbor) return;
      neighbor.insertAdjacentElement(up ? 'beforebegin' : 'afterend', block);
      area.focus();
      onChange();
    };
    const tools = document.createElement('div');
    tools.className = 'block-tools';
    tools.append(
      control('up', t.up, () => move(true)),
      control('down', t.down, () => move(false)),
      control('duplicate', t.copy, () => {
        add(area.value, block, true);
        onChange();
      }),
      control('trash', t.delete, remove),
    );
    area.addEventListener('input', () => {
      mark(area);
      onChange();
      if (area.value === '/') open(block, area);
      else if (anchor === block) hide();
    });
    area.addEventListener('keydown', (e) => {
      if (!menu.hidden && anchor === block) {
        if (e.key === 'Escape') {
          hide();
          return;
        }
        if (['ArrowDown', 'ArrowUp', 'Enter'].includes(e.key)) {
          e.preventDefault();
          const options = Array.from(menu.querySelectorAll('button'));
          if (e.key === 'Enter') {
            options[selected].click();
            return;
          }
          selected =
            (selected + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
          options.forEach((option, i) => option.classList.toggle('selected', i === selected));
          options[selected].scrollIntoView({ block: 'nearest' });
          return;
        }
      }
      if (
        (e.ctrlKey || e.metaKey) &&
        ['b', 'i'].includes(e.key.toLowerCase()) &&
        area.selectionStart !== area.selectionEnd
      ) {
        e.preventDefault();
        const marker = e.key.toLowerCase() === 'b' ? '**' : '*';
        const { selectionStart: start, selectionEnd: end } = area;
        const selected = area.value.slice(start, end);
        const remove =
          area.value.slice(start - marker.length, start) === marker &&
          area.value.slice(end, end + marker.length) === marker;
        const delta = remove ? -marker.length : marker.length;
        if (remove) area.setRangeText(selected, start - marker.length, end + marker.length);
        else area.setRangeText(marker + selected + marker, start, end);
        area.setSelectionRange(start + delta, end + delta);
        mark(area);
        onChange();
        return;
      }
      if (e.altKey && ['ArrowUp', 'ArrowDown'].includes(e.key)) {
        e.preventDefault();
        move(e.key === 'ArrowUp');
        return;
      }
      if (e.key === 'Backspace' && !area.value && panel.childElementCount > 1) {
        e.preventDefault();
        remove();
        return;
      }
      if (
        e.key === 'Enter' &&
        !e.shiftKey &&
        !e.isComposing &&
        !/^(```|~~~|<|\||[-*+] |\d+\. |> )/u.test(area.value)
      ) {
        e.preventDefault();
        const rest = area.value.slice(area.selectionEnd);
        area.value = area.value.slice(0, area.selectionStart);
        mark(area);
        add(rest, block, true);
        onChange();
      }
    });
    const plus = control('plus', t.below, () => open(block, plus));
    block.append(grip, plus, content, tools);
    if (after) after.after(block);
    else panel.append(block);
    mark(area);
    if (focus) {
      area.focus();
      area.setSelectionRange(text.length, text.length);
    }
    return area;
  }
  function place(template: string) {
    const target = anchor ?? panel.lastElementChild;
    const old = target?.querySelector('textarea');
    const field =
      old && ['', '/'].includes(old.value)
        ? old
        : add('', target instanceof HTMLElement ? target : undefined, true);
    hide();
    field.value = template;
    mark(field);
    field.focus();
    const select = template.startsWith('![')
      ? t.alt
      : template.startsWith('<Callout>')
        ? t.callout
        : '';
    const offset = select
      ? template.indexOf(select)
      : template.startsWith('```')
        ? 6
        : template.length;
    field.setSelectionRange(offset, offset + select.length);
    onChange();
  }
  function open(block: HTMLElement | undefined, trigger: HTMLElement) {
    anchor = block;
    selected = 0;
    menu.hidden = false;
    Array.from(menu.children).forEach((option, i) => option.classList.toggle('selected', i === 0));
    const rect = trigger.getBoundingClientRect();
    menu.style.left = Math.max(8, Math.min(rect.left, innerWidth - menu.offsetWidth - 8)) + 'px';
    menu.style.top =
      (rect.bottom + menu.offsetHeight < innerHeight
        ? rect.bottom + 4
        : Math.max(8, rect.top - menu.offsetHeight - 5)) + 'px';
    menu.scrollTop = 0;
    if (trigger.tagName !== 'TEXTAREA') get('button', menu).focus({ preventScroll: true });
  }
  for (const [glyph, label, template] of templates) {
    const button = document.createElement('button');
    button.type = 'button';
    const badge = document.createElement('b');
    badge.setAttribute('aria-hidden', 'true');
    badge.textContent = glyph;
    button.append(badge, label);
    button.addEventListener('click', () => {
      if (template === '![]()') {
        menu.hidden = true;
        upload((url) => place('![' + t.alt + '](' + url + ')'));
      } else place(template);
    });
    menu.append(button);
  }
  document.addEventListener('pointerdown', (e) => {
    if (!menu.contains(e.target as Node)) hide();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') hide();
  });
  window.addEventListener('resize', refresh);
  window.addEventListener('scroll', hide);
  insert.addEventListener('click', () => open(undefined, insert));
  function mode(useRaw: boolean) {
    hide();
    raw.hidden = !useRaw;
    panel.hidden = insert.hidden = get('#hint').hidden = useRaw;
    visualMode.setAttribute('aria-pressed', String(!useRaw));
    rawMode.setAttribute('aria-pressed', String(useRaw));
  }
  async function load(body: string) {
    const id = ++request;
    raw.value = body;
    mode(true);
    raw.readOnly = true;
    try {
      const { blocks, faces } = await api<{ blocks: string[]; faces: string[] }>('blocks', {
        body,
      });
      if (id !== request) return;
      mode(false);
      panel.replaceChildren();
      if (!blocks.length) add();
      blocks.forEach((text, index) => add(text, undefined, false, faces[index]));
    } catch (error) {
      if (id === request) message(error);
    } finally {
      if (id === request) raw.readOnly = false;
    }
  }
  visualMode.addEventListener('click', () => {
    if (!raw.hidden) void load(raw.value);
  });
  rawMode.addEventListener('click', () => {
    if (!raw.hidden) return;
    raw.value = value();
    mode(true);
    raw.focus();
  });
  return { load, value, refresh };
}
