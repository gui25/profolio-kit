import { escapeHtml, isStarter } from '../profile.ts';
import { kitFavicon } from '../icons.ts';
import { writeFile, readFile, copyFile, mkdir } from 'node:fs/promises';
import sharp from 'sharp';
import { siteFiles } from './storage.ts';
import type { Site } from './schema.ts';
export async function makeIco(source: Buffer) {
  const sizes = [16, 32, 48];

  /** The ICO directory uses little-endian absolute offsets into the image payload. */
  const directory = Buffer.alloc(6 + sizes.length * 16);
  directory.writeUInt16LE(1, 2);
  directory.writeUInt16LE(sizes.length, 4);
  const entries: Buffer[] = [];
  let offset = directory.length;
  for (const [index, size] of sizes.entries()) {
    const image = await sharp(source, { density: 600 })
      .resize(size, size, { fit: 'contain', background: '#0000' })
      .ensureAlpha()
      .png()
      .toBuffer();
    const start = 6 + index * 16;
    directory[start] = size;
    directory[start + 1] = size;
    directory.writeUInt16LE(1, start + 4);
    directory.writeUInt16LE(32, start + 6);
    directory.writeUInt32LE(image.length, start + 8);
    directory.writeUInt32LE(offset, start + 12);
    entries.push(image);
    offset += image.length;
  }

  return Buffer.concat([directory, ...entries]);
}
export async function buildBrand(site: Site) {
  const files = siteFiles(site);
  if (files.size) await mkdir('dist/media', { recursive: true });
  for (const url of files) await copyFile('content' + url, 'dist' + url);
  const manifest = JSON.parse(await readFile('static/site.webmanifest', 'utf8'));
  const background = site.theme[site.theme.initial].bg;
  Object.assign(manifest, {
    name: site.name,
    short_name:
      site.name
        .split(/\s+/)
        .map((word) => Array.from(word)[0])
        .slice(0, 2)
        .join('') + '.',
    theme_color: background,
    background_color: background,
  });
  await writeFile('dist/site.webmanifest', JSON.stringify(manifest));
  if (site.share)
    await sharp('content' + site.share)
      .resize(1200, 630)
      .png()
      .toFile('dist/share.png');
  else {
    const label = escapeHtml(Array.from(site.name).slice(0, 38).join(''));
    const { text, hot, muted } = site.theme[site.theme.initial];
    const title = escapeHtml(Array.from(site.texts.en.role).slice(0, 56).join(''));
    const strokes = Array.from(
      { length: 22 },
      (_, i) =>
        `<path d="M${810 + i * 19} 0l-250 630" stroke="${hot}" stroke-width="7" opacity="${0.14 + 0.036 * i}"/>`,
    ).join('');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect width="1200" height="630" fill="${background}"/>${strokes}<rect x="50" y="174" width="1100" height="282" rx="18" fill="${background}"/><g font-family="sans-serif"><text font-weight="bold" letter-spacing="-2" x="75" y="301" font-size="${Math.min(98, Math.floor(1450 / Math.max(1, label.length)))}" fill="${text}">${label}</text><text x="80" y="384" font-size="${Math.min(38, Math.floor(1410 / Math.max(1, title.length)))}" fill="${muted}">${title}</text></g></svg>`;
    await sharp(Buffer.from(svg)).png().toFile('dist/share.png');
  }
  if (!site.favicon && !isStarter(site)) return;
  if (!site.favicon) await writeFile('dist/mark.svg', kitFavicon);
  const image = site.favicon ? await readFile('content' + site.favicon) : Buffer.from(kitFavicon);
  await writeFile('dist/favicon.ico', await makeIco(image));
  for (const size of [180, 192, 512]) {
    const path = size === 180 ? 'apple-touch-icon' : 'icon-' + size;
    await sharp(image, { density: site.favicon ? 72 : 1200 })
      .resize(size, size, { fit: 'contain', background })
      .flatten({ background })
      .png()
      .toFile('dist/' + path + '.png');
  }
}
