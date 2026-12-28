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
// A newly published default supersedes a previous visit. Keep the visitor's
// next explicit choice across navigation until the site default changes again.
const html = document.documentElement;
const initial = html.dataset.theme;
if (initial === 'light' || initial === 'dark') {
  html.dataset.siteTheme = initial;
  if (preferences.read('theme-default') !== initial) {
    preferences.save('theme', initial);
    preferences.save('theme-default', initial);
  } else {
    const theme = preferences.read('theme');
    if (theme === 'light' || theme === 'dark') html.dataset.theme = theme;
  }
}
