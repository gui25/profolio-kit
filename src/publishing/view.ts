import { icon } from '../icons.ts';
import { escapeHtml as esc, type Locale } from '../profile.ts';
import { entryPath } from './path.ts';
import type { Kind } from './content.ts';
import type { ListedEntry } from '../workshops/catalog.ts';

export type Shelf = Record<Kind, ListedEntry[]>;
const symbols: Record<string, string> = {
  studio: '<path d="M2 2h21c17 0 17 23 0 23h-7v-9h7a2.5 2.5 0 0 0 0-5H2ZM2 16h9v18H2Z"/>',
  themes:
    '<rect x="1" y="0" width="17" height="17" rx="6"/><circle cx="29" cy="9" r="9"/><path d="M1 19h17v8a8.5 8.5 0 0 1-17 0Z"/><rect x="21" y="19" width="17" height="17" rx="5"/>',
  i18n: '<circle cx="20" cy="18" r="13" fill="none" stroke="currentColor" stroke-width="3"/><ellipse cx="20" cy="18" rx="20" ry="6" transform="rotate(-30 20 18)" stroke="currentColor" stroke-width="3" fill="none"/>',
};
function mark(key: string) {
  return `<svg width="40" height="36" viewBox="0 0 40 36" aria-hidden="true" fill="currentColor">${symbols[key] ?? ''}</svg>`;
}
// The Studio cover illustrates an active text selection. The parent remains one link.
const selection = `<span class="selection"><svg viewBox="0 0 24 28" fill="var(--accent)" stroke="white" stroke-linejoin="round" stroke-width="1.5"><path d="M2 1.5 22 16l-10 1-5 9z"/></svg></span>`;
export function cover(entry: ListedEntry, lazy = true) {
  const branded =
    entry.status === 'sample' && entry.kind === 'portfolio' && Object.hasOwn(symbols, entry.slug);
  return `<div class="art ${branded ? 'art-' + entry.slug : ''}" dir="ltr" aria-hidden="true">
 ${entry.cover ? `<img width="1024" height="512" loading="${lazy ? 'lazy' : 'eager'}" alt="" src="${esc(entry.cover)}" decoding="async">` : ''}
 ${branded || !entry.cover ? `<span class="art-title">${branded ? mark(entry.slug) : ''}${esc(entry.title)}${branded && entry.slug === 'studio' ? selection : ''}</span>` : ''}</div>`;
}
export function byline({ id, copy: t }: Locale, entry: ListedEntry) {
  const date = Intl.DateTimeFormat(id, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    calendar: 'gregory',
    timeZone: 'UTC',
  }).format(new Date(entry.date));
  return `<span class="byline">${entry.status === 'sample' ? `<span>${esc(t.sample)}</span>` : ''}<time datetime="${entry.date}">${esc(date)}</time></span>`;
}
export function card(locale: Locale, entry: ListedEntry) {
  const href = entryPath(locale.id, entry);
  const project = entry.kind === 'portfolio';
  const title = `<h3 lang="${entry.headingLocale ?? entry.locale}" dir="auto">${esc(entry.title)}</h3>`;
  const text = `<p dir="auto" lang="${entry.headingLocale ?? entry.locale}">${esc(entry.description)}</p>`;
  if (!project)
    return `<a class="story" href="${href}">${cover(entry)}${byline(locale, entry)}${title}${text}</a>`;
  return `<div class="spotlight">
  <a tabindex="-1" aria-hidden="true" href="${href}">${cover(entry)}</a>
  <div class="spot-copy">${byline(locale, entry)}${title}${text}
    <div class="technames" dir="auto">${entry.tags.map(esc).join(' · ')}</div>
    <a class="button secondary" href="${href}">${icon('folder', locale.site?.icons)}${esc(locale.copy.viewProject)}<span class="sr-only"> · ${esc(entry.title)}</span></a>
  </div>
 </div>`;
}
export function showcase(locale: Locale, { portfolio, blog }: Shelf) {
  const t = locale.copy;
  const projects = portfolio.length
    ? `<section id="portfolio" class="gallery section" aria-labelledby="portfolio-heading" ${portfolio[0].status === 'sample' ? 'data-nosnippet' : ''}>
 <div class="wrap">
 <div class="collection-heading"><h2 id="portfolio-heading">${icon('folder', locale.site?.icons)}${esc(t.portfolio)}</h2>
 ${
   portfolio.length > 1
     ? `<div class="project-switch" aria-label="${esc(t.portfolio)}" role="group">
 ${portfolio.map((item, i) => `<a id="pick-${item.slug}" href="${entryPath(locale.id, item)}" data-slug="${item.slug}" aria-controls="project-${item.slug}" ${i === 0 ? 'aria-current="true"' : ''}><bdi>${esc(item.title)}</bdi></a>`).join('')}
 </div>`
     : ''
 }</div>
 ${portfolio.map((item, i) => `<div id="project-${item.slug}" class="project-frame" ${i ? 'hidden' : ''}>${card(locale, item)}</div>`).join('')}
 </div></section>`
    : '';
  const articles = blog.length
    ? `<section id="blog" class="section wrap" aria-labelledby="blog-heading" ${blog[0].status === 'sample' ? 'data-nosnippet' : ''}>
 <h2 id="blog-heading">${icon('book', locale.site?.icons)}${esc(t.blog)}</h2>
 <div class="story-list">${blog.map((entry) => card(locale, entry)).join('')}</div>
 </section>`
    : '';
  return projects + articles;
}

