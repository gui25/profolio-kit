import { updateMetadata } from './metadata.js';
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
      updateMetadata(document, data, location);
    }
  }
} catch {
  /* The generated site stays usable if the store is unreachable. */
}
// Query-based articles use the listing shell after its results have been
// replaced. The theme and navigation controls still need to be mounted.
if (document.querySelector('.listing')) import('./listing.js');
