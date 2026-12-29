import { cp, rm, readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { siGithub } from 'simple-icons';
import sharp from 'sharp';
import { readLocales } from '../src/locales.ts';
import { escapeHtml as esc } from '../src/profile.ts';
import { defaults } from '../src/site/content.ts';
import { palettes } from '../src/site/theme.ts';
import { icon, kitLogo, kitFavicon } from '../src/icons.ts';
import guide from '../src/site/guide.json' with { type: 'json' };
import { readEntries, selectEntries } from '../src/publishing/content.ts';
import { isGuide } from '../src/workshops/catalog.ts';
import { stagePortfolio } from '../scripts/publication.ts';
import type messages from './locales/en.json';
import type labels from '../studio/i18n/en.json';

const repository = 'https://github.com/gui25/profolio-kit';
// Reuse the README setup so the site and repository request the same stores.
const readme = await readFile('README.md', 'utf8');
const deploy = readme.match(/\]\((https:\/\/vercel\.com\/new\/clone\?[^)]+)\)/u)?.[1];
if (!deploy) throw Error('Missing Vercel setup link in README');
const locales = readLocales();
const site = defaults(locales);
const [first, ...last] = site.name.split(' ');
const entries = await readEntries();
const translations = new Map<string, typeof messages>();
for (const { id } of locales)
  translations.set(id, JSON.parse(await readFile('showcase/locales/' + id + '.json', 'utf8')));
const { base, canonical } = await stagePortfolio(
  process.env.PAGES_URL ?? 'https://example.org',
  (html, base) => {
    const id = html.match(/<html[^>]+ lang="([^"]+)"/u)?.[1];
    if (!id || !translations.has(id)) throw Error('Unknown example language');
    const t = translations.get(id)!;
    const sample = site.texts[id].sample;
    const setup = '<div class="contact-actions" data-setup>';
    const useTemplate = `<a href="${repository}/generate" class="button primary">${esc(t.create)} <span aria-hidden="true">↗</span></a>`;
    // Keep the example label outside the editable profile, including on deep links.
    const bar = `<div class="kit-bar"><div class="wrap">
      <a href="${base}/${id}/${html.includes('data-guide=') ? '#examples' : ''}"><span aria-hidden="true">←</span> <bdi>${esc(site.name)}</bdi></a>
      <span>${esc(sample)}</span><a class="kit-create" href="${repository}/generate">${esc(t.create)} <span aria-hidden="true">↗</span></a>
    </div></div>`;
    return html
      .replace('</head>', `<link rel="stylesheet" href="${base}/preview.css"></head>`)
      .replace('<header>', bar + '<header>')
      .replace(/<section class="studio-gallery wrap section"[\s\S]*?<\/section>/u, '')
      .replace(setup, () => setup + useTemplate);
  },
);
// The public Pages demo is a guided tour. Keep the actual Studio in user builds.
const tourRoot = '_site/preview/designer';
await rm(tourRoot, { recursive: true, force: true });
await cp('showcase/tour', tourRoot, { recursive: true });
await copyFile('showcase/tour.css', '_site/tour.css');
const tour = (await readFile('showcase/tour.html', 'utf8'))
  .replaceAll('@BASE@', base)
  .replace('@LOGO@', kitLogo)
  .replace('@LOCALES@', locales.map((l) => l.id).join(','));
await writeFile(tourRoot + '/index.html', tour);
await copyFile('showcase/preview.css', '_site/preview.css');
const github = `<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${siGithub.path}"/></svg>`;
const arrow =
  '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M4 16 16 4M4 4h12v12" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';
