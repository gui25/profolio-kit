import { cp, readFile, writeFile, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { origin } from '../src/meta.ts';

export function deployment(url: string) {
  const target = new URL(url);
  if (
    target.protocol !== 'https:' ||
    target.username ||
    target.password ||
    target.search ||
    target.hash ||
    !/^\/[a-zA-Z0-9._\/-]*$/.test(target.pathname)
  )
    throw Error('Provide a public HTTPS Pages URL');
  const base = target.pathname.replace(/\/+$/, '');
  return { host: target.origin, base, canonical: target.origin + base };
}
/** Scope navigation, fonts and SEO together. Do not modify the user's source files. */
export async function stagePortfolio(url: string, demo?: (html: string, base: string) => string) {
  const { base, canonical } = deployment(url);
  const prefix = base + (demo ? '/preview' : '');
  const output = demo ? '_site/preview' : '_site';
  await rm('_site', { recursive: true, force: true });
  await cp('dist', output, { recursive: true });
  for (const path of await readdir(output, { recursive: true })) {
    if (!/\.(?:html|css|webmanifest|xml)$|^robots\.txt$/.test(path)) continue;
    const file = join(output, path);
    let data = await readFile(file, 'utf8');
    if (path.endsWith('.html')) {
      data = data
        .replaceAll(origin + '/', canonical + (demo ? '/preview/' : '/'))
        .replace(
          /\b(href|src|data-root)="\/(?!\/)/g,
          (_, attr: string) => attr + '="' + prefix + '/',
        );
      if (demo)
        data = demo(
          data.replace(
            '<head>',
            `<head>${data.includes('<meta name="robots"') ? '' : '<meta name="robots" content="noindex,follow">'}<script defer src="${base}/customize.js"></script>`,
          ),
          base,
        );
    } else if (path.endsWith('.css')) {
      data = data.replaceAll('url(/', 'url(' + prefix + '/');
    } else if (path.endsWith('.webmanifest')) {
      const manifest = JSON.parse(data);
      manifest.start_url = prefix + '/';
      for (const icon of manifest.icons) icon.src = prefix + icon.src;
      data = JSON.stringify(manifest);
    } else data = data.replaceAll(origin + '/', canonical + (demo ? '/preview/' : '/'));
    await writeFile(file, data);
  }
  return { base, canonical };
}
