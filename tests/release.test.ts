import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { isStarter } from '../src/profile.ts';
import { origin } from '../src/meta.ts';
import { readLocales } from '../src/locales.ts';
import { readEntries, selectEntries } from '../src/publishing/content.ts';
import { loadSite, siteFiles } from '../src/site/storage.ts';

const designerFiles = [
  'index.html',
  'app.js',
  'state.js',
  'publish.js',
  'render.js',
  'sync.js',
  'style.css',
  'native.js',
  'composer.js',
  'composer.css',
  'editorial.js',
  'rich.js',
  'skills.js',
  'guide.js',
  'library.js',
  'library.css',
  'stories.js',
];
const publicRoot = new Set([
  ...designerFiles.map((name) => 'designer/' + name),
  'index.html',
  'app.js',
  'listing.js',
  'live.css',
  'listing.css',
  'reader.js',
  'style.css',
  'reader.css',
  'workshop.css',
  'workshop.js',
  'site.webmanifest',
  'sitemap.xml',
  'robots.txt',
  '.nojekyll',
  'landscapes.webp',
  'apple-touch-icon.png',
  'share.png',
  'favicon.ico',
  'icon-192.png',
  'icon-512.png',
  'echo.svg',
  'mark.svg',
  'fonts/DMMono-OFL.txt',
  'fonts/Inter-OFL.txt',
  'fonts/inter.woff2',
  'fonts/dm-mono.woff2',
  'code/assembly.txt',
  'code/audio.txt',
  'code/player.txt',
  'covers/button.svg',
  'covers/fluid-grid.svg',
  'covers/motion.svg',
  'portfolio/themes.webp',
  'portfolio/i18n.webp',
  'portfolio/studio.webp',
]);

test('Pages contains only visitor assets, published media and public routes', async () => {
  const expected = new Set(publicRoot);
  const docs = await readEntries();
  const { site } = await loadSite();
  for (const url of siteFiles(site)) expected.add(url.slice(1));
  for (const { id } of readLocales()) {
    expected.add(id + '/index.html');
    expected.add(id + '/entries.json');
    expected.add(id + '/previews.json');
    if (!site.hidden.includes('experience') && site.jobs.length)
      expected.add(id + '/experience/index.html');
    for (const kind of ['blog', 'portfolio'] as const)
      if (!site.hidden.includes(kind) && selectEntries(docs, id, kind).length)
        expected.add(id + '/' + kind + '/index.html');

    for (const kind of ['portfolio', 'blog'] as const) {
      for (const entry of selectEntries(docs, id, kind)) {
        assert.notEqual(entry.status, 'draft');
        expected.add([id, kind, entry.slug, 'index.html'].join('/'));
        for (const match of [entry.cover, entry.body]
          .join('\n')
          .matchAll(/\/media\/[a-z0-9-]+\.webp/g))
          expected.add(match[0].slice(1));
      }
    }
  }
  for (const entry of await readdir('dist', { withFileTypes: true, recursive: true })) {
    const name = relative('dist', join(entry.parentPath, entry.name)).split(sep).join('/');
    assert.ok(!entry.isSymbolicLink(), name);
    if (entry.isDirectory()) continue;
    assert.ok(entry.isFile() && expected.has(name), 'Unexpected public path: ' + name);
    if (/\.(?:js|html|xml|css|txt|svg|webmanifest)$/.test(name)) {
      const value = await readFile(join('dist', name), 'utf8');
      assert.doesNotMatch(
        value,
        /\.studio\/(?:history|trash|translations)|STUDIO_AZURE_KEY|PRIVATE KEY-----|sourceMappingURL=|chatgpt\.site|127\.0\.0\.1:11434/,
        name,
      );
    }
  }
  assert.ok(
    (await readFile('dist/robots.txt', 'utf8')).includes('Sitemap: ' + origin + '/sitemap.xml'),
  );
  assert.ok((await readFile('dist/index.html', 'utf8')).includes(origin + '/en/'));
});

test('the browser Studio ships only static assets and is linked only on starter profiles', async () => {
  assert.deepEqual((await readdir('dist/designer')).sort(), [...designerFiles].sort());
  const html = await readFile('dist/designer/index.html', 'utf8');
  assert.match(html, /data-local-studio="true"/);
  assert.doesNotMatch(html, /data-cloud="true"/);
  const { site } = await loadSite();
  for (const { id } of readLocales()) {
    const home = await readFile('dist/' + id + '/index.html', 'utf8');
    assert.equal(home.includes('href="/designer/?lang=' + id + '"'), isStarter(site), id);
    assert.doesNotMatch(home, /(?:src|href)="\/designer\/[^"]+\.(?:js|css)"/);
  }
});
