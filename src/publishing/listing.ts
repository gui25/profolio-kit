import { escapeHtml as esc, type Locale } from '../profile.ts';
import { icon } from '../icons.ts';
import type { Site } from '../site/schema.ts';
import type { Shelf } from './view.ts';

export const collections = ['experience', 'portfolio', 'blog'] as const;
export type Collection = (typeof collections)[number];
export const previewLimit = 3;

export function listingPath(id: string, section: Collection) {
  return `/${id}/${section}/`;
}
export function availableCollections(site: Site, shelf: Shelf) {
  return collections.filter(
    (key) =>
      !site.hidden.includes(key) && (key === 'experience' ? site.jobs.length : shelf[key].length),
  );
}
export function viewMore({ copy: t, id }: Locale, key: Collection) {
  return `<div class="browse"><a class="button secondary" href="${listingPath(id, key)}">${esc(t.viewMore)}<span class="sr-only"> · ${esc(t[key])}</span><span class="go" aria-hidden="true">→</span></a></div>`;
}

export function listing(
  { site, id, copy: t }: Locale & { site: Site },
  shelf: Shelf,
  key: Collection,
  items: string,
) {
  const history = key === 'experience';
  const tags = history ? site.jobs.map((job) => job.tech) : shelf[key].map((post) => post.tags);
  const options = [...new Set(tags.flat())].sort(new Intl.Collator(id, { numeric: true }).compare);
  const count = new Intl.NumberFormat(id).format(tags.length);
  const siblings = availableCollections(site, shelf);
  const symbols = { experience: 'branch', blog: 'book', portfolio: 'folder' } as const;
  return `<section class="listing wrap" aria-labelledby="list-title">
   <a class="list-back" href="/${id}/#${key}"><span class="go" aria-hidden="true">←</span>${esc(t.home)}</a>
   <div class="list-heading">
    <h1 id="list-title">${esc(t[key])}</h1>
    ${siblings.length > 1 ? `<nav aria-label="${esc(t.navigation)}" class="list-links">${siblings.map((section) => `<a href="${listingPath(id, section)}" ${section === key ? 'aria-current="page"' : ''}>${icon(symbols[section], site.icons)}${esc(t[section])}</a>`).join('')}</nav>` : ''}
   </div>
   <div class="list-filter" role="search" hidden>
    <label><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
     <input id="list-query" type="search" aria-label="${esc(t.listSearch)}" placeholder="${esc(t.listSearch)}" autocomplete="off"></label>
    ${options.length ? `<select id="list-tag" aria-label="${esc(history ? t.listTech : t.listTags)}"><option value="">${esc(t.listAll)} · ${esc(history ? t.listTech : t.listTags)}</option>${options.map((tag) => `<option dir="auto" value="${esc(tag)}">${esc(tag)}</option>`).join('')}</select>` : ''}
    <output aria-live="polite" dir="ltr">${count} / ${count}</output>
   </div>
   <div class="list-empty" hidden><p>${esc(t.listEmpty)}</p><button type="button" class="button secondary">${esc(t.listReset)}</button></div>
   <div class="${history ? 'timeline' : 'story-list'}" id="results">${items}</div>
 </section>`;
}
