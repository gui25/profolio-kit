import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { siGithub } from 'simple-icons';
import sharp from 'sharp';
import { readLocales } from '../src/locales.ts';
import { escapeHtml as esc } from '../src/profile.ts';
import { defaults } from '../src/site/content.ts';
import { palettes } from '../src/site/theme.ts';
import { icon, logo } from '../src/icons.ts';
import { stagePortfolio } from '../scripts/publication.ts';
import type messages from './locales/en.json';
import type labels from '../studio/i18n/en.json';

const repository = 'https://github.com/gui25/profolio-kit';
const { base, canonical } = await stagePortfolio(
  process.env.PAGES_URL ?? 'https://example.org',
  true,
);
const locales = readLocales();
const site = defaults(locales);
const brand = `<svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true" fill="currentColor"><path d="M3 4h17c13 0 13 18 0 18h-6v-7h6a2 2 0 0 0 0-4H3Z"/><path d="M3 15h7v14H3Z"/></svg>`;
const github = `<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${siGithub.path}"/></svg>`;
const arrow =
  '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M4 16 16 4M4 4h12v12" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';
await build({
  bundle: true,
  minify: true,
  target: 'es2022',
  entryPoints: ['showcase/client.ts', 'showcase/customize.ts'],
  outdir: '_site',
});
const css = await readFile('showcase/style.css', 'utf8');
await writeFile('_site/kit.css', css.replaceAll('url(./preview/', 'url(' + base + '/preview/'));
await writeFile('_site/starter.json', JSON.stringify(site));
await writeFile(
  '_site/mark.svg',
  brand
    .replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')
    .replace('currentColor', '#3054df'),
);
await copyFile('dist/favicon.ico', '_site/favicon.ico');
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
const alternatives = locales
  .map(({ id }) => `<link rel="alternate" hreflang="${id}" href="${canonical}/${id}/">`)
  .join('');
