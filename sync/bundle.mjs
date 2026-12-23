import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { copyFile } from 'node:fs/promises';
import { join } from 'node:path';

export async function bundleDocuments(dest, editor = false) {
  await build({
    entryPoints: ['rich', 'skills'].map((name) =>
      fileURLToPath(new URL('./' + name + '.js', import.meta.url)),
    ),
    outdir: dest,
    bundle: true,
    minify: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    legalComments: 'none',
  });
  if (editor) {
    // Run our compiled guide controls against the sandbox document. Fetched HTML
    // never gets script execution privileges or access to Studio credentials.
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
    for (const file of ['composer.js', 'composer.css'])
      await copyFile(new URL('./' + file, import.meta.url), join(dest, file));
  }
}
