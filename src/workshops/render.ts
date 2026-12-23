import { timeline, assemblyDuration } from '../visual/assembly.ts';
import type { Messages } from '../../studio/client/language.ts';
import { icon } from '../icons.ts';
import { setupCommand, type PageContext } from '../layout.ts';
import { isStarter, escapeHtml as esc } from '../profile.ts';

import { entryPath } from '../publishing/path.ts';
import { groups } from '../site/theme-tools.ts';
import { palettes, sizes, type Size } from '../site/theme.ts';
import { codeDialog, demo } from '../visual/markup.ts';

import { isGuide, type ListedEntry } from './catalog.ts';

function field(key: string, label: string, value: string, length = 90, multiline = false) {
  const attrs = `id="ws-${key}" maxlength="${length}" autocomplete="off" dir="auto"`;
  return `<label class="ws-field">${esc(label)}${
    multiline
      ? `<textarea rows="3" ${attrs}>${esc(value)}</textarea>`
      : `<input type="text" ${attrs} value="${esc(value)}">`
  }</label>`;
}

function range(
  key: string,
  label: string,
  min: number,
  max: number,
  value: number,
  unit: string,
  step = 1,
) {
  return `<div class="ws-slider"><label for="ws-${key}">${esc(label)}</label><output aria-live="off" for="ws-${key}" dir="ltr">${value}${unit}</output>
  <input id="ws-${key}" type="range" min="${min}" max="${max}" value="${value}" step="${step}" data-unit="${unit}" dir="ltr"></div>`;
}

function options(key: string, label: string, items: Record<string, string>, selected?: string) {
  return `<select id="ws-${key}" aria-label="${esc(label)}">${Object.entries(items)
    .map(
      ([k, v]) =>
        `<option value="${esc(k)}" ${selected === k ? 'selected' : ''} dir="auto">${esc(v)}</option>`,
    )
    .join('')}</select>`;
}

function sections({ locale: { site, copy: t }, shelf }: PageContext) {
  return site.sections
    .filter(
      (k) =>
        !site.hidden.includes(k) &&
        ((k !== 'blog' && k !== 'portfolio') || shelf[k].length) &&
        (k !== 'contact' || site.email || site.linkedin || isStarter(site)),
    )
    .map((key) => ({ key, name: t[key] }));
}

function profile(context: PageContext, t: Messages) {
  const { site, copy } = context.locale;
  const current = site.jobs[0];
  const job = copy.jobs[0];
  return `<div class="ws-tabs" role="group" aria-label="${esc(t.site)}">
   <button type="button" data-pane="start" aria-pressed="true">${esc(t.start)}</button>
   ${job && !site.hidden.includes('experience') ? `<button type="button" data-pane="experience" aria-pressed="false">${esc(t.career)}</button>` : ''}
   <button type="button" data-pane="sections" aria-pressed="false">${esc(t.sections)}</button></div>
   <div class="ws-stack" id="ws-start">
    ${field('name', t.name, site.name)}${field('role', t.role, copy.role)}${field('intro', t.summary, copy.intro, 400, true)}
   </div>
   ${
     job && !site.hidden.includes('experience')
       ? `<div class="ws-stack" id="ws-experience" hidden>
    ${field('company', t.company, current.company)}${field('job', t.role, job.title)}${field('summary', t.summary, job.summary, 420, true)}</div>`
       : ''
   }
   <div id="ws-sections" hidden>${sections(context)
     .map(
       ({ key, name }) => `<div class="ws-line" data-section="${key}">
    <label><input type="checkbox" checked aria-label="${esc(t.show + ' · ' + name)}">${esc(name)}</label>
    <button type="button" data-move="-1" aria-label="${esc(t.up + ' · ' + name)}">↑</button>
    <button type="button" data-move="1" aria-label="${esc(t.down + ' · ' + name)}">↓</button></div>`,
     )
     .join('')}</div>`;
}

