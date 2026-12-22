import { filesystem } from '../packages/storage/index.ts';
import { sourceLocale } from './translation/source.ts';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { build } from 'esbuild';
import { z } from 'zod';
import { createApi } from './api.ts';
import { allowedRequest } from './boundary.ts';

const portIndex = process.argv.indexOf('--port');
const port = Number(
  portIndex >= 0
    ? process.argv[portIndex + 1]
    : (process.env.STUDIO_PORT ?? process.env.PORT ?? 4173),
);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Invalid local port');
const host = '127.0.0.1';
const address = host + ':' + port;

const run = promisify(execFile);
const generate = () => run(process.execPath, ['scripts/build.ts']);
const define = { 'process.env.STUDIO_SOURCE_LOCALE': JSON.stringify(sourceLocale) };
const editor = await build({
  define,
  entryPoints: ['studio/client/editor.ts'],
  jsx: 'automatic',
  jsxImportSource: 'preact',
  bundle: true,
  write: false,
  target: 'es2022',
});
const settings = await build({
  define,
  entryPoints: ['studio/client/site/app.tsx'],
  bundle: true,
  write: false,
  target: 'es2022',
  jsx: 'automatic',
  jsxImportSource: 'preact',
});
const mime: Record<string, string> = {
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.html': 'text/html',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.avif': 'image/avif',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain',
  '.webmanifest': 'application/manifest+json',
};
const staticFiles: Record<string, string> = {
  '/': 'studio/index.html',
  '/site/': 'studio/site.html',
  '/site.css': 'studio/client/site/site.css',
  '/studio.css': 'studio/client/editor.css',
  '/translations.css': 'studio/client/translations.css',
};
const api = createApi(process.cwd(), generate);
const workspace = filesystem(process.cwd());
createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  if (!allowedRequest(req, address)) {
    res.writeHead(403).end();
    return;
  }
  try {
    const path = new URL(req.url ?? '/', 'http://' + address).pathname;
    if (req.method === 'POST') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      const controller = new AbortController();
      res.once?.('close', () => {
        if (!res.writableEnded) controller.abort();
      });
      const result = workspace.run(path, () => api(path, req, controller.signal));
      res.end(JSON.stringify(await result));
      return;
    }
    if (path === '/site') {
      res.writeHead(302, { Location: '/site/' }).end();
      return;
    }
    if (path === '/studio.js' || path === '/settings.js') {
      res
        .writeHead(200, { 'Content-Type': 'application/javascript' })
        .end((path === '/settings.js' ? settings : editor).outputFiles[0].contents);
      return;
    }
    if (path === '/' || path === '/site/')
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; img-src 'self' https: data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'self'",
      );
    const publicPath = path.endsWith('/') ? path + 'index.html' : path;
    if (!/^\/[a-z0-9/_.-]+$/i.test(publicPath) || /\/\./.test(publicPath)) {
      res.writeHead(404).end();
      return;
    }
    const file =
      staticFiles[path] ??
      (path.startsWith('/media/') ? join('content', path) : join('dist', publicPath));
    const data = await readFile(file);
    res
      .writeHead(200, { 'Content-Type': mime[extname(file)] ?? 'application/octet-stream' })
      .end(data);
  } catch (error) {
    if (req.method === 'GET' || req.method === 'HEAD') {
      res.writeHead(404).end();
      return;
    }
    const reason =
      error instanceof z.ZodError
        ? error.issues.map((e) => e.path.join('.')).join(' / ') || 'invalid'
        : String(error instanceof Error ? error.message : error);
    res.writeHead(400).end(JSON.stringify({ error: reason.slice(0, 400) }));
  }
}).listen(port, host, () => console.log('Profolio Studio · http://' + address + '/'));
