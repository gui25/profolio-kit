import { build } from 'esbuild';
import { gzipSync } from 'node:zlib';
import { cp, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { languages, ensureJobAddresses } from '../designer/state.js';
export async function packageReader(url, output = '.vercel/output', editor) {
  const fn = output + '/functions/_read.func';
  await mkdir(fn, { recursive: true });
  await cp('dist', output + '/static', { recursive: true });
  const pages = {},
    examples = {},
    labels = {};
  let origin;
  for (const name of await readdir('dist', { recursive: true })) {
    const lang = name.split('/')[0];
    if (
      name !== 'sitemap.xml' &&
      (!Object.hasOwn(languages, lang) || !name.endsWith('/index.html'))
    )
      continue;
    const path = '/' + name.replace(/index\.html$/, '');
    const file = 'page-' + Object.keys(pages).length + '.gz';
    const data = await readFile('dist/' + name);
    if (!origin && path === '/en/')
      origin = new URL(data.toString().match(/rel="canonical" href="([^"]+)"/)[1]).origin;
    if (path === '/' + lang + '/experience/') {
      const copy = JSON.parse(await readFile('src/content/' + lang + '.json', 'utf8'));
      labels[lang] = [copy.copyCode, copy.codeCopied];
      const html = data.toString();
      if (html.includes('<meta name="robots" content="noindex,follow">')) {
        const companies = Array.from(
          html.matchAll(/<div class="company">\s*<h2><bdi>([^<]+)<\/bdi>/g),
          (m) => m[1],
        );
        if (companies.length === copy.jobs.length)
          examples[lang] = {
            lang,
            name: 'Profolio Kit',
            jobs: ensureJobAddresses(
              copy.jobs.map(({ title, summary }, i) => ({
                source: i,
                company: companies[i],
                title,
                description: summary,
                example: true,
              })),
            ),
          };
      }
    }
    pages[path] = file;
    await writeFile(fn + '/' + file, gzipSync(data));
  }
  if (!origin) throw Error('Missing canonical origin');
  await writeFile(fn + '/pages.json', JSON.stringify({ origin, url, pages, examples, editor }));
  await build({
    define: { PROFOLIO_CODE_LABELS: JSON.stringify(labels) },
    entryPoints: ['sync/read-node.js'],
    outfile: fn + '/index.mjs',
    format: 'esm',
    bundle: true,
    platform: 'node',
    target: 'node22',
    external: ['./guide.js'],
    banner: {
      js: "import {createRequire} from 'node:module';const require=createRequire(import.meta.url);",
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
  const locale = '(?:' + Object.keys(languages).join('|') + ')';
  const slug = '[a-z0-9-]{1,90}';
  const project = 'portfolio/(?:projects/)?' + slug;
  const page =
    locale +
    '(?:/(?:experience(?:/' +
    slug +
    ')?|portfolio|' +
    project +
    '|pages/' +
    slug +
    '|blog(?:/(?:posts/)?' +
    slug +
    ')?))?';
  const cover = locale + '/' + project + '/cover[.](?:jpg|png|webp)';
  const routes = [
    { src: '^/storybook$', status: 308, headers: { Location: '/storybook/' } },
    { src: '^/storybook/.*$', headers: { 'X-Robots-Tag': 'noindex, nofollow' }, continue: true },
    ...(editor
      ? [{ src: '^/designer(?:/index[.]html|/?)$', dest: '/_read?__route=designer/' }]
      : []),
    { src: '^/(?!api/).*$', headers: { 'Access-Control-Allow-Origin': '*' }, continue: true },
    { src: '^/(' + page + ')$', status: 308, headers: { Location: '/$1/' } },
    { src: '^/(' + page + '/|' + cover + '|sitemap[.]xml)$', dest: '/_read?__route=$1' },
    { src: '^/(.+)/$', dest: '/$1/index.html' },
    { src: '^/$', dest: '/index.html' },
    { handle: 'filesystem' },
  ];
  await writeFile(output + '/config.json', JSON.stringify({ version: 3, routes }));
}
