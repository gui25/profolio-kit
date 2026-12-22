// Loaded only by the template's hosted preview. User text never becomes HTML.
import { appearance, readSelection } from './config.ts';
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
  const submittedName = active.name || name?.textContent?.trim() || '';
  if (name && role) document.title = submittedName + ' — ' + role.textContent?.trim();
  if (active.name) {
    const brand = document.querySelector('.brand');
    if (brand)
      brand.setAttribute(
        'aria-label',
        brand.getAttribute('aria-label')?.replace('Alex Vale', () => active.name) ?? active.name,
      );
    if (!name) document.title = document.title.replace('Alex Vale', () => active.name);
  }
  const footer = document.querySelector('.footer-inner span');
  if (footer && active.name) footer.textContent = '© ' + active.name;
}
const back = document.createElement('a');
back.href = prefix.slice(0, -'preview/'.length) + root.lang + '/';
back.textContent = '← Profolio Kit';
back.style.cssText =
  'position:fixed;inset-inline-end:1rem;bottom:1rem;background:var(--text);color:var(--bg);border-radius:8px;box-shadow:0 5px 25px #0002;z-index:12;padding:12px 17px;font-size:14px;font-weight:600';
back.className = 'preview-return';
const mobile = matchMedia('(max-width: 795px)');
function placeReturnLink() {
  if (mobile.matches) {
    back.style.cssText =
      'display:block;padding:.65rem 5%;font-size:.8rem;font-weight:600;color:var(--text);background:var(--strip);border-bottom:1px solid var(--line)';
    document.body.prepend(back);
  } else {
    back.style.cssText = desktop;
    document.body.append(back);
  }
}
const desktop = back.style.cssText;
mobile.addEventListener('change', placeReturnLink);
placeReturnLink();
