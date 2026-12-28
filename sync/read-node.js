import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { readPage } from './public-reader.js';
import { publicSnapshot } from './public-head.mjs';

// Build-time constants contain only public URLs and a fixed map of generated shells.
const manifest = JSON.parse(await readFile(new URL('pages.json', import.meta.url), 'utf8'));
async function template(path) {
  if (!Object.hasOwn(manifest.pages, path)) return;
  const file = manifest.pages[path];
  return gunzipSync(await readFile(new URL(file, import.meta.url))).toString();
}
export default async function handler(req, res) {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
    'Content-Type': 'text/html; charset=utf-8',
  };
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(405, { ...headers, Allow: 'GET, HEAD' }).end();
    return;
  }
  try {
    const url = new URL(req.url, manifest.origin);
    if (url.pathname === '/_read' && url.searchParams.has('__route'))
      url.pathname = '/' + url.searchParams.get('__route');
    if (
      manifest.editor &&
      ['/designer', '/designer/', '/designer/index.html'].includes(url.pathname)
    ) {
      const target = new URL('https://' + manifest.editor + '/designer/');
      const lang = url.searchParams.get('lang');
      target.searchParams.set(
        'lang',
        Object.hasOwn(manifest.pages, '/' + lang + '/') ? lang : 'pt-BR',
      );
      res.writeHead(307, { ...headers, 'X-Robots-Tag': 'noindex', Location: target.href }).end();
      return;
    }
    const result = await readPage(url, {
      origin: manifest.origin,
      examples: manifest.examples,
      template,
      snapshot: async () => {
        const data = await publicSnapshot(manifest.url, fetch, null);
        if (data) {
          headers['X-Profolio-Edition'] = createHash('sha256')
            .update(JSON.stringify(data))
            .digest('hex');
          headers['Access-Control-Expose-Headers'] = 'X-Profolio-Edition';
        }
        return data;
      },
    });
    if (result.imageType) headers['Content-Type'] = result.imageType;
    if (result.xml) headers['Content-Type'] = 'application/xml; charset=utf-8';
    if (result.location) headers.Location = result.location;
    if (result.seed || result.status >= 400) headers['X-Robots-Tag'] = 'noindex';
    if (result.status === 503) headers['Retry-After'] = '30';
    res.writeHead(result.status, headers);
    res.end(req.method === 'HEAD' ? undefined : result.body);
  } catch {
    res
      .writeHead(503, { ...headers, 'Retry-After': '30', 'X-Robots-Tag': 'noindex' })
      .end('Service unavailable');
  }
}
