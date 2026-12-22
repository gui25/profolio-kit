import { translation } from './site/content.ts';
import type { Site } from './site/schema.ts';
import { demo, codeDialog } from './visual/markup.ts';
import { escapeHtml as esc, monthYear, type Locale } from './profile.ts';
import { icon, logo, technologyList } from './icons.ts';

import { cover, showcase, reading, type Shelf } from './publishing/view.ts';

import type { DocumentEntry } from './publishing/content.ts';
import { entryPath } from './publishing/path.ts';
export interface PageContext {
  locale: Locale & { site: Site };
  locales: Locale[];
  shelf: Shelf;
  boot: string;
  detail?: { entry: DocumentEntry; html: string; next?: DocumentEntry };
}
function nav({ locale: { copy: t, id, site }, shelf, detail }: PageContext) {
  return (['home', ...site.sections.filter((k) => !site.hidden.includes(k))] as const)
    .filter((key) => (key !== 'portfolio' && key !== 'blog') || shelf[key].length)
    .map(
      (item) =>
        `<a href="${detail ? `/${id}/` : ''}#${item}" ${item === (detail?.entry.kind ?? 'home') ? 'aria-current="location"' : ''}>${esc(t[item])}</a>`,
    )
    .join('');
}

function header(context: PageContext) {
  const {
    locale: { copy: t, id, site },
    detail,
  } = context;
  return `<a class="skip" href="#main">${esc(t.skip)}</a>
   <header><div class="wrap header-inner">
    <a class="brand" href="${detail ? `/${id}/` : '#home'}" aria-label="${esc(site.name)} · ${esc(t.home)}">${site.logo ? '<img class="logo personal-logo" src="' + esc(site.logo) + '" alt="">' : logo}</a>
    <nav class="wide-nav" aria-label="${esc(t.navigation)}">${nav(context)}</nav>
    <div class="utilities">
     <button class="locale-button" data-dialog="languages" aria-haspopup="dialog" aria-label="${esc(t.languageMenu)}, ${esc(t.language)}">${icon('globe', site.icons)}<span dir="ltr">${id.slice(0, 2).toUpperCase()}</span>${icon('chevron', site.icons)}</button>
     <span class="divider"></span>
     <button class="icon-button theme-button" data-light="${esc(t.light)}" data-dark="${esc(t.dark)}" aria-label="${esc(t.light)}">${icon('sun', site.icons)}${icon('moon', site.icons)}</button>
     <button class="icon-button mobile-menu" data-dialog="navigation" aria-haspopup="dialog" aria-label="${esc(t.menu)}">${icon('menu', site.icons)}</button>
    </div>
   </div></header>`;
}

function cv({ id, copy: t, site }: PageContext['locale']) {
  if (site.hidden.includes('resume')) return '';
  const url = site.seo[id].resume;
  if (!url)
    return `<button type="button" data-print class="button secondary" aria-label="${esc(t.printCv)}">${icon('download', site.icons)}${esc(t.printCv)}</button>`;
  return `<a class="button secondary" href="${esc(url)}" download="${esc(site.name.replaceAll(' ', '-'))}-CV-${id}.pdf">${icon('download', site.icons)}${esc(t.cvAction)}</a>`;
}

