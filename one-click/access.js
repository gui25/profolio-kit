import { createHash, timingSafeEqual } from 'node:crypto';
export function stores(env) {
  const result = {};
  for (const prefix of ['DRAFT', 'LIVE']) {
    const token = env[prefix + '_BLOB_READ_WRITE_TOKEN'];
    const storeId = env[prefix + '_BLOB_STORE_ID'] || env[prefix + '_STORE_ID'];
    if (!token && !storeId) throw Error('Connect both Blob stores using the Deploy button.');
    result[prefix] = token ? { token } : { storeId };
  }
  if (JSON.stringify(result.DRAFT) === JSON.stringify(result.LIVE))
    throw Error('Use separate Blob stores.');
  return result;
}
export function allowed(req, env) {
  const key = env.STUDIO_PASSWORD;
  const digest = (s) => createHash('sha256').update(s).digest();
  return (
    env.VERCEL_ENV === 'production' &&
    !!env.VERCEL_URL &&
    !!key &&
    key.trim().length >= 20 &&
    timingSafeEqual(digest(key), digest(req.headers.get('x-studio-key') || ''))
  );
}
