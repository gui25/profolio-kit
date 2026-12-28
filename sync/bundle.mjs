import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { copyFile } from 'node:fs/promises';
import { join } from 'node:path';

export async function bundleDocuments(dest, editor = false) {
  await build({
    entryPoints: ['rich', 'skills'].map((name) =>
      fileURLToPath(new URL('./' + name + '.js', import.meta.url)),
    ),
    external: ['./guide.js', './native.js'],
    outdir: dest,
    bundle: true,
    minify: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    legalComments: 'none',
  });
  // Both readers use the bundled controls. Fetched HTML never runs scripts.
  await build({
    entryPoints: [fileURLToPath(new URL('../src/workshops/workshop.ts', import.meta.url))],
    outfile: join(dest, 'guide.js'),
    bundle: true,
    minify: true,
    platform: 'browser',
    format: 'iife',
    target: 'es2022',
    banner: {
      js: 'export function mountGuide(window, openStudioFrame) { const document = window.document;',
    },
    footer: { js: '}' },
  });
  if (editor) {
    for (const file of [
      'composer.js',
      'composer.css',
      'editorial.js',
      'stories.js',
      'library.js',
      'library.css',
    ])
      await copyFile(new URL('./' + file, import.meta.url), join(dest, file));
  }
}