function theme(context: PageContext, t: Messages) {
  const { theme } = context.locale.site;
  return `<div class="ws-tabs" role="group" aria-label="${esc(t.themes)}">
  <button type="button" data-pane="colors" aria-pressed="true">${esc(t.tokens)}</button>
  <button type="button" data-pane="sizes" aria-pressed="false">${esc(t.appearance)}</button></div>
  <div class="ws-stack" id="ws-colors">
   <select id="ws-token" aria-label="${esc(t.tokens)}">${groups.map(([label, items]) => `<optgroup label="${esc(t[label])}">${items.map(([key, name]) => `<option value="${key}" ${key === 'hot' ? 'selected' : ''}>${esc(t[name])} · --${key}</option>`).join('')}</optgroup>`).join('')}</select>
   <div class="ws-ink"><input type="color" id="ws-color" aria-label="${esc(t.edit)}"><input id="ws-hex" type="text" autocomplete="off" spellcheck="false" aria-label="HEX" maxlength="9" dir="ltr">
    <button class="ws-tool" type="button" id="ws-revert" title="${esc(t.restore)}" aria-label="${esc(t.restore)}">${icon('replay')}</button></div>
   ${range('opacity', t.opacity, 0, 100, 100, '%')}
   <div class="ws-contrast"><span>${esc(t.contrast)}</span><output dir="ltr" id="ws-ratio"></output></div>
   <p class="ws-tip" data-warning="${esc(t.contrastWarning)}" data-hint="${esc(t.contrastHint)}"></p>
  </div>
  <div class="ws-stack" id="ws-sizes" hidden>${(Object.keys(sizes) as Size[]).map((key) => range(key, t[key], sizes[key][0], sizes[key][1], theme.dimensions[key], key === 'width' ? 'rem' : key === 'radius' ? 'px' : '%')).join('')}</div>
  <div class="ws-files">
   <button type="button" class="ws-tool" id="ws-import">${esc(t.import)}</button>
   <input id="ws-file" type="file" accept=".json,application/json" hidden>
   <button type="button" class="ws-tool" id="ws-export">${icon('download')}${esc(t.export)} JSON</button>
  </div><p role="alert" class="ws-tip" id="ws-error" hidden>${esc(t.invalid)} · JSON</p>`;
}

function swatches(t: Messages) {
  return `<div class="ws-swatches" role="group" aria-label="${esc(t.palettes)}">${palettes.map(({ name }, i) => `<button data-palette="${i}" type="button" aria-pressed="false"><span aria-hidden="true"></span>${esc(name)}</button>`).join('')}</div>`;
}

function localeEditor(context: PageContext, t: Messages) {
  return `<label class="ws-field">${esc(t.contentLang)}${options('language', t.language, Object.fromEntries(context.locales.map((l) => [l.id, l.copy.language])), context.locale.id)}</label>
  ${field('title', t.title, '', 160)}${field('description', t.description, '', 400, true)}
  <p class="ws-tip">${esc(t.seoHint)}</p>
  <div class="ws-result"><span>${esc(t.searchResult)}</span><div aria-live="polite"><bdi></bdi><strong></strong><p></p></div></div>`;
}

function grid(context: PageContext, t: Messages) {
  return `${range('view', t.width, 320, 1600, 1200, 'px')}
 <div class="ws-pair"><label class="ws-field">${esc(t.grid)}${options('columns', t.grid, { auto: t.auto, '1': '1', '2': '2', '3': '3', '4': '4' }, 'auto')}</label>
 <label class="ws-field">gap${options('gap', 'gap', { auto: t.auto, '12': '12px', '24': '24px', '36': '36px', '48': '48px' }, 'auto')}</label></div>
 ${field('heading', t.title, context.shelf.blog[0]?.title ?? '', 140)}
 <pre class="ws-snippet" dir="ltr" tabindex="0"><code></code></pre>`;
}

function actions(context: PageContext) {
  const { copy: t, site } = context.locale;
  return `<div class="ws-actions"><button type="button" class="button primary" data-dialog="languages" aria-haspopup="dialog">${icon('globe', site.icons)}<span>${esc(t.languageMenu)}</span></button>
 ${setupCommand(context.locale)}</div>`;
}
function buttons(context: PageContext, t: Messages) {
  return `${field('cta', t.cta, context.locale.copy.languageMenu, 64)}
 ${range('radius', t.radius, 0, 28, context.locale.site.theme.dimensions.radius, 'px')}
 ${range('offset', 'outline-offset', 0, 12, 4, 'px')}
 <label class="ws-check"><input type="checkbox" id="ws-pin" checked> :focus-visible</label>
 <pre class="ws-snippet" dir="ltr" tabindex="0"><code></code></pre>`;
}

function motion(t: Messages) {
  return `<div class="ws-tabs" role="group" aria-label="playbackRate">${[0.25, 0.5, 1, 1.5].map((speed) => `<button type="button" dir="ltr" data-speed="${speed}" aria-pressed="${speed === 1}">${speed}×</button>`).join('')}</div>
 <div class="ws-timing" dir="ltr">${Object.entries(timeline)
   .filter(([name]) => !['.wire path', '.cursor-demo', '.assembly'].includes(name))
   .map(
     ([name, [start, time]]) =>
       `<button type="button" data-time="${start + time / 2}"><span>${name}</span><i style="--from:${(start * 100) / assemblyDuration}%;--duration:${(time * 100) / assemblyDuration}%"></i></button>`,
   )
   .join('')}</div>
 ${range('time', t.motion, 0, assemblyDuration, assemblyDuration, 'ms', 5)}
 <div class="ws-contrast"><span>playbackRate</span><output dir="ltr" id="ws-duration">1× · ${assemblyDuration / 1000}s</output></div>`;
}

