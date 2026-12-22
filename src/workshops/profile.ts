import { get } from '../ui/dom.ts';
import { input, panes, select, workshop } from './controls.ts';
import { viewport, type Preview } from './frame.ts';

export function mountProfile() {
  let current: Preview | undefined;
  const list = get('#ws-sections');
  const rows = () => Array.from(list.querySelectorAll<HTMLElement>('[data-section]'));
  const original = rows();
  const fields = ['name', 'role', 'intro', 'company', 'job', 'summary'].filter((key) =>
    workshop.querySelector('#ws-' + key),
  );
  const text = (key: string) => input(key).value.trim() || input(key).defaultValue;
  function edit(key: string) {
    if (!current) return;
    const { doc } = current;
    if (key === 'name') {
      const node = get('#name', doc);
      const cursor = get('.cursor', node);
      const [first, ...parts] = text('name').split(/\s+/);
      node.replaceChildren(first);
      if (parts.length) node.append(' ', doc.createElement('br'), parts.join(' '));
      node.append(cursor);
      get('.footer-inner span', doc).textContent = '© ' + text('name');
      return;
    }
    const selectors: Record<string, string> = {
      role: '.hero-copy .eyebrow span',
      intro: '.hero-copy .intro',
      company: '.position .company h3 bdi',
      job: '.position .description h4',
      summary: '.position .description p',
    };
    get(selectors[key], doc).textContent = text(key);
  }
  function arrange(target?: string) {
    const order = rows();
    for (const [index, row] of order.entries()) {
      get<HTMLButtonElement>('[data-move="-1"]', row).disabled = index === 0;
      get<HTMLButtonElement>('[data-move="1"]', row).disabled = index === order.length - 1;
      if (!current) continue;
      const { doc } = current;
      const key = row.dataset.section!;
      const block = doc.getElementById(key);
      if (!block) continue;
      const hidden = !get<HTMLInputElement>('input', row).checked;
      const main = get('main', doc);
      block.hidden = hidden;
      main.append(block);
      if (key === 'portfolio') {
        const player = doc.querySelector<HTMLElement>('.sample-demo');
        if (player) {
          player.hidden = hidden;
          main.append(player);
        }
        for (const link of doc.querySelectorAll<HTMLElement>(
          '.hero-project, .hero .primary[href="#portfolio"]',
        ))
          link.hidden = hidden;
        get('.hero-inner', doc).classList.toggle(
          'no-player',
          hidden || !doc.querySelector('.hero-project'),
        );
      }
      for (const link of doc.querySelectorAll<HTMLElement>('nav a[href="#' + key + '"]')) {
        link.hidden = hidden;
        link.parentElement!.append(link);
      }
    }
    if (!current || !target) return;
    const active =
      order.find(
        (row) => row.dataset.section === target && get<HTMLInputElement>('input', row).checked,
      ) ?? order.find((row) => get<HTMLInputElement>('input', row).checked);
    current.jump(active?.dataset.section ?? 'home');
  }
  const change = panes((name) => {
    if (name === 'sections') arrange('first');
    else {
      if (name === 'experience') {
        const checkbox = list.querySelector<HTMLInputElement>('[data-section="experience"] input');
        if (checkbox && !checkbox.checked) {
          checkbox.checked = true;
          arrange();
        }
      }
      current?.jump(name === 'experience' ? 'experience' : 'home');
    }
  });
  for (const row of original) {
    const key = row.dataset.section!;
    get('input', row).addEventListener('change', () => arrange(key));
    for (const btn of row.querySelectorAll<HTMLButtonElement>('[data-move]')) {
      btn.addEventListener('click', () => {
        const up = btn.dataset.move === '-1';
        const sibling = up ? row.previousElementSibling : row.nextElementSibling;
        if (!sibling) return;
        if (up) sibling.before(row);
        else sibling.after(row);
        arrange(key);
        (btn.disabled ? get<HTMLButtonElement>('button:not(:disabled)', row) : btn).focus({
          preventScroll: true,
        });
      });
    }
  }
  for (const key of fields) input(key).addEventListener('input', () => edit(key));
  const view = viewport((preview) => {
    current = preview;
    for (const key of fields) edit(key);
    arrange();
  });
  return () => {
    for (const key of fields) input(key).value = input(key).defaultValue;
    list.replaceChildren(...original);
    for (const row of original) get<HTMLInputElement>('input', row).checked = true;
    change('start');
    view.reset();
  };
}

export function mountLocales() {
  const selector = select('language');
  const title = input('title');
  const description = input('description');
  const result = get('.ws-result div');
  const drafts = new Map<string, { title: string; description: string }>();
  const show = () => {
    get('strong', result).textContent = title.value.trim() || title.placeholder;
    get('p', result).textContent = description.value.trim() || description.placeholder;
  };
  const view = viewport(({ doc }) => {
    const id = doc.documentElement.lang;
    const draft = drafts.get(id);
    title.placeholder = doc.title;
    description.placeholder = get<HTMLMetaElement>('meta[name="description"]', doc).content;
    title.value = draft?.title ?? '';
    description.value = draft?.description ?? '';
    for (const field of [title, description, result]) {
      field.lang = id;
      field.dir = doc.documentElement.dir;
    }
    get('bdi', result).textContent = '/' + id + '/ · ' + doc.documentElement.dir.toUpperCase();
    title.disabled = description.disabled = false;
    show();
  });
  function pending() {
    title.disabled = description.disabled = true;
  }
  pending();
  selector.addEventListener('change', () => {
    pending();
    view.open(selector.value);
  });
  for (const field of [title, description])
    field.addEventListener('input', () => {
      drafts.set(selector.value, { title: title.value, description: description.value });
      show();
    });
  return () => {
    drafts.clear();
    selector.value = document.documentElement.lang;
    pending();
    view.reset();
  };
}
