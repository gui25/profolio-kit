import {
  listing,
  listingPath,
  previewLimit,
  viewMore,
  type Collection,
} from './publishing/listing.ts';
import guide from './site/guide.json' with { type: 'json' };
import { translation } from './site/content.ts';
import type { Site } from './site/schema.ts';
import { demo, codeDialog } from './visual/markup.ts';
import { escapeHtml as esc, isStarter, monthYear, type Locale } from './profile.ts';
import { icon, kitLogo, logo, technologyList } from './icons.ts';

import { card, cover, showcase, reading, type Shelf } from './publishing/view.ts';

import type { DocumentEntry } from './publishing/content.ts';
import { entryPath } from './publishing/path.ts';
export interface PageContext {
  locale: Locale & { site: Site };
  locales: Locale[];
  shelf: Shelf;
  boot: string;
  collection?: Collection;
  detail?: {
    entry: DocumentEntry;
    html: string;
    next?: DocumentEntry;
    workshop?: { panel: string; links: string };
  };
}
const hasContact = (site: Site) => Boolean(site.email || site.linkedin);
const showContact = (site: Site) => hasContact(site) || isStarter(site);
function exampleGuide(id: string) {
  return guide[id as keyof typeof guide] ?? guide.en;
}
function nav({ locale: { copy: t, id, site }, shelf, detail, collection }: PageContext) {
  return (['home', ...site.sections.filter((k) => !site.hidden.includes(k))] as const)
    .filter((key) => key !== 'contact' || showContact(site))
    .filter((key) => (key !== 'portfolio' && key !== 'blog') || shelf[key].length)
    .map(
      (item) =>
        `<a href="${detail || collection ? `/${id}/` : ''}#${item}" ${item === (detail?.entry.kind ?? collection ?? 'home') ? 'aria-current="location"' : ''}>${esc(t[item])}</a>`,
    )
    .join('');
}

