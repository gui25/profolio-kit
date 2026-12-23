import { applyPage } from './native.js';
import { normalize } from './designer/state.js';
const script = document.querySelector('script[data-live]');
const lang = document.documentElement.lang;
try {
  const res = await fetch(script.dataset.live, { credentials: 'omit', cache: 'no-store' });
  if (res.ok) {
    const data = normalize(await res.json());
    const view = lang === data.lang ? data : data.translations?.[lang];
    if (view?.jobs) {
      const detail =
        document.querySelector('.prose') || /[?&](post|project)=/.test(location.search);
      const rich = detail ? await import('./rich.js') : null;
      applyPage(document, view, data.posts, location.pathname, false, null, rich);
    }
  }
} catch {
  /* The generated site stays usable if the store is unreachable. */
}
if (document.querySelector('#results')) import('./listing.js');
