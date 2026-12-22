import type { IncomingMessage } from 'node:http';

/** Trust only the local URL printed by the editor. Every API request is same-origin. */
export function allowedRequest(
  { method, headers }: Pick<IncomingMessage, 'headers' | 'method'>,
  address: string,
) {
  if (headers.host !== address) return false;
  if (method === 'GET' || method === 'HEAD') return true;
  return (
    method === 'POST' && headers.origin === 'http://' + address && headers['x-studio'] === 'local'
  );
}
