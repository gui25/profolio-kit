import { appearance, customize, storageKey, readSelection, type Selection } from './config.ts';
import { chooseLocale } from '../src/ui/language.ts';
import type { Site } from '../src/site/schema.ts';
const root = document.documentElement;
const base = root.dataset.base ?? '';
const get = <T extends HTMLElement = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!;
const select = get<HTMLSelectElement>('#language');
const prefix = base + '/preview/';
if (location.pathname === base + '/' || location.pathname === base + '/index.html') {
  const id = chooseLocale(
    Array.from(select.options, (x) => x.value),
    navigator.languages,
  );
  if (id !== root.lang) location.replace(base + '/' + id + '/' + location.hash);
}
const name = get<HTMLInputElement>('#person');
const role = get<HTMLInputElement>('#role');
const controls = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-palette]'));
const toggle = get<HTMLButtonElement>('#mode');
const initial = readSelection(prefix);
const choice: Selection = {
  name: initial?.name ?? '',
  role: initial?.language === root.lang ? initial.role : '',
  language: root.lang,
  palette: initial?.palette ?? 0,
  mode: initial?.mode ?? 'dark',
};
name.value = choice.name;
role.value = choice.role;
function render() {
  const { mode, palette } = choice;
  const tokens = appearance(palette, mode)[mode];
  const panel = get('#card');
  for (const key of ['bg', 'text', 'muted', 'hot', 'line', 'strip', 'panel'] as const)
    panel.style.setProperty('--' + key, tokens[key]);
  panel.dataset.mode = mode;
  const title = choice.name || name.placeholder;
  const [first, ...last] = title.split(/\s+/);
  get('#first').textContent = first;
  get('#last').textContent = last.join(' ');
  get('#position').textContent = choice.role || role.placeholder;
  get('#card-name').style.fontSize =
    Math.max(4.6, Math.min(9.7, 65 / Math.max(first.length, last.join(' ').length, 1))) + 'cqi';
  controls.forEach((btn, i) => btn.setAttribute('aria-pressed', String(i === palette)));
  toggle.setAttribute('aria-label', toggle.dataset[mode === 'dark' ? 'light' : 'dark']!);
  toggle.title = toggle.getAttribute('aria-label')!;
  get('#feedback').textContent = '';
  toggle.dataset.value = mode;
  try {
    sessionStorage.setItem(storageKey(prefix), JSON.stringify(choice));
  } catch {
    /* Static preview links still work. */
  }
}
for (const field of [name, role])
  field.addEventListener('input', () => {
    choice.name = name.value.trim();
    choice.role = role.value.trim();
    render();
  });
controls.forEach((button, index) =>
  button.addEventListener('click', () => {
    choice.palette = index;
    render();
  }),
);
toggle.addEventListener('click', () => {
  choice.mode = choice.mode === 'light' ? 'dark' : 'light';
  render();
});
select.onchange = () => {
  location.href = base + '/' + select.value + '/';
};
get('#reset').onclick = () => {
  choice.name = choice.role = name.value = role.value = '';
  choice.mode = 'dark';
  choice.palette = 0;
  render();
  name.focus();
};
const download = get<HTMLButtonElement>('#download');
download.onclick = async () => {
  const status = get('#feedback');
  download.disabled = true;
  try {
    const response = await fetch(base + '/starter.json');
    if (!response.ok) throw Error('Missing defaults');
    const site = customize((await response.json()) as Site, choice);
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(site, null, 2) + '\n'], { type: 'application/json' }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = 'site.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 15000);
    const next = document.createElement('a');
    next.href = '#start';
    next.textContent = status.dataset.next + ' ↓';
    status.replaceChildren('✓ content/site.json · ', next);
  } catch {
    status.textContent = download.dataset.error!;
  } finally {
    download.disabled = false;
  }
};
render();

const link = get<HTMLAnchorElement>('.work');
const projects: { slug: string; title: string; cover: string }[] = JSON.parse(
  link.dataset.projects!,
);
const number = (n: number) => String(n).padStart(2, '0');
let current = 0;
const previous = get('#prev-project');
function showProject(step: number) {
  current = (current + step + projects.length) % projects.length;
  const { slug, title, cover } = projects[current];
  link.href = prefix + root.lang + '/portfolio/' + slug + '/';
  link.setAttribute('aria-label', link.dataset.label + ' · ' + title);
  get<HTMLImageElement>('.work img').src = base + '/preview' + cover;
  get('.work span').textContent = title;
  get('#counter').textContent = number(current + 1) + ' / ' + number(projects.length);
}
previous.onclick = () => showProject(-1);
get('#next-project').onclick = () => showProject(1);
get('.pager').hidden = projects.length < 2;
showProject(0);

const filters = get('.filters');
filters.hidden = false;
const choices = filters.querySelectorAll<HTMLButtonElement>('[data-kind]');
const examples = document.querySelectorAll<HTMLAnchorElement>('[data-example]');
for (const button of choices) {
  button.addEventListener('click', () => {
    const kind = button.dataset.kind;
    for (const other of choices) other.setAttribute('aria-pressed', String(button === other));
    for (const entry of examples) entry.hidden = kind !== 'all' && entry.dataset.example !== kind;
  });
}

const scenes = get('#studio');
const motion = get<HTMLButtonElement>('#motion');
const preference = matchMedia('(prefers-reduced-motion: reduce)');
let paused = false;
let visible = true;
function syncMotion() {
  motion.hidden = preference.matches;
  motion.textContent = (paused ? motion.dataset.play : motion.dataset.pause) ?? '';
  scenes.toggleAttribute('data-paused', paused || !visible || document.hidden);
}
motion.onclick = () => {
  paused = !paused;
  syncMotion();
};
preference.addEventListener('change', syncMotion);
document.addEventListener('visibilitychange', syncMotion);
if ('IntersectionObserver' in window) {
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    syncMotion();
  }).observe(scenes);
}
syncMotion();