for (const { id, copy, rtl } of locales) {
  const t: typeof messages = JSON.parse(await readFile('showcase/locales/' + id + '.json', 'utf8'));
  const ui: typeof labels = JSON.parse(await readFile('studio/i18n/' + id + '.json', 'utf8'));
  const title = 'Profolio Kit — ' + t.first + ' ' + t.second.replace(/[.。।]$/u, '');
  const preview = base + '/preview/' + id + '/';
  const create = `<a class="cta" href="${repository}/generate">${esc(t.create)} ${arrow}</a>`;
  const canonicalPage = canonical + '/' + id + '/';
  const html = `<!doctype html>
<html lang="${id}" dir="${rtl ? 'rtl' : 'ltr'}" data-base="${base}">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(t.description)}">
<link rel="canonical" href="${canonicalPage}">${alternatives}
<link rel="alternate" hreflang="x-default" href="${canonical}/">
<meta property="og:type" content="website"><meta property="og:url" content="${canonicalPage}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(t.description)}">
<meta property="og:image" content="${canonical}/social.png"><meta property="og:image:alt" content="${esc(title)}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/svg+xml" href="${base}/mark.svg">
<link rel="preload" as="font" href="${base}/preview/fonts/inter.woff2" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${base}/kit.css"><script src="${base}/client.js" defer></script>
<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'SoftwareSourceCode', name: 'Profolio Kit', description: t.description, url: canonicalPage, codeRepository: repository, programmingLanguage: 'TypeScript', inLanguage: id, license: repository + '/blob/main/LICENSE', creator: { '@type': 'Person', name: 'Guilherme Bernardo Silva' } }).replaceAll('<', '\\u003c')}</script>
<noscript><style>.controls,.locale,.actions button{display:none!important}</style></noscript>
</head>
<body><a href="#main" class="skip">${esc(copy.skip)}</a>
<header><div class="wrap bar"><a class="wordmark" href="${base}/${id}/" dir="ltr">${brand} Profolio Kit</a>
<nav aria-label="${esc(copy.navigation)}">
<label class="locale">${icon('globe')}<span>${esc(copy.language)}</span>${icon('chevron')}
<select id="language" aria-label="${esc(copy.languageMenu)}">${locales.map((l) => `<option lang="${l.id}" value="${l.id}" ${l.id === id ? 'selected' : ''}>${esc(l.copy.language)}</option>`).join('')}</select></label>
<a class="github" aria-label="GitHub" href="${repository}">${github}<span>GitHub</span></a>
</nav></div></header>
<main id="main">
<section class="intro wrap">
 <div class="lede">
 <div class="kicker" dir="ltr"><span class="lines"></span>PROFOLIO KIT &nbsp; / &nbsp; 01</div>
 <h1>${esc(t.first)} <em>${esc(t.second)}</em></h1>
 <p>${esc(t.description)}</p>
 <div class="start">${create}<a class="view" href="${preview}">${esc(t.preview)} ${arrow}</a></div>
 </div>
 <div class="workbench">
 <div class="board">
 <div class="caption"><span>${icon('layers')} ${esc(ui.live)}</span><button id="next-project" type="button" aria-label="${esc(copy.nextProject)}" title="${esc(copy.nextProject)}" dir="ltr"><span id="counter" aria-live="polite">01 / 03</span> →</button></div>
 <div class="sheet">
 <div class="card" id="card" data-mode="dark">
   <div class="card-head">${logo}<div><span>${esc(copy.experience)}</span><span>${esc(copy.portfolio)}</span><span>${esc(copy.contact)}</span></div></div>
   <div class="card-body"><div class="identity"><div class="profession" id="position" dir="auto">${esc(copy.role)}</div>
   <div id="card-name" dir="auto"><span id="first">Alex</span> <span id="last">Vale</span><i></i></div>
   <span class="place">${icon('pin')}${esc(copy.location)}</span></div>
   <a href="${preview}portfolio/vertice/" class="work" data-label="${esc(copy.viewProject)}" aria-label="${esc(copy.viewProject)} · Vértice"><img src="${base}/preview/portfolio/vertice.webp" alt="" width="1024" height="512" fetchpriority="high"><span dir="ltr">▲ Vértice</span></a></div>
   <div class="card-tail" dir="ltr"><span>TypeScript</span><span>React</span><span>Figma</span><span>Node.js</span></div>
 </div></div></div>
 <div class="controls">
 <div class="fields">
 <label>${esc(ui.name)}<input id="person" autocomplete="off" dir="auto" maxlength="44" placeholder="Alex Vale"></label>
 <label>${esc(ui.role)}<input id="role" dir="auto" autocomplete="off" maxlength="64" placeholder="${esc(copy.role)}"></label>
 </div>
 <div class="tune">
 <div role="group" aria-label="${esc(ui.palettes)}" class="swatches">${palettes.map((p, i) => `<button type="button" data-palette="${i}" title="${esc(p.name)}" aria-pressed="${i === 0}" aria-label="${esc(p.name)}" style="--hue:${p.dark.hot};--night:${p.dark.bg}"></button>`).join('')}</div>
 <button type="button" id="mode" data-value="dark" data-light="${esc(ui.light)}" data-dark="${esc(ui.dark)}" aria-label="${esc(ui.light)}">${icon('sun')}${icon('moon')}</button>
 <button type="button" id="reset" title="${esc(ui.reset)}" aria-label="${esc(ui.reset)}">${icon('replay')}</button>
 </div></div>
 </div>
</section>
<div class="band"><div class="wrap facts">
 ${[
   ['30', ui.translations],
   ['08', ui.palettes],
   ['MDX', copy.blog + ' + ' + copy.portfolio],
   ['SEO', ui.searchResult],
 ]
   .map(([v, k]) => `<div><strong dir="ltr">${v}</strong><span>${esc(k)}</span></div>`)
   .join('')}
</div></div>
<section id="start" class="wrap setup">
 <div><span class="kicker" dir="ltr">02 &nbsp; / &nbsp; STUDIO</span><h2>${esc(ui.site)}</h2>
 <p>${esc(t.guide).replace('content/site.json', '<code dir="ltr">content/site.json</code>')}</p>
 <div class="actions"><button id="download" class="save" data-error="${esc(ui.failed)}">${icon('download')}${esc(t.download)}</button>
 <small role="status" id="feedback" dir="ltr"></small></div>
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
