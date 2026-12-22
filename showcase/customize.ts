// Loaded only by the template's hosted preview. User text never becomes HTML.
import { appearance, readSelection } from './config.ts';
import { profile } from '../src/profile.ts';
import { themeCss } from '../src/site/theme.ts';
const root = document.documentElement;
const prefix = root.dataset.root ?? '/';
const active = readSelection(prefix);
if (active) {
  const theme = document.createElement('style');
  theme.textContent = themeCss(appearance(active.palette, active.mode));
  document.head.append(theme);
  root.dataset.theme = active.mode;
  const name = document.querySelector('#name');
  if (name && active.name) {
    const [first, ...last] = active.name.split(/\s+/);
    const dot = document.createElement('span');
    dot.className = 'cursor';
    name.replaceChildren(first);
    if (last.length) name.append(' ', document.createElement('br'), last.join(' '));
    name.append(dot);
  }
  const role = document.querySelector('.hero-copy .eyebrow span');
  if (role && active.role && root.lang === active.language) role.textContent = active.role;
  // Carry the visitor's setup into the sample editor, including its reset state.
  const nameField = document.querySelector<HTMLInputElement>('#ws-name');
  const roleField = document.querySelector<HTMLInputElement>('#ws-role');
  if (nameField && active.name) nameField.defaultValue = active.name;
  if (roleField && active.language === root.lang && active.role)
    roleField.defaultValue = active.role;
  const submittedName = active.name || profile.name;
  if (name && role) document.title = submittedName + ' — ' + role.textContent?.trim();
  if (active.name) {
    const brand = document.querySelector('.brand');
    if (brand)
      brand.setAttribute(
        'aria-label',
        brand.getAttribute('aria-label')?.replace(profile.name, () => active.name) ?? active.name,
      );
    if (!name) document.title = document.title.replace(/[^·]+$/u, () => ' ' + active.name);
  }
  const footer = document.querySelector('.footer-inner span');
  if (footer && active.name) footer.textContent = '© ' + active.name;
}
