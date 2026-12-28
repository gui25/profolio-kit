import { execFileSync } from 'node:child_process';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readFile } from 'node:fs/promises';
import { isGuide } from '../src/workshops/catalog.ts';
import { previewPanel, renderWorkshop } from '../src/workshops/render.ts';
import { availableCollections } from '../src/publishing/listing.ts';
import { loadSite } from '../src/site/storage.ts';
import { resolveLocale } from '../src/site/content.ts';
import { buildBrand } from '../src/site/assets.ts';
import { cp, mkdir, writeFile, rm, copyFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { origin, sitemap } from '../src/meta.ts';
import { page } from '../src/page.ts';
import { audioSection } from '../src/layout.ts';
import { codeDialog, sourceFiles } from '../src/visual/markup.ts';
import { buildWaveforms } from './waveforms.ts';
import { fileKey, readEntries, selectEntries } from '../src/publishing/content.ts';
import { renderMdx } from '../src/publishing/mdx.ts';

// Opt-in for existing template clones. Only the public store identifier is needed.
// The editor and write-capable Function stay in their own protected deployment.
if (process.env.PROFOLIO_PUBLIC_STORE_ID) {
  const dir = await mkdtemp(join(tmpdir(), 'profolio-public-'));
  try {
    execFileSync(process.execPath, ['sync/package-site.mjs', dir]);
    execFileSync(process.execPath, ['build.js'], {
      cwd: dir,
      env: { VERCEL_ENV: 'production', PUBLIC_STORE_NAME: process.env.PROFOLIO_PUBLIC_STORE_ID },
    });
    await rm('dist', { recursive: true, force: true });
    await cp(join(dir, 'public'), 'dist', { recursive: true });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
  process.exit(0);
}
const common = { bundle: true, minify: true, legalComments: 'none', target: 'es2022' } as const;
const { site } = await loadSite();
// Deployment fallback for an edition created before Studio stored a default.
const initial = process.env.PROFOLIO_DEFAULT_THEME;
if (initial === 'light' || initial === 'dark') site.theme.initial = initial;
const locales = Object.keys(site.texts).map((id) => resolveLocale(site, id));
const english = locales.find((locale) => locale.id === 'en');
if (!english) throw new Error('An English fallback is required.');

const documents = await readEntries();
const visible = documents.filter(
  (doc) =>
    doc.status !== 'draft' &&
    (doc.status === 'published' ||
      !documents.some((other) => other.kind === doc.kind && other.status === 'published')),
);
const synced = !!(
  process.env.PROFOLIO_LIVE_STORE ||
  (process.env.STUDIO_PASSWORD && process.env.VERCEL_ENV === 'production')
);
const hasGuides = true; // The component library also needs the interactive examples.
const rendered = new Map<string, string>();
for (const entry of visible) {
  if (!locales.some((locale) => locale.id === entry.locale))
    throw new Error('Unknown locale in ' + fileKey(entry));
  try {
    rendered.set(fileKey(entry), await renderMdx(entry.body));
  } catch (error) {
    throw new Error('Invalid MDX in ' + fileKey(entry), { cause: error });
  }
}
await rm('dist', { recursive: true, force: true });
await cp('static', 'dist', { recursive: true });
// The browser-only designer has no server routes. Keep tests and private data out of dist.
await mkdir('dist/designer', { recursive: true });
for (const file of [
  'index.html',
  'app.js',
  'state.js',
  'publish.js',
  'render.js',
  'sync.js',
  'style.css',
]) {
  await copyFile('designer/' + file, 'dist/designer/' + file);
}
await buildBrand(site);
await writeFile('dist/.nojekyll', '\n');
// Never publish media referenced exclusively by drafts or deleted pages.
const assets = new Set<string>();
for (const doc of visible) {
  for (const match of [doc.cover, doc.body].join('\n').matchAll(/\/media\/[a-z0-9-]+\.webp/g))
    assets.add(match[0]);
}
if (assets.size) await mkdir('dist/media', { recursive: true });
for (const asset of assets) await copyFile('content' + asset, 'dist' + asset);
await mkdir('dist/code', { recursive: true });
for (const file of sourceFiles) {
  await copyFile('src/visual/' + file + '.ts', 'dist/code/' + file + '.txt');
}
await writeFile('dist/sitemap.xml', sitemap(locales, documents));
await writeFile(
  'dist/robots.txt',
  'User-agent: *\nAllow: /\nSitemap: ' + origin + '/sitemap.xml\n',
);
const [initializer, waveforms] = await Promise.all([
  build({ ...common, entryPoints: ['src/ui/boot.ts'], write: false }),
  buildWaveforms(),
  build({
    ...common,
    external: ['/fonts/*', '/echo.svg', '/landscapes.webp'],
    entryPoints: [
      'src/ui/app.ts',
      'src/ui/reader.ts',
      'src/ui/listing.ts',
      'src/styles/listing.css',
      'src/style.css',
      'src/styles/reader.css',
      ...(hasGuides ? ['src/workshops/workshop.ts', 'src/workshops/workshop.css'] : []),
    ],
    entryNames: '[name]',
    outdir: 'dist',
  }),
]);
const boot = initializer.outputFiles[0].text.trim();
await Promise.all(
  locales.map(async (locale) => {
    const dir = 'dist/' + locale.id;
    await mkdir(dir, { recursive: true });
    const shelf = {
      blog: selectEntries(documents, locale.id, 'blog'),
      portfolio: selectEntries(documents, locale.id, 'portfolio'),
    };
    const context = { locale, locales, boot, shelf };
    const labels = hasGuides
      ? JSON.parse(await readFile('studio/i18n/' + locale.id + '.json', 'utf8'))
      : undefined;
    {
      const kinds = ['button', 'themes', 'i18n', 'studio'];
      if (shelf.blog.length && !site.hidden.includes('blog')) kinds.push('fluid-grid');
      if (!site.hidden.includes('player')) kinds.push('motion');
      const panels = Object.fromEntries(
        kinds.map((kind) => [kind, previewPanel(context, kind, labels, waveforms)]),
      );
      if (!site.hidden.includes('player'))
        panels['web-audio'] = audioSection(locale, waveforms) + codeDialog(locale.copy, site);
      await writeFile(dir + '/previews.json', JSON.stringify(panels));
      // Use only the same visible, localized entries as the public reader.
      const catalog = Object.fromEntries(
        availableCollections(site, shelf)
          .filter((kind) => kind !== 'experience')
          .map((kind) => [
            kind,
            shelf[kind].map(({ slug, title, description, date, body }) => ({
              slug,
              title,
              description,
              date,
              body,
            })),
          ]),
      );
      const guides = [...shelf.blog, ...shelf.portfolio]
        .filter(
          (entry) =>
            isGuide(entry) && kinds.includes(entry.slug) && !site.hidden.includes(entry.kind),
        )
        .map((entry) => entry.kind + '/' + entry.slug);
      await writeFile(dir + '/entries.json', JSON.stringify({ ...catalog, guides }));
    }
    const html = page(context, waveforms);
    for (const collection of availableCollections(site, shelf)) {
      const folder = dir + '/' + collection;
      await mkdir(folder, { recursive: true });
      await writeFile(folder + '/index.html', page({ ...context, collection }));
    }
    for (const items of [shelf.blog, shelf.portfolio]) {
      for (const [index, entry] of items.entries()) {
        const folder = dir + '/' + entry.kind + '/' + entry.slug;
        const next = items.length > 1 ? items[(index + 1) % items.length] : undefined;
        const workshop = isGuide(entry)
          ? renderWorkshop(context, entry, labels, waveforms)
          : undefined;
        const detail = { entry, next, workshop, html: rendered.get(fileKey(entry))! };
        await mkdir(folder, { recursive: true });
        await writeFile(folder + '/index.html', page({ ...context, detail }, [], documents));
      }
    }
    await writeFile(dir + '/index.html', html);
    if (locale === english) await writeFile('dist/index.html', html);
  }),
);
console.log(`Generated ${locales.length} localized profiles and ${rendered.size} MDX entries.`);

if (synced) execFileSync(process.execPath, ['sync/finish.mjs'], { stdio: 'inherit' });
else execFileSync(process.execPath, ['sync/local-studio.mjs'], { stdio: 'inherit' });
