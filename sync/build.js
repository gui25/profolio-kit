import { mkdir, readdir, readFile, writeFile, copyFile } from 'node:fs/promises';
const admin = process.env.VERCEL_ENV === 'preview';
const folder = new URL('./public/', import.meta.url);
await mkdir(folder, { recursive: true });
const write = (path, source) => writeFile(new URL(path, folder), source);
const source = new URL('./designer/', import.meta.url);
if (admin) {
  const portal = (await readdir(new URL('./', import.meta.url))).includes('portfolio-origin.txt')
    ? (await readFile(new URL('./portfolio-origin.txt', import.meta.url), 'utf8')).trim()
    : '';
  if (portal && !/^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(portal))
    throw Error('Invalid public domain');

  if (!process.env.BLOB_STORE_ID || !process.env.PUBLISHED_STORE_ID)
    throw Error('Connect BLOB and PUBLISHED stores in Preview');
  await mkdir(new URL('designer/', folder), { recursive: true });
  if (portal) {
    for (const file of ['portfolio.html', 'blog.html']) {
      const html = await readFile(new URL('./' + file, import.meta.url), 'utf8').catch(() => null);
      if (html)
        await write('designer/' + file, html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ''));
    }
  }
  if (portal)
    for (const file of [
      'native.js',
      'rich.js',
      'skills.js',
      'guide.js',
      'composer.js',
      'composer.css',
      'editorial.js',
      'stories.js',
      'library.js',
      'library.css',
    ])
      await copyFile(new URL('./' + file, import.meta.url), new URL('designer/' + file, folder));
  if (portal && (await readdir(new URL('./', import.meta.url))).includes('entries.json'))
    await copyFile(
      new URL('./entries.json', import.meta.url),
      new URL('designer/entries.json', folder),
    );
  await copyFile(new URL('./reader.js', import.meta.url), new URL('designer/reader.js', folder));
  for (const path of [
    'app.js',
    'state.js',
    'render.js',
    'sync.js',
    'publish.js',
    'style.css',
    'index.html',
  ]) {
    let content = await readFile(new URL(path, source), 'utf8');
    if (path === 'index.html') content = content.replace('<html ', '<html data-cloud="true" ');
    if (path === 'index.html' && portal)
      content = content
        .replace('<html ', '<html data-portfolio="' + portal + '" ')
        .replace('href="/mark.svg"', 'href="' + portal + '/mark.svg"')
        .replace(
          "connect-src 'self'",
          "frame-src 'self' " + portal + "; connect-src 'self' " + portal,
        )
        .replace("img-src 'self'", "font-src 'self' " + portal + "; img-src 'self' " + portal)
        .replace("style-src 'self'", "style-src 'self' " + portal);
    if (path === 'style.css')
      content = portal
        ? content.replace('../fonts/inter.woff2', portal + '/fonts/inter.woff2')
        : content.replace(/@font-face\s*\{[^}]*\}/, '');
    await write('designer/' + path, content);
  }
  await write(
    'index.html',
    '<!doctype html><meta charset=utf-8><meta name="color-scheme" content="dark"><style>body{background:#161618;color:white}</style><meta http-equiv="refresh" content="0; url=/designer/"><a href="/designer/">Studio</a>',
  );
} else {
  const allowed = ['state.js', 'render.js', 'index.html', 'page.js'];
  if (
    (await readdir(folder, { withFileTypes: true })).some(
      (file) => !file.isFile() || !allowed.includes(file.name),
    )
  )
    throw Error('Build production in a fresh directory without Studio files');
  const id = process.env.PUBLIC_STORE_NAME?.replace(/^store_/, '').toLowerCase();
  if (!id || !/^[a-z0-9]+$/.test(id))
    throw Error('Set PUBLIC_STORE_NAME to the public Blob store ID');
  for (const path of ['state.js', 'render.js'])
    await copyFile(new URL(path, source), new URL(path, folder));
  await write(
    'index.html',
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Profolio Kit</title></head><body style="background:#101010;color:#fff"><main style="font:2rem system-ui;padding:10vw">Profolio Kit</main><script type="module" src="/page.js"></script></body></html>`,
  );
  await write(
    'page.js',
    `import {normalize,defaults,languages} from './state.js'
import {renderSite} from './render.js'
${await readFile(new URL('./reader.js', import.meta.url), 'utf8')}
try{
 const response=await fetch('https://${id}.public.blob.vercel-storage.com/portfolio.json',{cache:'no-store',credentials:'omit'})
 if(!response.ok&&response.status!==404)throw Error()
 const page=response.status===404?defaults():normalize(await response.json())
 const dom=renderReader(page,location.search,renderSite,languages)
 document.documentElement.replaceWith(document.importNode(dom.documentElement,true))
 if(location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView()
}catch{document.querySelector('main').textContent='Profolio Kit · '+(navigator.language.startsWith('pt')?'Página indisponível no momento.':'Page currently unavailable.')}`,
  );
}