export function reading(
  locale: Locale,
  entry: ListedEntry,
  html: string,
  next?: ListedEntry,
  workshop?: { panel: string; links: string },
) {
  const { copy: t, id } = locale;
  const project = entry.kind === 'portfolio';
  const back =
    '/' +
    id +
    '/' +
    (locale.site?.hidden.includes(entry.kind)
      ? ''
      : (project ? '?project=' + entry.slug : '') + '#' + entry.kind);
  const homeLink = `<a class="section-link" href="${back}">${icon(project ? 'folder' : 'book', locale.site?.icons)}${esc(t[entry.kind])}</a>`;
  const ext = (url: string, title: string) =>
    url
      ? `<a class="button secondary" href="${esc(url)}" rel="noopener noreferrer" target="_blank">${esc(title)}</a>`
      : '';
  return `<article class="reading wrap" aria-labelledby="entry-title">
 <div class="measure">
 <div class="entry-top">${homeLink}${byline(locale, entry)}</div>
 <h1 id="entry-title" lang="${entry.headingLocale ?? entry.locale}" dir="auto">${esc(entry.title)}</h1>
 <p class="deck" lang="${entry.headingLocale ?? entry.locale}" dir="auto">${esc(entry.description)}</p>
 <div class="technames" dir="auto">${entry.tags.map(esc).join(' · ')}</div>
 ${entry.url || entry.repository ? `<div class="outbound">${ext(entry.url, t.visit)}${ext(entry.repository, t.demo.code)}</div>` : ''}
 </div>
 ${workshop?.panel || (entry.cover ? cover(entry, false) : '')}
 <div class="prose measure" lang="${entry.locale}" dir="${['fa', 'ar', 'he'].includes(entry.locale) ? 'rtl' : 'ltr'}" data-copy-label="${esc(t.copyCode)}" data-copied-label="${esc(t.codeCopied)}">${html}</div>
 ${workshop?.links ?? ''}
 <div class="read-more measure">
 ${homeLink}
 ${next ? `<a class="sibling" href="${entryPath(id, next)}"><span>${esc(project ? t.nextProject : t.nextArticle)}</span><bdi>${esc(next.title)}</bdi></a>` : ''}
 </div>
 </article>`;
}
