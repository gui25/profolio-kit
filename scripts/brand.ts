import { makeIco } from '../src/site/assets.ts';
import { readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const source = await readFile('static/mark.svg');
await writeFile('static/favicon.ico', await makeIco(source));
for (const size of [180, 192, 512]) {
  const filename = size === 180 ? 'apple-touch-icon' : 'icon-' + size;
  await sharp(source, { density: 1200 })
    .resize(size, size)
    .flatten({ background: '#090909' })
    .png()
    .toFile('static/' + filename + '.png');
}
