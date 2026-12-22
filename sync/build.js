import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises';
const admin = process.env.VERCEL_ENV === 'preview';
const folder = new URL('./public/', import.meta.url);
await mkdir(folder, { recursive: true });
const write = (path, source) => writeFile(new URL(path, folder), source);
const source = new URL('./designer/', import.meta.url);
if (admin) {
  if (!process.env.BLOB_STORE_ID || !process.env.PUBLISHED_STORE_ID)
    throw Error('Connect BLOB and PUBLISHED stores in Preview');
  await mkdir(new URL('designer/', folder), { recursive: true });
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
    if (path === 'style.css') content = content.replace(/@font-face\s*\{[^}]*\}/, '');
    await write('designer/' + path, content);
  }
  await write(
    'index.html',
    '<!doctype html><meta charset=utf-8><meta http-equiv="refresh" content="0; url=/designer/"><a href="/designer/">Studio</a>',
  );
} else {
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
    `import {normalize,defaults} from './state.js'
import {renderSite} from './render.js'
try{
 const response=await fetch('https://${id}.public.blob.vercel-storage.com/portfolio.json',{cache:'no-store',credentials:'omit'})
 if(!response.ok&&response.status!==404)throw Error()
 const page=response.status===404?defaults():normalize(await response.json())
 const dom=new DOMParser().parseFromString(renderSite(page),'text/html')
 document.documentElement.replaceWith(document.importNode(dom.documentElement,true))
}catch{document.querySelector('main').textContent='Profolio Kit · '+(navigator.language.startsWith('pt')?'Página indisponível no momento.':'Page currently unavailable.')}`,
  );
}