function hero(locale: PageContext['locale'], featured?: DocumentEntry) {
  const { copy: t, site } = locale;
  const [first, ...last] = site.name.trim().split(/\s+/u);
  const project = site.hidden.includes('portfolio') ? undefined : featured;
  return `<section aria-labelledby="name" class="hero">
    <div class="wrap hero-inner${project ? '' : ' no-player'}">
     <div class="hero-copy">
      <p class="eyebrow">${icon('terminal', site.icons)}<span>${esc(t.role)}</span></p>
      <h1 id="name" dir="auto">${esc(first)}${last.length ? ' <br>' + esc(last.join(' ')) : ''}<span class="cursor" aria-hidden="true"></span></h1>
      <p class="intro">${esc(t.intro)}</p>
      <div class="actions">
       <a href="${site.hidden.includes('contact') ? 'mailto:' + esc(site.email) : '#contact'}" class="button primary" data-dialog="reach" aria-haspopup="dialog">${icon('email', site.icons)}<span class="regular-cta">${esc(t.contactAction)}</span> <span class="short-cta">${esc(t.contact)}</span></a>
       ${cv(locale)}
      </div>
      <div class="location">
       <span>${icon('pin', site.icons)}${esc(t.location)}</span><span class="divider"></span>
       <span dir="ltr" title="${esc(t.timeLabel)}">${icon('clock', site.icons)}<span class="sr-only">${esc(t.timeLabel)}</span><time id="local-time" data-zone="${esc(site.timezone)}" datetime="00:00">${esc(site.timezone)}</time></span>
      </div>
     </div>
     ${project ? `<a class="hero-project" href="${entryPath(locale.id, project)}">${cover(project, false)}<div><span>${esc(t.portfolio)} &nbsp; / &nbsp; <bdi>${esc(project.title)}</bdi></span><span>${esc(t.viewProject)} ↗</span></div></a>` : ''}
    </div>
   </section>
   ${site.hidden.includes('stack') || !site.stack.length ? '' : `<div class="tech-strip" id="tech"><ul class="wrap technologies" aria-label="${esc(t.technologies)}" dir="ltr">${technologyList(site.stack)}</ul></div>`}`;
}

