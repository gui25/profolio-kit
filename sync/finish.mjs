import { publicSnapshot, staticHead } from './public-head.mjs';
import { copyFile, readFile, writeFile, cp, mkdir, readdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { bundleDocuments } from './bundle.mjs';
import { build } from 'esbuild';
const env = process.env;
const clone = !!env.STUDIO_PASSWORD && env.VERCEL_ENV === 'production';
let id = env.PROFOLIO_LIVE_STORE;
if (clone) {
  execFileSync(
    'npm',
    ['install', '--prefix', 'one-click', '--no-audit', '--no-fund', '--ignore-scripts'],
    { stdio: 'inherit' },
  );
  const { url } = await import('../one-click/connect.js');
  id = new URL(url).hostname.split('.')[0];
}
if (!id || !/^[a-z0-9]+$/i.test(id)) throw Error('Invalid public store');
const url = 'https://' + id.toLowerCase() + '.public.blob.vercel-storage.com/portfolio.json';
const published = env.VERCEL_ENV === 'production' ? await publicSnapshot(url) : undefined;
await copyFile('sync/metadata.js', 'dist/metadata.js');
await bundleDocuments('dist');
await copyFile('sync/native.js', 'dist/native.js');
await copyFile('sync/live.css', 'dist/live.css');
await copyFile('sync/live.js', 'dist/live.js');
for (const item of await readdir('dist', { recursive: true })) {
  if (!item.endsWith('index.html') || item.startsWith('designer/')) continue;
  const file = 'dist/' + item;
  let html = await readFile(file, 'utf8');
  html = html
    .replace('<script src="/listing.js" defer></script>', '')
    .replace(
      '</head>',
      `<link rel="stylesheet" href="/live.css"><script type="module" src="/live.js" data-live="${url}"></script></head>`,
    )
    .replace(/<section class="studio-gallery[\s\S]*?<\/section>/, '')
    .replace(
      /<div class="setup-command">[\s\S]*?<\/div>/,
      '<a href="/designer/" class="button primary">Studio ↗</a>',
    );
  if (/^dist\/[^/]+\/(blog|portfolio)\/index.html$/.test(file))
    html = html.replace('</head>', '<link rel="stylesheet" href="/reader.css"></head>');
  await writeFile(file, staticHead(html, '/' + item.slice(0, -'index.html'.length), published));
}
if (clone) {
  const dir = 'dist/designer/';
  await bundleDocuments(dir, true);
  await copyFile('sync/native.js', dir + 'native.js');
  await copyFile('sync/reader.js', dir + 'reader.js');
  await copyFile('one-click/login.js', dir + 'login.js');
  await copyFile('one-click/designer/sync.js', dir + 'sync.js');
  await writeFile(
    dir + 'index.html',
    (await readFile(dir + 'index.html', 'utf8'))
      .replace('<html ', '<html data-cloud="true" data-portfolio="self" ')
      .replace('./app.js', './login.js'),
  );
  const output = '.vercel/output';
  const fn = output + '/functions/api/studio.func';
  await mkdir(fn, { recursive: true });
  await cp('dist', output + '/static', { recursive: true });
  await build({
    entryPoints: ['one-click/node.js'],
    outfile: fn + '/index.mjs',
    format: 'esm',
    bundle: true,
    platform: 'node',
    target: 'node22',
    banner: {
      js: "import { createRequire } from 'node:module';const require=createRequire(import.meta.url);",
    },
  });
  await writeFile(
    fn + '/.vc-config.json',
    JSON.stringify({
      runtime: 'nodejs22.x',
      handler: 'index.mjs',
      launcherType: 'Nodejs',
      shouldAddHelpers: false,
    }),
  );
  await writeFile(
    output + '/config.json',
    JSON.stringify({
      version: 3,
      routes: [
        { src: '^/(.*)/$', dest: '/$1/index.html' },
        { src: '^/$', dest: '/index.html' },
        { handle: 'filesystem' },
      ],
    }),
  );
} else if (env.PROFOLIO_EDITOR_HOST) {
  const host = env.PROFOLIO_EDITOR_HOST;
  if (!/^[a-z0-9-]+\.vercel\.app$/.test(host)) throw Error('Unexpected editor domain');
  await writeFile(
    'dist/designer/index.html',
    `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="robots" content="noindex"><title>Studio</title><a href="https://${host}/designer/">Studio</a><script>location.replace('https://${host}/designer/'+(location.search||'?lang=pt-BR'))</script></html>`,
  );
}
