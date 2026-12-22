/** Emit a standalone Vercel Build Output API v3 project. Nothing here is copied into dist/. */
import { mkdir, rm, cp, writeFile, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { build } from 'esbuild';
import { sourceLocale } from '../studio/translation/source.ts';
import { readLocales } from '../src/locales.ts';

const output = 'apps/studio/.vercel/output';
const assets = join(output, 'static');
const fn = join(output, 'functions/api/studio.func');
const json = (path: string, data: unknown) => writeFile(path, JSON.stringify(data));
if (!readLocales().some((l) => l.id === sourceLocale)) throw Error('Unsupported source language');
await rm(output, { recursive: true, force: true });
await mkdir(fn, { recursive: true });
await cp('static', assets, { recursive: true });
await mkdir(join(assets, 'site'), { recursive: true });
const csp =
  "default-src 'self'; script-src 'self'; img-src 'self' https: data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'self'; form-action 'self'";
await json(join(output, 'config.json'), {
  version: 3,
  routes: [
    {
      src: '/(.*)',
      headers: {
        'Content-Security-Policy': csp,
        'Referrer-Policy': 'no-referrer',
        'X-Content-Type-Options': 'nosniff',
        'X-Robots-Tag': 'noindex, nofollow',
        'Cache-Control': 'private, no-store',
      },
      continue: true,
    },
    { src: '^/media/([a-z0-9.-]+)$', dest: '/api/studio?media=$1' },
    { src: '^/site/?$', dest: '/site/index.html' },
    { src: '^/$', dest: '/index.html' },
    { handle: 'filesystem' },
  ],
});
await json(join(fn, '.vc-config.json'), {
  runtime: 'nodejs22.x',
  handler: 'index.mjs',
  launcherType: 'Nodejs',
  shouldAddHelpers: false,
  maxDuration: 60,
});
await cp('docs/cloud-studio.md', join(assets, 'guide.txt'));
await cp('src/content', join(fn, 'content'), { recursive: true });
// Keep native Sharp bindings external. Resolve from their actual package parent for workspace installs.
const native = createRequire(import.meta.url);
const sharp = native.resolve('sharp');
const nativeRequire = createRequire(sharp);
const platform = process.platform + '-' + process.arch;
for (const name of [
  'sharp',
  'detect-libc',
  'semver',
  '@img/colour',
  '@img/sharp-' + platform,
  '@img/sharp-libvips-' + platform,
]) {
  const manifest = nativeRequire.resolve(
    name + (name.startsWith('@img/sharp-') ? '/package' : '/package.json'),
  );
  await cp(dirname(manifest), join(fn, 'node_modules', name), {
    recursive: true,
    dereference: true,
  });
}
await build({
  entryPoints: ['apps/studio/handler.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  external: ['sharp'],
  outfile: join(fn, 'index.mjs'),
  banner: {
    js: "import {createRequire as __requireFromFile} from 'node:module';const require=__requireFromFile(import.meta.url);",
  },
  define: { 'process.env.STUDIO_SOURCE_LOCALE': JSON.stringify(sourceLocale) },
});
const shared = {
  bundle: true,
  minify: true,
  legalComments: 'none',
  target: 'es2022',
  outdir: assets,
} as const;
await build({
  ...shared,
  entryPoints: {
    studio: 'studio/client/editor.ts',
    settings: 'studio/client/site/app.tsx',
    access: 'apps/studio/access.ts',
  },
  jsx: 'automatic',
  jsxImportSource: 'preact',
  define: {
    __TEMPLATE_REPO__: JSON.stringify(
      process.env.VERCEL_GIT_REPO_OWNER && process.env.VERCEL_GIT_REPO_SLUG
        ? process.env.VERCEL_GIT_REPO_OWNER + '/' + process.env.VERCEL_GIT_REPO_SLUG
        : '',
    ),
    'process.env.STUDIO_SOURCE_LOCALE': JSON.stringify(sourceLocale),
  },
});
await build({
  ...shared,
  entryPoints: ['src/style.css', 'src/styles/reader.css', 'src/styles/listing.css'],
  external: ['/fonts/*', '/echo.svg', '/landscapes.webp'],
});
for (const [from, to] of [
  ['studio/client/editor.css', 'studio.css'],
  ['studio/client/site/site.css', 'site.css'],
  ['studio/client/translations.css', 'translations.css'],
  ['apps/studio/cloud.css', 'cloud.css'],
]) {
  await cp(from, join(assets, to));
}
for (const [from, to] of [
  ['index', 'index.html'],
  ['site', 'site/index.html'],
]) {
  const html = (await readFile('studio/' + from + '.html', 'utf8'))
    .replace(
      /<script [^>]*><\/script>/,
      '<link rel="stylesheet" href="/cloud.css"><script defer src="/access.js"></script>',
    )
    .replace('<html lang="en">', '<html lang="en" data-cloud="pending">');
  await writeFile(join(assets, to), html);
}
console.log('Built private Studio in ' + output);
