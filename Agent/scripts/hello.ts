// A tiny stand-in for the agent, used to test who can reach the Sprite.
// Says only whether an Authorization header arrived, never what it held.
import { createServer } from 'node:http';

createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify({
    ok: true,
    method: req.method,
    authorizationArrived: 'authorization' in req.headers,
    agentTokenArrived: 'x-maw-agent-token' in req.headers,
  }));
}).listen(Number(process.env.PORT ?? 8080), '0.0.0.0');