function header(context: PageContext) {
  const {
    locale: { copy: t, id, site },
    detail,
    collection,
  } = context;
  return `<a class="skip" href="#main">${esc(t.skip)}</a>
   <header><div class="wrap header-inner">
    <a class="brand" href="${detail || collection ? `/${id}/` : '#home'}" aria-label="${esc(site.name)} · ${esc(t.home)}">${site.logo ? '<img class="logo personal-logo" src="' + esc(site.logo) + '" alt="">' : isStarter(site) ? kitLogo : logo}</a>
    <nav class="wide-nav" aria-label="${esc(site.name)} · ${esc(t.navigation)}">${nav(context)}</nav>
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

// Small vector studies of the eight Studio layouts, with no scripts or remote assets.
function studioGallery(locale: PageContext['locale']) {
  if (!isStarter(locale.site)) return '';
  const repeat = (count: number, draw: (i: number) => string) =>
    Array.from({ length: count }, (_, i) => draw(i)).join('');
  const orange = '#ff743d';
  const previews = {
    Signature: `<rect width="320" height="180" fill="#101011"/>
      <g fill="#19131c" stroke="${orange}" transform="translate(228 90) rotate(-32)">
        ${repeat(15, (i) => `<ellipse rx="29" ry="50" transform="translate(${6 * i - 42} ${Math.round(15 * Math.sin(i / 2))}) rotate(${8 * i})"/>`)}
      </g>
      <path d="M22 60h24" stroke="${orange}" stroke-width="4"/>
      <text x="20" y="97" fill="white" font-size="26" font-weight="700" letter-spacing="-1.5">Profolio Kit<tspan fill="${orange}">.</tspan></text>
      <path d="M22 115h96m-96 7h75" stroke="#858589" stroke-width="2"/>`,
    Monograph: `<rect width="320" height="180" fill="#f6f2e7"/>
      <path d="M20 20h280M20 23h280" stroke="#241c16"/>
      <clipPath id="studio-arch"><path d="M207 159V87a46 46 0 0 1 92 0v72Z"/></clipPath>
      <g clip-path="url(#studio-arch)"><rect x="205" y="39" width="95" height="120" fill="#222122"/>
      <path d="${repeat(17, (i) => `M200 ${76 + 5 * i}Q226 ${12 + 8 * i} 253 ${80 + 4 * i}T306 ${55 + 3 * i}`)}" stroke="${orange}" fill="none"/></g>
      <path d="M21 85v74" stroke="${orange}" stroke-width="3"/>
      <text x="31" y="130" font-family="Georgia,serif" font-size="35" font-style="italic" letter-spacing="-2" fill="#241c16">Profolio Kit</text>`,
    Obsidian: `<rect width="320" height="180" fill="#08080c"/>
      <radialGradient id="studio-sun"><stop offset=".38" stop-color="#ffdda1"/><stop offset=".56" stop-color="${orange}"/><stop offset="1" stop-color="#08080c"/></radialGradient>
      <circle cx="160" cy="66" r="78" fill="url(#studio-sun)"/><circle cx="160" cy="66" r="37" fill="#08080c"/>
      <path d="M0 86h320v94H0z" fill="#08080c"/>
      <path d="${repeat(9, (i) => `M${110 + 5 * i} ${87 + i * 3}h${100 - 10 * i}`)}" stroke="${orange}"/>
      <text x="160" y="148" text-anchor="middle" fill="#fff8ec" font-family="Georgia,serif" font-size="21" letter-spacing="2">PROFOLIO KIT</text>`,
    Canvas: `<rect width="320" height="180" fill="#fff9ef"/>
      <g transform="translate(82 90) rotate(-5)"><rect x="-57" y="-46" width="124" height="104" rx="24"/>
      <rect x="-62" y="-52" width="124" height="104" rx="24" fill="#fbe6ac" stroke="black" stroke-width="2"/>
      <circle cx="31" cy="-20" r="27" fill="#ab9bfd"/>
      <g fill="${orange}" transform="translate(-7 2)">${repeat(7, (i) => `<ellipse rx="13" ry="48" transform="rotate(${26 * i})"/>`)}<circle r="15" fill="#191716"/></g></g>
      <rect x="171" y="51" width="48" height="14" rx="7" fill="#e0d6fd" stroke="black"/>
      <text x="170" y="102" font-size="26" font-weight="900" letter-spacing="-1.7">Profolio Kit</text>
      <path d="M172 118h100m-100 6h78" stroke="#211c1b" stroke-width="2"/>`,
    Structure: `<rect width="320" height="180" fill="#f4f5f6"/>
      <path d="M20 24h280" stroke="black" stroke-width="3"/><path d="M20 47h120" stroke="${orange}" stroke-width="7"/>
      <text x="18" y="89" font-size="29" font-weight="900" letter-spacing="-2">PROFOLIO<tspan x="18" dy="27">KIT</tspan></text>
      <rect x="166" y="44" width="134" height="114" fill="#1629cb"/>
      ${repeat(8, (i) => `<path d="M183 ${119 - i * 8}l44 -17 54 18 -44 18Z" fill="${i === 5 ? orange : '#1629cb'}" stroke="white"/>`)}`,
    Console: `<rect width="320" height="180" fill="#07100f"/>
      <path fill="none" stroke="#83fcba" d="M20 52V42h10m84 0h10v10m0 76v10h-10m-84 0H20v-10"/>
      <path fill="none" stroke="${orange}" d="${repeat(14, (i) => `M20 ${70 + 4 * i}q25 12 40 ${-11 + i}t28 -1t36 1`)}"/>
      <text x="152" y="98" font-family="monospace" fill="#ccffe6" font-size="18">Profolio Kit<tspan fill="${orange}">_</tspan></text>
      <path d="M152 112h97m-97 6h63" stroke="#76ae96"/>`,
    Prism: `<linearGradient id="studio-glass" x2="1" y2=".6"><stop stop-color="#ffdaca"/><stop offset=".6" stop-color="#dad6ff"/><stop offset="1" stop-color="#afa3ff"/></linearGradient>
      <rect width="320" height="180" fill="url(#studio-glass)"/>
      <rect x="15" y="20" width="290" height="140" rx="16" fill="white" fill-opacity=".45" stroke="white"/>
      <text x="30" y="98" font-size="23" font-weight="700" letter-spacing="-1" fill="#231833">Profolio Kit</text>
      ${repeat(10, (i) => `<rect x="${174 + i * 3}" y="51" width="78" height="78" rx="20" transform="rotate(${6 * i} 227 90)" fill="url(#studio-glass)" fill-opacity=".6" stroke="white"/>`)}`,
    Essence: `<rect width="320" height="180" fill="white"/><circle cx="160" cy="63" r="44" fill="#edece5"/><circle cx="160" cy="53" r="20" fill="${orange}"/>
      <path d="${repeat(8, (i) => `M111 ${68 + i * 3}q24 -10 49 0t49 0`)}" stroke="#28382c" fill="none"/>
      <text x="160" y="144" text-anchor="middle" font-family="Georgia,serif" font-size="26" letter-spacing="-1" fill="#23312b">Profolio Kit</text>`,
  };
  const items = Object.entries(previews)
    .map(
      ([
        name,
        art,
      ]) => `<a href="/designer/?lang=${encodeURIComponent(locale.id)}&amp;theme=${name.toLowerCase()}" translate="no">
    <svg viewBox="0 0 320 180" width="320" height="180" aria-hidden="true" direction="ltr">${art}</svg>
    <span><bdi>${name}</bdi><b aria-hidden="true">↗</b></span>
  </a>`,
    )
    .join('');
  return `<section class="studio-gallery wrap section" aria-labelledby="studio-heading">
    <p class="eyebrow">${esc(exampleGuide(locale.id).title)}</p>
    <h2 id="studio-heading" translate="no">Studio</h2>
    <div class="studio-grid">${items}</div>
  </section>`;
}

function hero(locale: PageContext['locale'], featured?: DocumentEntry) {
  const { copy: t, site } = locale;
  const [first, ...last] = isStarter(site) ? [site.name] : site.name.trim().split(/\s+/u);
  const project = site.hidden.includes('portfolio') ? undefined : featured;
  const primary = isStarter(site)
    ? `<a class="button primary" href="/designer/?lang=${encodeURIComponent(locale.id)}" dir="ltr" translate="no">Studio <span aria-hidden="true">↗</span></a>`
    : hasContact(site)
      ? `<a href="${site.hidden.includes('contact') ? (site.email ? 'mailto:' + esc(site.email) : esc(site.linkedin)) : '#contact'}" class="button primary" data-dialog="reach" aria-haspopup="dialog">${icon(site.email ? 'email' : 'linkedin', site.icons)}<span class="regular-cta">${esc(t.contactAction)}</span> <span class="short-cta">${esc(t.contact)}</span></a>`
      : project
        ? `<a class="button primary" href="#portfolio">${icon('folder', site.icons)}${esc(t.portfolio)}</a>`
        : '';
  return `<section aria-labelledby="name" class="hero">
    <div class="wrap hero-inner${project ? '' : ' no-player'}">
     <div class="hero-copy">
      <p class="eyebrow">${icon('terminal', site.icons)}<span>${esc(t.role)}</span></p>
      <h1 id="name" dir="auto" translate="no">${esc(first)}${last.length ? ' <br>' + esc(last.join(' ')) : ''}<span class="cursor" aria-hidden="true"></span></h1>
      <p class="intro">${esc(t.intro)}</p>
      <div class="actions">
       ${primary}
       ${cv(locale)}
      </div>
      <div class="location">
       ${
         isStarter(site)
           ? `<span>${icon('globe', site.icons)}${esc(exampleGuide(locale.id).languages)}</span><span class="divider"></span>
       <span dir="ltr" translate="no">${icon('code', site.icons)}MIT</span>`
           : `<span>${icon('pin', site.icons)}${esc(t.location)}</span><span class="divider"></span>
       <span dir="ltr" title="${esc(t.timeLabel)}">${icon('clock', site.icons)}<span class="sr-only">${esc(t.timeLabel)}</span><time id="local-time" data-zone="${esc(site.timezone)}" datetime="00:00">${esc(site.timezone)}</time></span>`
       }
      </div>
     </div>
     ${project ? `<a class="hero-project" href="${entryPath(locale.id, project)}">${cover(project, false)}<div><span>${esc(t.portfolio)} &nbsp; / &nbsp; <bdi>${esc(project.title)}</bdi></span><span>${esc(t.viewProject)} ${icon('arrow', site.icons)}</span></div></a>` : ''}
    </div>
   </section>
   ${site.hidden.includes('stack') || !site.stack.length ? '' : `<div class="tech-strip" id="tech"><ul class="wrap technologies" translate="no" aria-label="${esc(t.technologies)}" dir="ltr">${technologyList(site.stack)}</ul></div>`}`;
}

function jobs(locale: PageContext['locale'], full = false) {
  const { copy: t, id, site } = locale;
  const companyHeading = full ? 'h2' : 'h3';
  const roleHeading = full ? 'h3' : 'h4';
  const entries = site.jobs
    .map((work, index) => {
      const { summary, details, title } = translation(work.values, id);
      const date = (iso: string) =>
        !/^\d{4}-(?:0[1-9]|1[0-2])$/.test(iso)
          ? '…'
          : `<time datetime="${iso}">${esc(monthYear(id, iso))}</time>`;
      const text = esc(summary).replace(
        /(?:%\d+|\d+\s*%)/gu,
        '<bdi class="impact" dir="ltr">$&</bdi>',
      );
      return `<article class="position" ${full ? 'data-tags="' + esc(JSON.stringify(work.tech)) + '"' : index >= previewLimit ? 'data-print-only' : ''}>
      <div class="company">
       <${companyHeading}><bdi>${esc(work.company)}</bdi></${companyHeading}>
       ${work.start ? `<p class="dates">${date(work.start)} <span>–</span> ${work.end ? date(work.end) : `<span class="current">${esc(t.present)}</span>`}</p>` : isStarter(site) ? `<p class="dates">${esc(t.sample)} · ${String(index + 1).padStart(2, '0')}</p>` : ''}
      </div>
      <div class="description">
       <${roleHeading} dir="auto">${esc(title)}</${roleHeading}>
       <p dir="auto">${text}</p>
       ${
         details.length || work.tech.length
           ? `<details>
        <summary><span class="when-closed">${esc(t.more)}</span><span class="when-open">${esc(t.less)}</span><span class="sr-only"> · ${esc(work.company)}</span>${icon('plus', site.icons)}</summary>
        <div class="job-details">
         <ul>${details.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>
         <p class="job-stack" dir="ltr" translate="no">${work.tech.map(esc).join(' · ')}</p>
        </div>
       </details>`
           : ''
       }
      </div>
     </article>`;
    })
    .join('');
  if (full) return entries;
  return `<section id="experience"  class="wrap section" aria-labelledby="history">
     <h2 id="history">${icon('branch', site.icons)}${esc(t.experience)}</h2>
     <div class="timeline">${entries}</div>${entries ? viewMore(locale, 'experience') : ''}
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
       <div class="bio"><h2 id="bio-title">${icon(isStarter(site) ? 'layers' : 'user', site.icons)}${esc(t.about)}</h2><p>${esc(t.bio)}</p></div>
       <div class="credentials">
        ${
          isStarter(site) && !languages && !education
            ? `<h3 translate="no">Profolio Kit</h3><dl>
          <div><dt>${esc(t.portfolio)} + ${esc(t.blog)}</dt><dd dir="ltr">MDX</dd></div>
          <div><dt>SEO</dt><dd dir="ltr">HTML + JSON-LD</dd></div>
          <div><dt translate="no">Studio</dt><dd dir="ltr" translate="no">localhost · Vercel</dd></div>
        </dl>`
            : ''
        }
        ${languages ? `<h3>${esc(t.languages)}</h3><dl class="languages">${languages}</dl>` : ''}
        ${education ? `<h3>${esc(t.education)}</h3><dl class="education">${education}</dl>` : ''}
       </div>
     </div>
   </section>`;
}

function contactLinks({ site, id, copy: t }: PageContext['locale']) {
  return `<div class="contact-actions">
      ${
        site.email
          ? `<div class="mail-pair">
       <a href="mailto:${esc(site.email)}" aria-label="${esc(t.email)} · ${esc(site.email)}">${icon('email', site.icons)} <bdi>${esc(site.email)}</bdi></a>
       <button class="icon-button" data-copy="${esc(site.email)}" data-success="${esc(t.copied)}" aria-label="${esc(t.copy)}">${icon('copy', site.icons)}${icon('check', site.icons)}</button>
      </div>`
          : ''
      }
      ${site.linkedin ? `<a class="button secondary" href="${esc(site.linkedin)}" rel="noopener noreferrer" target="_blank">${icon('linkedin', site.icons)}${esc(site.texts[id].network)}</a>` : ''}
     </div>`;
}

export function setupCommand(locale: PageContext['locale']) {
  const { copy: t } = locale;
  return `<div class="setup-command">
     <code dir="ltr" translate="no"><span aria-hidden="true">$</span><bdi>npm run studio</bdi></code>
     <button type="button" class="icon-button" data-copy="npm run studio" data-success="${esc(t.codeCopied)}" aria-label="${esc(t.copyCode)}">${icon('copy', locale.site.icons)}${icon('check', locale.site.icons)}</button>
     </div>`;
}

function contact(locale: PageContext['locale']) {
  const { copy: t } = locale;
  if (!showContact(locale.site)) return '';
  return `<section class="contact section" id="contact" aria-labelledby="contact-heading">
    <div class="wrap">
     <h2 id="contact-heading">${esc(t.conversation)}</h2>
     <p>${esc(t.invitation)}</p>
     ${
       !hasContact(locale.site)
         ? `<div class="contact-actions" data-setup>${setupCommand(locale)}</div>`
         : contactLinks(locale)
     }
     <div class="echo" aria-hidden="true"></div>
    </div>
   </section>`;
}

function footer({ copy: t, site }: PageContext['locale']) {
  return `<footer><div class="wrap footer-inner">
    <span dir="ltr" translate="no">© ${esc(site.name)}</span>
    <a href="#home">${esc(t.back)}</a>
   </div></footer>`;
}

function dialogs(context: PageContext) {
  const { locale, locales, detail, collection } = context;
  const { copy: t, id, site } = locale;
  const items = locales
    .map((other) => {
      const active = other.id === id;
      return `<a translate="no" lang="${other.id}" hreflang="${other.id}" href="${detail ? entryPath(other.id, detail.entry) : collection ? listingPath(other.id, collection) : `/${other.id}/`}" ${active ? 'aria-current="true"' : ''}>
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
    dialog(
      'languages',
      t.languageMenu,
      `
     <div class="language-search" hidden>
      <input type="search" dir="auto" aria-label="${esc(t.listSearch)} · ${esc(t.languageMenu)}" placeholder="${esc(t.listSearch)}" autocomplete="off" spellcheck="false">
      <output aria-live="polite" data-empty="${esc(t.listEmpty)}"></output>
     </div>
     <div class="language-list">${items}</div>`,
    ) +
    dialog(
      'navigation',
      t.menu,
      `<nav aria-label="${esc(site.name)} · ${esc(t.navigation)}">${nav(context)}</nav>${(detail || collection) && !site.seo[id].resume ? '' : cv(locale)}`,
    ) +
    (hasContact(site)
      ? dialog('reach', t.conversation, `<p>${esc(t.invitation)}</p>${contactLinks(locale)}`)
      : '')
  );
}

