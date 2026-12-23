import { get } from '../ui/dom.ts';
import type { Appearance } from '../site/theme.ts';

export const workshop = get('.workshop, .sample-demo');
export const input = (id: string) => get<HTMLInputElement>('#ws-' + id, workshop);
export const select = (id: string) => get<HTMLSelectElement>('#ws-' + id, workshop);
export const initialTheme = (): Appearance =>
  JSON.parse(get('.ws-controls', workshop).dataset.themeValues!);

export function choose(key: string, value: string) {
  for (const button of workshop.querySelectorAll<HTMLButtonElement>('button[data-' + key + ']')) {
    button.setAttribute('aria-pressed', String(button.dataset[key] === value));
  }
}

export function toggle(key: string, update: (value: string) => void) {
  for (const button of workshop.querySelectorAll<HTMLButtonElement>('button[data-' + key + ']')) {
    button.addEventListener('click', () => {
      const value = button.dataset[key]!;
      choose(key, value);
      update(value);
    });
  }
}

export function panes(onChange?: (name: string) => void) {
  const change = (name: string) => {
    choose('pane', name);
    for (const btn of workshop.querySelectorAll<HTMLElement>('[data-pane]')) {
      const key = btn.dataset.pane!;
      get('#ws-' + key, workshop).hidden = key !== name;
    }
    onChange?.(name);
  };
  toggle('pane', change);
  return change;
}

export function displayRange(el: HTMLInputElement) {
  const value = el.value + el.dataset.unit;
  el.setAttribute('aria-valuetext', value);
  get<HTMLOutputElement>('output', el.parentElement!).value = value;
}

export function slider(id: string, update: (n: number) => void) {
  const control = input(id);
  displayRange(control);
  control.addEventListener('input', () => {
    displayRange(control);
    update(control.valueAsNumber);
  });
}

export function setValue(id: string, value: number) {
  const el = input(id);
  el.valueAsNumber = value;
  displayRange(el);
}