await build({
  bundle: true,
  minify: true,
  target: 'es2022',
  entryPoints: ['showcase/tour.ts', 'showcase/client.ts', 'showcase/customize.ts'],
  outdir: '_site',
});
const css = await readFile('showcase/style.css', 'utf8');
await writeFile('_site/kit.css', css.replaceAll('url(./preview/', 'url(' + base + '/preview/'));
await writeFile('_site/starter.json', JSON.stringify(site));
await writeFile('_site/mark.svg', kitFavicon);
await writeFile('_site/profolio.svg', kitFavicon);
await copyFile('dist/favicon.ico', '_site/favicon.ico');
await copyFile('dist/apple-touch-icon.png', '_site/apple-touch-icon.png');
await sharp('docs/cover.svg').resize(1200, 630).png().toFile('_site/social.png');
await writeFile(
  '_site/robots.txt',
  'User-agent: *\nAllow: /\nSitemap: ' + canonical + '/sitemap.xml\n',
);
await writeFile(
  '_site/sitemap.xml',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    locales.map(({ id }) => '<url><loc>' + canonical + '/' + id + '/</loc></url>').join('') +
    '</urlset>',
);
const [insertDemo, orderDemo] = await Promise.all(
  ['insert', 'order'].map(async (action) => {
    const svg = await readFile('docs/studio-' + action + '.svg', 'utf8');
    return svg.replace(/role="img" aria-label="[^"]+"/u, 'aria-hidden="true" focusable="false"');
  }),
);
const alternatives = locales
  .map(({ id }) => `<link rel="alternate" hreflang="${id}" href="${canonical}/${id}/">`)
  .join('');
