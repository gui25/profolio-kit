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
  if (editor)
    for (const file of ['composer.js', 'composer.css'])
      await copyFile(new URL('./' + file, import.meta.url), join(dest, file));
}