function related(context: PageContext, entry: ListedEntry, t: Messages) {
  const { locale, shelf } = context;
  const guides = [...shelf.portfolio, ...shelf.blog].filter(
    (item) =>
      isGuide(item) &&
      !locale.site.hidden.includes(item.kind) &&
      (item.slug !== 'motion' || !locale.site.hidden.includes('player')),
  );
  if (guides.length < 2) return '';
  return `<div class="ws-links measure"><h2>${esc(t.preview)} · Profolio Kit</h2>
 ${guides
   .map(
     (
       other,
     ) => `<a href="${entryPath(locale.id, other)}" ${entry.kind === other.kind && entry.slug === other.slug ? 'aria-current="page"' : ''}>
 ${other.cover ? `<img alt="" loading="lazy" src="${esc(other.cover)}" width="72" height="40">` : icon('book')}
 <span dir="auto" lang="${other.headingLocale ?? other.locale}">${esc(other.title)}</span><span aria-hidden="true">${entry === other ? '●' : '↗'}</span></a>`,
   )
   .join('')}</div>`;
}

/** Only registered, bundled examples get live controls. An author's published post always renders normally. */
export function renderWorkshop(
  context: PageContext,
  entry: ListedEntry,
  t: Messages,
  waves: string[],
) {
  const { locale } = context;
  const { site } = locale;
  if (
    !isGuide(entry) ||
    site.hidden.includes(entry.kind) ||
    (entry.slug === 'motion' && site.hidden.includes('player'))
  )
    return;
  const panel = previewPanel(context, entry.slug, t, waves);
  const source = context.locales.find((l) => l.id === entry.locale);
  const byline =
    entry.headingLocale && source
      ? '<p class="ws-language measure">' +
        esc(t.article) +
        ' · <bdi lang="' +
        source.id +
        '">' +
        esc(source.copy.language) +
        '</bdi></p>'
      : '';
  return { panel: panel + byline, links: related(context, entry, t) };
}

export function previewPanel(context: PageContext, kind: string, t: Messages, waves: string[]) {
  const { locale } = context;
  const { copy, site } = locale;
  const isFrame = kind !== 'button' && kind !== 'motion';
  const modes = kind === 'themes' || kind === 'button';
  const panels: Record<string, () => string> = {
    themes: () => theme(context, t),
    studio: () => profile(context, t),
    i18n: () => localeEditor(context, t),
    'fluid-grid': () => grid(context, t),
    button: () => buttons(context, t),
    motion: () => motion(t),
  };
  const controls = panels[kind]();
  const view = isFrame
    ? `<div class="ws-screen" aria-busy="true"><iframe title="${esc(t.live + ' · ' + site.name)}"></iframe>
 <a class="ws-fallback" href="/${locale.id}/">${esc(copy.home)} ↗</a></div>`
    : kind === 'button'
      ? actions(context)
      : demo(copy, waves, site);
  const panel = `<section class="workshop" data-guide="${kind}" aria-label="${esc(t.live)}" hidden>
 <div class="ws-bar"><strong>${icon('layers')}${esc(t.live)}</strong>
 <button type="button" class="ws-tool" id="ws-reset" title="${esc(t.reset)}" aria-label="${esc(t.reset)}">${icon('replay')}<span>${esc(t.reset)}</span></button></div>
 ${kind === 'themes' ? swatches(t) : ''}
 <div class="ws-body">
 <div class="ws-viewport">
 <div class="ws-toolbar">
 ${kind === 'themes' ? options('section', t.sections, { home: copy.home, ...Object.fromEntries(sections(context).map((s) => [s.key, s.name])) }) : ''}
 ${modes ? `<div class="ws-modes" role="group" aria-label="${esc(t.theme)}"><button type="button" data-mode="dark" title="${esc(t.dark)}" aria-label="${esc(t.dark)}">${icon('moon')}</button><button type="button" data-mode="light" title="${esc(t.light)}" aria-label="${esc(t.light)}">${icon('sun')}</button></div>` : ''}
 ${isFrame ? `<div class="ws-modes" role="group" aria-label="${esc(t.preview)}"><button type="button" data-device="desktop">${esc(t.desktop)}</button><button type="button" data-device="mobile">${esc(t.mobile)}</button></div>` : ''}
 </div>
 ${view}
 </div>
 <div class="ws-controls ws-stack" ${kind === 'themes' || kind === 'button' ? `data-theme-values="${esc(JSON.stringify(site.theme))}"` : ''}>${controls}</div>
 </div></section>${kind === 'motion' ? codeDialog(copy, site) : ''}`;
  return panel;
}