for (const { id, copy, rtl } of locales) {
  const t = translations.get(id)!;
  const projects = selectEntries(entries, id, 'portfolio').map(({ slug, title, cover }) => ({
    slug,
    title,
    cover,
  }));
  const firstProject = projects[0];
  if (!firstProject) throw Error('The interactive example needs a project');
  const languages = guide[id as keyof typeof guide].languages;
  const ui: typeof labels = JSON.parse(await readFile('studio/i18n/' + id + '.json', 'utf8'));
  const title = 'Profolio Kit — ' + t.first + ' ' + t.second.replace(/[.。।]$/u, '');
  const preview = base + '/preview/' + id + '/';
  const examples = [
    ...selectEntries(entries, id, 'portfolio'),
    ...selectEntries(entries, id, 'blog'),
  ].filter(isGuide);
  const create = `<a class="cta" href="${repository}/generate">${esc(t.create)} ${arrow}</a>`;
  const canonicalPage = canonical + '/' + id + '/';
  const html = `<!doctype html>
<html lang="${id}" dir="${rtl ? 'rtl' : 'ltr'}" data-base="${base}">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(copy.intro)}">
<link rel="canonical" href="${canonicalPage}">${alternatives}
<link rel="alternate" hreflang="x-default" href="${canonical}/">
<meta property="og:type" content="website"><meta property="og:url" content="${canonicalPage}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(copy.intro)}">
<meta property="og:image" content="${canonical}/social.png"><meta property="og:image:alt" content="${esc(title)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#101010">
<link rel="apple-touch-icon" href="${base}/apple-touch-icon.png">
<link rel="icon" sizes="16x16 32x32 48x48" href="${base}/favicon.ico">
<link rel="icon" type="image/svg+xml" href="${base}/profolio.svg">
<link rel="preload" as="font" href="${base}/preview/fonts/inter.woff2" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${base}/kit.css"><script src="${base}/client.js" defer></script>
<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'SoftwareSourceCode', name: 'Profolio Kit', description: copy.intro, url: canonicalPage, codeRepository: repository, programmingLanguage: 'TypeScript', inLanguage: id, license: repository + '/blob/main/LICENSE', creator: { '@type': 'Person', name: 'Guilherme Bernardo Silva' } }).replaceAll('<', '\\u003c')}</script>
<noscript><style>.controls,.locale,.actions button,.pager{display:none!important}</style></noscript>
</head>
<body><a href="#main" class="skip">${esc(copy.skip)}</a>
<header><div class="wrap bar"><a class="wordmark" href="${base}/${id}/" dir="ltr">${kitLogo} Profolio Kit</a>
<nav aria-label="${esc(copy.navigation)}">
<a class="nav-link" href="#examples">${esc(t.examples)}</a>
<a class="nav-link" href="https://profolio-kit.vercel.app/storybook/">Storybook ${arrow}</a>
<label class="locale">${icon('globe')}<span>${esc(copy.language)}</span><b aria-hidden="true">${esc(id.split('-')[0].toUpperCase())}</b>${icon('chevron')}
<select id="language" aria-label="${esc(copy.languageMenu)}">${locales.map((l) => `<option lang="${l.id}" value="${l.id}" ${l.id === id ? 'selected' : ''}>${esc(l.copy.language)}</option>`).join('')}</select></label>
<a class="github" aria-label="GitHub" href="${repository}">${github}<span>GitHub</span></a>
</nav></div></header>
<main id="main">
<section class="intro wrap">
 <div class="lede">
 <div class="kicker" dir="ltr"><span class="lines"></span>PROFOLIO KIT &nbsp; / &nbsp; MIT</div>
 <h1>${esc(t.first)} <em>${esc(t.second)}</em></h1>
 <p>${esc(copy.intro)}</p>
 <div class="start"><a class="cta" href="#start">${esc(t.create)} ↓</a><a class="view" href="#studio">${esc(t.tour)} ↓</a></div>
 </div>
 <div class="workbench" id="customize">
 <div class="board">
 <div class="caption"><span>${icon('layers')} ${esc(ui.live)}</span><div class="pager" dir="ltr"><button id="prev-project" type="button" aria-label="${esc(t.previous)}" title="${esc(t.previous)}">←</button><span id="counter" aria-live="polite">01 / ${String(projects.length).padStart(2, '0')}</span><button id="next-project" type="button" aria-label="${esc(copy.nextProject)}" title="${esc(copy.nextProject)}">→</button></div></div>
 <div class="sheet">
 <div class="card" id="card" data-mode="dark">
   <div class="card-head">${kitLogo}<div><span>${esc(copy.experience)}</span><span>${esc(copy.portfolio)}</span><span>${esc(copy.contact)}</span></div></div>
   <div class="card-body"><div class="identity"><div class="profession" id="position" dir="auto">${esc(copy.role)}</div>
   <div id="card-name" dir="auto"><span id="first">${esc(first)}</span> <span id="last">${esc(last.join(' '))}</span><i></i></div>
   <span class="place">${icon('globe')}${esc(languages)}</span></div>
   <a href="${preview}portfolio/${firstProject.slug}/" class="work" data-projects="${esc(JSON.stringify(projects))}" data-label="${esc(copy.viewProject)}" aria-label="${esc(copy.viewProject)} · ${esc(firstProject.title)}"><img src="${base}/preview${esc(firstProject.cover)}" alt="" width="1024" height="512" fetchpriority="high"><span dir="ltr">${esc(firstProject.title)}</span></a></div>
   <div class="card-tail" dir="ltr">${site.stack
     .slice(0, 4)
     .map((item) => `<span>${esc(item.label)}</span>`)
     .join('')}</div>
 </div></div></div>
 <div class="controls">
 <div class="fields">
 <label>${esc(ui.name)}<input id="person" autocomplete="off" dir="auto" maxlength="44" placeholder="${esc(site.name)}"></label>
 <label>${esc(ui.role)}<input id="role" dir="auto" autocomplete="off" maxlength="64" placeholder="${esc(copy.role)}"></label>
 </div>
 <div class="tune">
 <div role="group" aria-label="${esc(ui.palettes)}" class="swatches">${palettes.map((p, i) => `<button type="button" data-palette="${i}" title="${esc(p.name)}" aria-pressed="${i === 0}" aria-label="${esc(p.name)}" style="--hue:${p.dark.hot};--night:${p.dark.bg}"></button>`).join('')}</div>
 <button type="button" id="mode" data-value="dark" data-light="${esc(ui.light)}" data-dark="${esc(ui.dark)}" aria-label="${esc(ui.light)}">${icon('sun')}${icon('moon')}</button>
 <button type="button" id="reset" title="${esc(ui.reset)}" aria-label="${esc(ui.reset)}">${icon('replay')}</button>
 </div>
 <div class="panel-actions"><a href="${preview}" class="view">${esc(t.preview)} ${arrow}</a>
 <button id="download" class="save" data-error="${esc(ui.failed)}">${icon('download')}${esc(t.download)}</button></div>
 <small role="status" id="feedback" data-next="${esc(t.setup)}"></small></div>
 </div>
</section>
<div class="band"><div class="wrap facts">
 ${[
   [String(locales.length), ui.translations],
   [String(palettes.length).padStart(2, '0'), ui.palettes],
   ['MDX', copy.blog + ' + ' + copy.portfolio],
   ['SEO', ui.searchResult],
 ]
   .map(([v, k]) => `<div><strong dir="ltr">${v}</strong><span>${esc(k)}</span></div>`)
   .join('')}
</div></div>
<section id="studio" class="wrap examples walkthrough" aria-labelledby="studio-title">
 <div class="examples-heading"><div>
 <span class="kicker" dir="ltr">01 &nbsp; / &nbsp; STUDIO</span>
 <h2 id="studio-title">${esc(t.heading)}</h2></div>
 <button id="motion" type="button" data-play="${esc(copy.demo.motionPlay)}" data-pause="${esc(copy.demo.motionPause)}" hidden></button></div>
 <div class="scenes">
 <figure><div dir="ltr">${insertDemo.replace('>Image</text>', () => '>' + esc(ui.image) + '</text>')}</div><figcaption>${esc(t.insert)}</figcaption></figure>
 <figure><div dir="ltr">${orderDemo}</div><figcaption>${esc(t.order).replace('Casa Sol', '<bdi>Casa Sol</bdi>')}</figcaption></figure>
 </div>
 <div class="start"><a class="view" href="${base}/preview/designer/?lang=${id}">${esc(t.tour)} ${arrow}</a><a class="view" href="https://gui25-portfolio.vercel.app/${id}/blog/profolio-kit/">${esc(copy.blog)} · Profolio Kit ${arrow}</a></div>
</section>
<section id="examples" class="wrap examples" aria-labelledby="examples-title">
 <div class="examples-heading"><div>
 <span class="kicker" dir="ltr">02 &nbsp; / &nbsp; PROFOLIO KIT</span>
 <h2 id="examples-title">${esc(t.examples)}</h2></div>
 <div class="filters" role="group" aria-label="${esc(ui.filter)}" hidden>
 ${[
   ['all', ui.all],
   ['portfolio', copy.portfolio],
   ['blog', copy.blog],
 ]
   .map(
     ([key, label]) =>
       `<button type="button" data-kind="${key}" aria-pressed="${key === 'all'}">${esc(label)}</button>`,
   )
   .join('')}
 </div></div>
 <div class="examples-list">
 ${examples
   .map(
     (item) => `<a data-example="${item.kind}" href="${preview}${item.kind}/${item.slug}/">
 <div class="example-cover">${item.cover ? `<img loading="lazy" width="320" height="160" alt="" src="${esc(item.cover.startsWith('/') ? base + '/preview' + item.cover : item.cover)}">` : ''}</div>
 <div lang="${item.headingLocale ?? item.locale}"><strong><bdi>${esc(item.title)}</bdi>${arrow}</strong><p dir="auto">${esc(item.description)}</p></div>
 </a>`,
   )
   .join('')}
 </div>
</section>
<section id="start" class="wrap setup">
 <div><span class="kicker" dir="ltr">03 &nbsp; / &nbsp; STUDIO</span><h2>${esc(t.setup)}</h2>
 <div class="routes">
 <div><h3>Vercel Hobby</h3><p>${esc(t.cloud).replace('/designer/', '<code dir="ltr">/designer/</code>')}</p><a href="${esc(deploy)}">Deploy with Vercel ${arrow}</a></div>
 <div><h3>${esc(ui.local)}</h3><p>${esc(t.guide).replace('content/site.json', '<code dir="ltr">content/site.json</code>')}</p></div></div>
 <div class="actions">${create}<a class="view" href="https://profolio-kit.vercel.app/storybook/">Storybook ${arrow}</a></div>
 </div>
 <div class="terminal" dir="ltr"><div><span>Node.js 24</span>${icon('terminal')}</div><pre><code><span>$</span> npm ci\n<span>$</span> npm run studio</code></pre>
 <a href="${repository}#readme">README.md ${arrow}</a></div>
</section>
</main>
<footer><div class="wrap"><span>${esc(t.creator)} <a href="https://github.com/gui25"><bdi>Guilherme Bernardo Silva</bdi></a></span><div dir="ltr"><a href="${repository}/blob/main/LICENSE">MIT</a><a href="${repository}">GitHub ↗</a></div></div></footer>
</body></html>`;
  await mkdir('_site/' + id, { recursive: true });
  await writeFile('_site/' + id + '/index.html', html);
  if (id === 'en') await writeFile('_site/index.html', html);
}
