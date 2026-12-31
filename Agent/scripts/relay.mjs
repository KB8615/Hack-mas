// Runs on the Sprite for a minute or two, so the agent can be tried on the owner's computer with the real
// Gemini and Box. flyctl carries this port to localhost there. Nothing is opened to the internet.
import { createServer } from 'node:http';
const LIST = 'http://sprite.internal/v1/gateway/list', PORT = 9100;
let left = Number(process.env.MAX_GEMINI ?? 10);
const { connections } = await (await fetch(LIST)).json();
const real = Object.fromEntries(connections.map((c) => [c.provider, c.gateway_base_url.replace(/\/$/, '')]));
setTimeout(() => process.exit(), 80_000); // never keeps the Sprite awake
createServer(async (req, res) => {
  const [, provider, ...rest] = req.url.split('/');
  if (provider === 'list') return res.end(JSON.stringify({ connections: Object.keys(real).map((p) => ({ provider: p, gateway_base_url: `http://127.0.0.1:${PORT}/${p}` })) }));
  if (provider === 'stop') { res.end('{}'); return setTimeout(() => process.exit(), 100); }
  if (!real[provider] || (provider === 'gemini' && left-- <= 0)) return res.writeHead(403).end('{}');
  const chunks = []; for await (const c of req) chunks.push(c);
  const type = req.headers['content-type'];
  const out = await fetch(`${real[provider]}/${rest.join('/')}`, { method: req.method, headers: type ? { 'content-type': type } : {}, body: req.method === 'GET' ? undefined : Buffer.concat(chunks) });
  res.writeHead(out.status, { 'content-type': out.headers.get('content-type') ?? 'application/json' });
  res.end(Buffer.from(await out.arrayBuffer()));
}).listen(PORT, '127.0.0.1', () => console.log('relay ready'));
