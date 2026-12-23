import { get } from '../ui/dom.ts';
import {
  colors,
  contrast,
  palettes,
  sizes,
  themeCss,
  validHex,
  type Color,
  type Mode,
  type Size,
} from '../site/theme.ts';
import { downloadTheme, groups, parseTheme } from '../site/theme-tools.ts';
import {
  choose,
  initialTheme,
  input,
  panes,
  select,
  setValue,
  slider,
  toggle,
  workshop,
} from './controls.ts';
import { viewport, type Preview } from './frame.ts';

export function mountThemes() {
  const change = panes();
  const token = select('token');
  const section = select('section');
  const hex = input('hex');
  const color = input('color');
  const tip = get('.ws-tip', workshop);
  const error = get('#ws-error');
  const ratio = get('#ws-ratio');
  let current: Preview | undefined;
  let theme = initialTheme();
  let base = structuredClone(theme);
  const mode = () => theme.initial;
  const key = () => token.value as Color;
  const value = () => theme[mode()][key()];
  const sizeKeys = Object.keys(sizes) as Size[];
  function paint() {
    if (workshop.hasAttribute('data-embedded'))
      workshop.dataset.currentTheme = JSON.stringify(theme);
    if (current) {
      current.style.textContent = themeCss(theme);
      current.doc.documentElement.dataset.theme = mode();
      const button = get('.theme-button', current.doc);
      button.setAttribute(
        'aria-label',
        mode() === 'light' ? button.dataset.dark! : button.dataset.light!,
      );
    }
    const ink = theme[mode()];
    const fg = ['text', 'muted', 'dim', 'hot', 'accent'].includes(key()) ? key() : 'text';
    const bg = ['bg', 'panel', 'strip', 'subtle', 'head-bg'].includes(key()) ? key() : 'bg';
    const score = contrast(ink[fg], ink[bg], mode());
    ratio.textContent = '--' + fg + ' / --' + bg + ' · ' + score.toFixed(2) + ':1';
    tip.textContent = score < 4.5 ? tip.dataset.warning! : tip.dataset.hint!;
    tip.classList.toggle('ws-warning', score < 4.5);
    const match = palettes.findIndex((p) =>
      colors.every((k) => p.dark[k] === theme.dark[k] && p.light[k] === theme.light[k]),
    );
    choose('palette', String(match));
  }
  function sync() {
    const v = value();
    hex.value = v;
    hex.setAttribute('aria-invalid', 'false');
    color.value = v.slice(0, 7);
    setValue('opacity', v.length === 9 ? Math.round(parseInt(v.slice(7), 16) / 2.55) : 100);
    for (const k of sizeKeys) setValue(k, theme.dimensions[k]);
    choose('mode', mode());
    for (const btn of workshop.querySelectorAll<HTMLElement>('[data-palette]')) {
      const swatch = palettes[Number(btn.dataset.palette)][mode()];
      const art = get('span', btn);
      for (const k of ['bg', 'hot', 'track-2', 'track-3'] as const)
        art.style.setProperty('--sw-' + k, swatch[k]);
    }
    paint();
  }
  function edit(next: string, typing = false) {
    const ok = validHex.test(next);
    hex.setAttribute('aria-invalid', String(!ok));
    if (!ok) return;
    theme[mode()][key()] = next.toLowerCase();
    if (!typing) hex.value = value();
    color.value = value().slice(0, 7);
    setValue(
      'opacity',
      value().length === 9 ? Math.round(parseInt(value().slice(7), 16) / 2.55) : 100,
    );
    paint();
  }
  function focusToken() {
    if (!current) return;
    const { doc } = current;
    const group = groups.find(([, items]) => items.some(([k]) => k === key()))?.[0];
    const dialog = doc.querySelector<HTMLDialogElement>('#source');
    if (group === 'code' && dialog) {
      if (!dialog.open) doc.querySelector<HTMLButtonElement>('.code-tag')?.click();
      return;
    }
    dialog?.close();
    if (group === 'player' && key().startsWith('track-')) {
      const player = doc.querySelector<HTMLElement>('.sample-demo');
      if (player) {
        const index = Number(key().slice(-1)) - 1;
        const track = Number(get('.demo', player).dataset.track ?? 0);
        for (let step = 0; step < (index - track + 3) % 3; step++) get('#next', player).click();
        doc.defaultView?.scrollTo({
          top: player.offsetTop - (doc.querySelector('header')?.offsetHeight ?? 0),
        });
      }
    }
  }
  const view = viewport((preview) => {
    const { doc } = preview;
    if (current?.doc !== doc) {
      const button = get('.theme-button', doc);
      button.addEventListener(
        'click',
        (event) => {
          event.stopImmediatePropagation();
          theme.initial = mode() === 'dark' ? 'light' : 'dark';
          sync();
        },
        true,
      );
    }
    current = preview;
    sync();
    preview.jump(section.value);
  });
  function activeTheme() {
    const initial = initialTheme();
    if (workshop.hasAttribute('data-embedded')) return initial;
    const styles = getComputedStyle(document.documentElement);
    const palette = palettes.find(
      (p) =>
        p.dark.bg === styles.getPropertyValue('--bg').trim() ||
        p.light.bg === styles.getPropertyValue('--bg').trim(),
    );
    if (
      palette &&
      styles.getPropertyValue('--bg').trim() !==
        initial[document.documentElement.dataset.theme as Mode].bg
    ) {
      initial.dark = { ...palette.dark };
      initial.light = { ...palette.light };
    }
    initial.initial = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
    return initial;
  }
  const start = activeTheme();
  section.addEventListener('change', () => {
    current?.doc.querySelector<HTMLDialogElement>('#source')?.close();
    current?.jump(section.value);
  });
  token.addEventListener('change', () => {
    sync();
    focusToken();
  });
  toggle('mode', (next) => {
    theme.initial = next as Mode;
    sync();
  });
  toggle('palette', (index) => {
    const p = palettes[Number(index)];
    theme.dark = { ...p.dark };
    theme.light = { ...p.light };
    base = structuredClone(theme);
    sync();
  });
  hex.addEventListener('input', () => edit(hex.value, true));
  hex.addEventListener('blur', sync);
  color.addEventListener('input', () => edit(color.value + value().slice(7)));
  slider('opacity', (amount) =>
    edit(
      value().slice(0, 7) +
        (amount === 100
          ? ''
          : Math.round((amount * 255) / 100)
              .toString(16)
              .padStart(2, '0')),
    ),
  );
  get('#ws-revert').addEventListener('click', () => edit(base[mode()][key()]));
  for (const k of sizeKeys)
    slider(k, (n) => {
      theme.dimensions[k] = n;
      paint();
      if (k === 'space' && section.value === 'home' && section.options.length > 1) {
        section.selectedIndex = 1;
        current?.jump(section.value);
      }
    });
  get('#ws-export').addEventListener('click', () => downloadTheme(theme));
  const picker = input('file');
  get('#ws-import').addEventListener('click', () => picker.click());
  picker.addEventListener('change', async () => {
    const file = picker.files?.[0];
    if (!file) return;
    try {
      if (file.size > 32000) throw Error('Oversize theme');
      theme = parseTheme(JSON.parse(await file.text()));
      base = structuredClone(theme);
      error.hidden = true;
      sync();
      if (workshop.hasAttribute('data-embedded'))
        picker.dispatchEvent(new Event('input', { bubbles: true }));
    } catch {
      error.hidden = false;
    } finally {
      picker.value = '';
    }
  });
  const reset = () => {
    change('colors');
    error.hidden = true;
    token.value = 'hot';
    section.value = 'home';
    theme = structuredClone(start);
    base = structuredClone(theme);
    current?.doc.querySelector<HTMLDialogElement>('#source')?.close();
    sync();
  };
  reset();
  return () => {
    reset();
    view.reset();
  };
}
