import { chooseLocale } from './language.ts';
import { preferences } from './settings.ts';

// Only the root negotiates the language. Shared localized URLs always win.
const root = document.documentElement.dataset.root || '/';
if (location.pathname === root || location.pathname === root + 'index.html') {
  const current = document.documentElement.lang;
  const supported = Array.from(
    document.querySelectorAll<HTMLLinkElement>('link[hreflang]:not([hreflang="x-default"])'),
    (l) => l.hreflang,
  );
  const saved = preferences.read('locale');
  const wanted = chooseLocale(
    supported,
    saved ? [saved, ...navigator.languages] : navigator.languages,
  );
  if (wanted !== current) location.replace(root + wanted + '/' + location.search + location.hash);
}
const theme = preferences.read('theme');
if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
