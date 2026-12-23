import studio from './api/studio.js';

// The Build Output API Node launcher passes IncomingMessage and ServerResponse.
export default async function handler(req, res) {
  if (!['GET', 'POST'].includes(req.method)) {
    res.writeHead(405).end();
    return;
  }
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (typeof value === 'string') headers.set(key, value);
  }
  const request = new Request('https://' + req.headers.host + '/api/studio', {
    method: req.method,
    headers,
    ...(req.method === 'POST' ? { body: req, duplex: 'half' } : {}),
  });
  const response = await studio.fetch(request);
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(await response.text());
}