function jobs({ copy: t, id, site }: PageContext['locale']) {
  const entries = site.jobs
    .map((work) => {
      const { summary, details, title } = translation(work.values, id);
      const date = (iso: string) =>
        !/^\d{4}-(?:0[1-9]|1[0-2])$/.test(iso)
          ? '…'
          : `<time datetime="${iso}">${esc(monthYear(id, iso))}</time>`;
      const text = esc(summary).replace(
        /(?:%\d+|\d+\s*%)/gu,
        '<bdi class="impact" dir="ltr">$&</bdi>',
      );
      return `<article class="position">
      <div class="company">
       <h3><bdi>${esc(work.company)}</bdi></h3>
       <p class="dates">${date(work.start)} <span>–</span> ${work.end ? date(work.end) : `<span class="current">${esc(t.present)}</span>`}</p>
      </div>
      <div class="description">
       <h4 dir="auto">${esc(title)}</h4>
       <p dir="auto">${text}</p>
       ${
         details.length || work.tech.length
           ? `<details>
        <summary><span class="when-closed">${esc(t.more)}</span><span class="when-open">${esc(t.less)}</span><span class="sr-only"> · ${esc(work.company)}</span>${icon('plus', site.icons)}</summary>
        <div class="job-details">
         <ul>${details.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>
         <p class="job-stack" dir="ltr">${work.tech.map(esc).join(' · ')}</p>
        </div>
       </details>`
           : ''
       }
      </div>
     </article>`;
    })
    .join('');
  return `<section id="experience" class="wrap section" aria-labelledby="history">
     <h2 id="history">${icon('branch', site.icons)}${esc(t.experience)}</h2>
     <div class="timeline">${entries}</div>
   </section>`;
}

function about({ site, id, copy: t }: PageContext['locale']) {
  const languages = site.languages
    .map((l) => {
      const level = translation(l.values, id);
      return `<div><dt>${esc(level.name)}</dt><dd>${esc(level.level)}</dd></div>`;
    })
    .join('');
  const education = site.schools
    .map(
      (row) =>
        `<div><dt>${esc(translation(row.values, id))}</dt><dd><bdi>${esc(row.name)}</bdi> <span dir="ltr">${esc(row.years)}</span></dd></div>`,
    )
    .join('');
  return `<section class="about section" id="about" aria-labelledby="bio-title">
     <div class="wrap biography">
       <div class="bio"><h2 id="bio-title">${icon('user', site.icons)}${esc(t.about)}</h2><p>${esc(t.bio)}</p></div>
       <div class="credentials">
        ${languages ? `<h3>${esc(t.languages)}</h3><dl class="languages">${languages}</dl>` : ''}
        ${education ? `<h3>${esc(t.education)}</h3><dl class="education">${education}</dl>` : ''}
       </div>
     </div>
   </section>`;
}

function contactLinks({ site, id, copy: t }: PageContext['locale']) {
  return `<div class="contact-actions">
      <div class="mail-pair">
       <a href="mailto:${esc(site.email)}" aria-label="${esc(t.email)} · ${esc(site.email)}">${icon('email', site.icons)} <bdi>${esc(site.email)}</bdi></a>
       <button class="icon-button" data-copy="${esc(site.email)}" data-success="${esc(t.copied)}" aria-label="${esc(t.copy)}">${icon('copy', site.icons)}${icon('check', site.icons)}</button>
      </div>
      ${site.linkedin ? `<a class="button secondary" href="${esc(site.linkedin)}" rel="noopener noreferrer" target="_blank">${icon('linkedin', site.icons)}${esc(site.texts[id].network)}</a>` : ''}
     </div>`;
}

function contact(locale: PageContext['locale']) {
  const { copy: t } = locale;
  return `<section class="contact section" id="contact" aria-labelledby="contact-heading">
    <div class="wrap">
     <h2 id="contact-heading">${esc(t.conversation)}</h2>
     <p>${esc(t.invitation)}</p>
     ${contactLinks(locale)}
     <div class="echo" aria-hidden="true"></div>
    </div>
   </section>`;
}

function footer({ copy: t, site }: PageContext['locale']) {
  return `<footer><div class="wrap footer-inner">
    <span dir="ltr">© ${esc(site.name)}</span>
    <a href="#home">${esc(t.back)}</a>
   </div></footer>`;
}

function dialogs(context: PageContext) {
  const { locale, locales, detail } = context;
  const { copy: t, id, site } = locale;
  const items = locales
    .map((other) => {
      const active = other.id === id;
      return `<a lang="${other.id}" hreflang="${other.id}" href="${detail ? entryPath(other.id, detail.entry) : `/${other.id}/`}" ${active ? 'aria-current="true"' : ''}>
     <bdi>${esc(other.copy.language)}</bdi>${active ? icon('check', site.icons) : ''}</a>`;
    })
    .join('');
  function dialog(id: string, title: string, body: string) {
    return `<dialog id="${id}" aria-labelledby="${id}-title">
    <div class="modal">
     <div class="modal-heading"><h2 id="${id}-title">${esc(title)}</h2>
      <form method="dialog"><button class="icon-button" aria-label="${esc(t.close)}">${icon('close', site.icons)}</button></form>
     </div>
     ${body}
    </div>
   </dialog>`;
  }
  return (
    `<noscript><details class="wrap"><summary>${esc(t.languageMenu)}</summary><div class="language-list">${items}</div></details></noscript>` +
    dialog('languages', t.languageMenu, `<div class="language-list">${items}</div>`) +
    dialog(
      'navigation',
      t.menu,
      `<nav aria-label="${esc(t.navigation)}">${nav(context)}</nav>${cv(locale)}`,
    ) +
    dialog('reach', t.conversation, `<p>${esc(t.invitation)}</p>${contactLinks(locale)}`)
  );
}

export function renderBody(context: PageContext, waveforms: string[] = []) {
  const { locale, detail, shelf } = context;
  const { site } = locale;
  const sections = {
    experience: () => jobs(locale),
    portfolio: () =>
      showcase(locale, { portfolio: shelf.portfolio, blog: [] }) +
      (site.hidden.includes('player') || !shelf.portfolio.some((p) => p.status === 'sample')
        ? ''
        : `<section class="sample-demo wrap" aria-label="${esc(locale.copy.demo.label)}"><div><p class="eyebrow">${esc(locale.copy.sample)} / Web Audio</p><h2>${esc(locale.copy.demo.label)}</h2></div>${demo(locale.copy, waveforms, site)}</section>`),
    blog: () => showcase(locale, { blog: shelf.blog, portfolio: [] }),
    about: () => about(locale),
    contact: () => contact(locale),
  };
  const content = detail
    ? reading(locale, detail.entry, detail.html, detail.next)
    : hero(locale, shelf.portfolio[0]) +
      site.sections
        .filter((k) => !site.hidden.includes(k))
        .map((k) => sections[k]())
        .join('');
  return `${header(context)}<main id="main">${content}</main>${footer(locale)}${dialogs(context)}${detail || site.hidden.includes('player') || site.hidden.includes('portfolio') || !shelf.portfolio.some((p) => p.status === 'sample') ? '' : codeDialog(locale.copy, site)}`;
}