export function audioSection(locale: PageContext['locale'], waveforms: string[]) {
  const { site } = locale;
  return `<section class="sample-demo wrap" aria-label="${esc(locale.copy.demo.label)}"><div><p class="eyebrow">${esc(locale.copy.sample)} / Web Audio</p><h2>${esc(locale.copy.demo.label)}</h2></div>${demo(locale.copy, waveforms, site)}</section>`;
}

export function renderBody(context: PageContext, waveforms: string[] = []) {
  const { locale, detail, shelf, collection } = context;
  const { site } = locale;
  const sections = {
    experience: () => jobs(locale),
    portfolio: () =>
      showcase(locale, { portfolio: shelf.portfolio, blog: [] }) +
      (site.hidden.includes('player') || !shelf.portfolio.some((p) => p.status === 'sample')
        ? ''
        : audioSection(locale, waveforms)),
    blog: () => showcase(locale, { blog: shelf.blog, portfolio: [] }),
    about: () => about(locale),
    contact: () => contact(locale),
  };
  const content = collection
    ? listing(
        locale,
        shelf,
        collection,
        collection === 'experience'
          ? jobs(locale, true)
          : shelf[collection].map((item) => card(locale, item, true)).join(''),
      )
    : detail
      ? reading(locale, detail.entry, detail.html, detail.next, detail.workshop)
      : hero(locale, shelf.portfolio[0]) +
        studioGallery(locale) +
        site.sections
          .filter((k) => !site.hidden.includes(k))
          .map((k) => sections[k]())
          .join('');
  return `${header(context)}<main id="main" tabindex="-1">${content}</main>${footer(locale)}${dialogs(context)}${collection || detail || site.hidden.includes('player') || site.hidden.includes('portfolio') || !shelf.portfolio.some((p) => p.status === 'sample') ? '' : codeDialog(locale.copy, site)}`;
}
