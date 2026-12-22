import { readFile, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { parse, type DefaultTreeAdapterMap as DOM } from 'parse5';
import { deployment } from './publication.ts';

/** Catch project-path regressions before uploading the Pages artifact. */
export async function checkPages(url: string) {
  const { base, host } = deployment(url);
  const paths = new Set<string>();
  let count = 0;
  function add(value: string) {
    if (!value.startsWith('/') || value.startsWith('//')) return;
    const { pathname } = new URL(value, host);
    if (!pathname.startsWith(base + '/')) throw Error('Unscoped internal link ' + pathname);
    const local = pathname.slice(base.length + 1);
    paths.add(local.endsWith('/') || local === '' ? local + 'index.html' : local);
  }
  function visit(node: DOM['node']) {
    if ('attrs' in node)
      for (const { name, value } of node.attrs) if (name === 'href' || name === 'src') add(value);
    if ('childNodes' in node) for (const child of node.childNodes) visit(child);
  }
  for (const path of await readdir('_site', { recursive: true })) {
    if (path.endsWith('.html')) {
      visit(parse(await readFile(join('_site', path), 'utf8')));
      count++;
    } else if (path.endsWith('.css')) {
      const css = await readFile(join('_site', path), 'utf8');
      for (const match of css.matchAll(/url\(["']?(\/[^)"']+)/g)) add(match[1]);
    }
  }
  if (!count || !paths.size) throw Error('The deployment is empty.');
  for (const path of paths)
    if (!(await stat(join('_site', path))).isFile())
      throw Error('Missing deployment asset ' + path);
  console.log('Verified ' + count + ' HTML pages and ' + paths.size + ' internal destinations.');
}
