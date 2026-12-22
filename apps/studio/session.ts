import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';

const shape = z.object({
  STUDIO_ORIGIN: z.url({ protocol: /^https$/ }).refine((v) => new URL(v).origin === v),
  STUDIO_REPOSITORY: z
    .string()
    .regex(/^[\w-]+\/[\w.-]+$/)
    .refine((r) => !r.endsWith('/.') && !r.endsWith('/..')),
  STUDIO_OWNER_ID: z.string().regex(/^[1-9]\d+$/),
  STUDIO_SESSION_KEY: z.string().regex(/^[a-f0-9]{64}$/i),
  STUDIO_CLIENT_ID: z.string().regex(/^[\w.-]+$/),
  STUDIO_CLIENT_SECRET: z.string().min(20),
});
export function configuration(env: NodeJS.ProcessEnv) {
  if (env.VERCEL_ENV !== 'production') return null;
  const result = shape.safeParse(env);
  return result.success ? result.data : null;
}
export type Config = z.infer<typeof shape>;
const random = () => randomBytes(32).toString('base64url');
export const loginCookie = '__Host-profolio-login';
export const sessionCookie = '__Host-profolio';
export function cookie(name: string, value: string, seconds: number) {
  return name + '=' + value + '; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age=' + seconds;
}

export function sessions(config: Config, now = Date.now) {
  const key = Buffer.from(config.STUDIO_SESSION_KEY, 'hex');
  const callback = config.STUDIO_ORIGIN + '/api/studio';
  const context = (name: string) =>
    Buffer.from(
      JSON.stringify([
        name,
        callback,
        config.STUDIO_CLIENT_ID,
        config.STUDIO_REPOSITORY,
        config.STUDIO_OWNER_ID,
      ]),
    );
  function seal(name: string, value: string, seconds: number) {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(context(name));
    const data = Buffer.concat([
      cipher.update(JSON.stringify({ value, expires: now() + seconds * 1000 })),
      cipher.final(),
    ]);
    return cookie(
      name,
      Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64url'),
      seconds,
    );
  }
  function open(name: string, cookies: string) {
    try {
      const match = cookies.split(/;\s*/).find((part) => part.startsWith(name + '='));
      if (!match) throw Error();
      const data = Buffer.from(match.slice(name.length + 1), 'base64url');
      const decipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12));
      decipher.setAAD(context(name));
      decipher.setAuthTag(data.subarray(12, 28));
      const payload = JSON.parse(
        Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString(),
      );
      if (payload.expires > now() && typeof payload.value === 'string')
        return payload.value as string;
    } catch {
      /* Absent, expired and invalid sessions have the same public error. */
    }
    throw Error('auth');
  }
  return {
    begin() {
      const state = random(),
        verifier = random();
      const url = new URL('https://github.com/login/oauth/authorize');
      url.search = new URLSearchParams({
        client_id: config.STUDIO_CLIENT_ID,
        redirect_uri: callback,
        state,
        code_challenge: createHash('sha256').update(verifier).digest('base64url'),
        code_challenge_method: 'S256',
      }).toString();
      return { url: url.href, cookie: seal(loginCookie, JSON.stringify({ state, verifier }), 600) };
    },
    async exchange(params: URLSearchParams, cookies: string, request = fetch) {
      const { state, verifier } = JSON.parse(open(loginCookie, cookies));
      const code = params.get('code');
      if (!code || params.get('state') !== state) throw Error('auth');
      const response = await request('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: { accept: 'application/json' },
        redirect: 'error',
        signal: AbortSignal.timeout(12000),
        body: new URLSearchParams({
          client_id: config.STUDIO_CLIENT_ID,
          client_secret: config.STUDIO_CLIENT_SECRET,
          code,
          redirect_uri: callback,
          code_verifier: verifier,
        }),
      });
      if (!response.ok) throw Error('auth');
      const { access_token: token } = await response.json();
      if (!token || typeof token !== 'string') throw Error('auth');
      return token;
    },
    issue: (token: string) => seal(sessionCookie, token, 3600),
    token: (value: string) => open(sessionCookie, value),
  };
}
