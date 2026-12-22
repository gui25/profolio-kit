import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApi } from '../../studio/api.ts';
import { configuredEngine } from '../../studio/translation/backend.ts';
import { configuration, cookie, loginCookie, sessionCookie, sessions } from './session.ts';
import { connect } from './github.ts';
import { githubWorkspace } from './workspace.ts';

const allowed = new Set([
  'settings',
  'site-snapshot',
  'site-save',
  'translations',
  'translation-segments',
  'translate',
  'list',
  'save',
  'remove',
  'restore',
  'image',
  'resume',
  'preview',
  'face',
  'blocks',
]);
const errors = new Set([
  'auth',
  'github',
  'repository',
  'invalid',
  'language',
  'conflict',
  'duplicateAddress',
  'uploadHint',
  'requiredContent',
  'size',
  'translationError',
  'engineOffline',
]);
const limit = 4000000;
export function handler(env: NodeJS.ProcessEnv = process.env, authorize = connect) {
  return async (req: IncomingMessage, res: ServerResponse) => {
    res.setHeader('cache-control', 'private, no-store');
    res.setHeader('x-content-type-options', 'nosniff');
    res.setHeader('referrer-policy', 'no-referrer');
    res.setHeader('cross-origin-resource-policy', 'same-origin');
    function json(code: number, data: unknown) {
      const body = JSON.stringify(data);
      res.setHeader('content-type', 'application/json; charset=utf-8');
      if (Buffer.byteLength(body) > 4200000) {
        res.writeHead(413).end('{"error":"size"}');
        return;
      }
      res.writeHead(code).end(body);
    }
    function redirect(location: string, cookies: string[]) {
      res.setHeader('set-cookie', cookies);
      res.writeHead(303, { location }).end();
    }
    const config = configuration(env);
    if (!config) return json(503, { error: 'setup' });
    const origin = config.STUDIO_ORIGIN;
    let url: URL;
    try {
      url = new URL(req.url ?? '/', origin);
    } catch {
      return json(400, { error: 'invalid' });
    }
    if (url.origin !== origin || req.headers.host !== url.host) return json(403, { error: 'auth' });
    const auth = sessions(config);
    const cookies = req.headers.cookie ?? '';
    const params = url.searchParams;
    const op = params.get('op') ?? '';
    const login = req.method === 'GET' && (params.has('code') || params.has('error'));
    const repository = (token: string) =>
      authorize(config.STUDIO_REPOSITORY, config.STUDIO_OWNER_ID, token);
    try {
      if (login) {
        const token = await auth.exchange(params, cookies);
        await repository(token);
        return redirect('/', [auth.issue(token), cookie(loginCookie, '', 0)]);
      }
      if (req.method === 'GET' && op === 'login') {
        const request = auth.begin();
        return redirect(request.url, [request.cookie]);
      }
      const file =
        params.get('media') ?? (/^\/media\//.test(url.pathname) ? url.pathname.slice(7) : null);
      if (req.method === 'GET' && file) {
        const repo = await repository(auth.token(cookies));
        const data = await githubWorkspace(repo).media('/media/' + file);
        if (data.length > limit) throw Error('size');
        res.setHeader('content-security-policy', "default-src 'none'; sandbox");
        if (file.endsWith('.pdf')) res.setHeader('content-disposition', 'attachment');
        res
          .writeHead(200, {
            'content-type': file.endsWith('.pdf') ? 'application/pdf' : 'image/webp',
          })
          .end(data);
        return;
      }
      if (
        req.method !== 'POST' ||
        req.headers.origin !== origin ||
        req.headers['x-studio'] !== 'cloud' ||
        (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')
      )
        return json(403, { error: 'auth' });
      if (op === 'logout') {
        res.setHeader('set-cookie', [cookie(sessionCookie, '', 0), cookie(loginCookie, '', 0)]);
        return json(200, { ok: true });
      }
      if (!allowed.has(op) && !['session', 'review', 'publish'].includes(op))
        return json(404, { error: 'invalid' });
      const repo = await repository(auth.token(cookies));
      if (op === 'session') return json(200, { repo: config.STUDIO_REPOSITORY });
      const workspace = githubWorkspace(repo);
      if (op === 'review')
        return json(200, { ...(await workspace.review()), repo: config.STUDIO_REPOSITORY });
      if (Number(req.headers['content-length']) > limit) throw Error('size');
      const chunks: Buffer[] = [];
      let bytes = 0;
      for await (const chunk of req) {
        bytes += chunk.length;
        if (bytes > limit) throw Error('size');
        chunks.push(chunk);
      }
      if (op === 'publish') {
        if (req.headers['content-type'] !== 'application/json' || bytes > 500)
          throw Error('invalid');
        return json(200, await workspace.publish(JSON.parse(Buffer.concat(chunks).toString())));
      }
      const input = {
        headers: req.headers,
        async *[Symbol.asyncIterator]() {
          yield* chunks;
        },
      };
      const value = await workspace.run(op, (dir) =>
        createApi(
          dir,
          async () => {
            throw Error('invalid');
          },
          configuredEngine({}),
        )('/api/' + op, input),
      );
      return json(200, value);
    } catch (error) {
      if (login)
        return redirect('/?denied=1', [cookie(loginCookie, '', 0), cookie(sessionCookie, '', 0)]);
      const reason =
        error instanceof Error && errors.has(error.message) ? error.message : 'invalid';
      return json(
        reason === 'auth' ? 401 : reason === 'conflict' ? 409 : reason === 'size' ? 413 : 400,
        { error: reason },
      );
    }
  };
}
export default handler();
