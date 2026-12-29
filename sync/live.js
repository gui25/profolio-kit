import { updateMetadata } from './metadata.js';
import { applyPage, applyPortrait, bindFace } from './native.js';
import { normalize } from './designer/state.js';
const script = document.querySelector('script[data-live]');
const lang = document.documentElement.lang;
try {
  const state = document.getElementById('public-edition');
  const res = state
    ? null
    : await fetch(script.dataset.live, { credentials: 'omit', cache: 'no-store' });
  if (state || res.ok) {
    const data = normalize(state ? JSON.parse(state.textContent) : await res.json());
    const view = lang === data.lang ? data : data.translations?.[lang];
    if (data.favicon) {
      const icon = document.createElement('link');
      icon.rel = 'icon';
      icon.href = data.favicon;
      document.querySelectorAll('link[rel=icon]').forEach((node) => node.remove());
      document.head.append(icon);
    }
    if (view?.jobs) {
      const detail =
        document.querySelector('.prose') || /[?&](post|project)=/.test(location.search);
      const rich =
        detail || view.sections?.some((s) => s.content) || view.projects?.some((p) => p.cardBlock)
          ? await import('./rich.js')
          : null;
      const publishedTitle = document.title;
      const description = document.querySelector('meta[name="description"]');
      const publishedDescription = description?.content;

      applyPage(document, view, data.posts, location.pathname, false, null, rich);
      if (data.portrait && !document.querySelector('.studio-face'))
        applyPortrait(document, view, data.portrait);
      if (
        state ||
        document.querySelector('[data-studio-project],[data-studio-experience],[data-studio-page]')
      ) {
        document.title = publishedTitle;
        if (description) description.content = publishedDescription;
      } else if (!document.querySelector('[data-studio-article]'))
        updateMetadata(document, data, location);
    }
  }
} catch {
  /* The generated site stays usable if the store is unreachable. */
}
// Query-based articles use the listing shell after its results have been
// replaced. The theme and navigation controls still need to be mounted.
if (document.querySelector('.listing')) import('./listing.js');

bindFace(document.querySelector('.studio-face'));
