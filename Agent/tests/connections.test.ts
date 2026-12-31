import assert from 'node:assert/strict';
import { gatewayFor } from '../src/gateway.ts';
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { createHash } from 'node:crypto';
import { writeFile, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';

// A stand-in for the Sprites gateway, Gemini and Box.
const seen: { url: string; body: Buffer; auth: boolean }[] = [];
let stored = Buffer.alloc(0);
let quota = false;
let taken = false;
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 255, 1, 2]);

const server = createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const body = Buffer.concat(chunks);
  const url = req.url!;
  seen.push({ url, body, auth: 'authorization' in req.headers });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const json = (status: number, o: unknown) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (url === '/list') return json(200, { connections: [{ provider: 'gemini', gateway_base_url: `${base}/g` }, { provider: 'box', gateway_base_url: `${base}/b` }] });
  if (url === '/empty') return json(200, { connections: [] });
  if (url.startsWith('/g/')) {
    if (quota) return json(429, { error: { status: 'RESOURCE_EXHAUSTED', message: 'quota' } });
    const { contents } = JSON.parse(body.toString());
    const parts = contents.length === 1
      ? [{ functionCall: { id: 'c1', name: 'list_upcoming_birthdays', args: { days: 7 } }, thoughtSignature: 'sig' }]
      : [{ text: 'Pretend Priya, in 3 days!' }];
    return json(200, { candidates: [{ content: { role: 'model', parts }, finishReason: 'STOP' }], usageMetadata: {} });
  }
  if (url === '/b/upload/files/content') {
    if (taken) return json(409, { code: 'item_name_in_use' });
    const start = body.indexOf(png);
    stored = body.subarray(start, start + png.length);
    return json(201, { entries: [{ id: '1', name: 'make-a-wish-connection-test.png', size: stored.length, sha1: createHash('sha1').update(stored).digest('hex') }] });
  }
  if (url === '/b/2.0/files/1/content') { res.writeHead(200); return res.end(stored); }
  json(404, {});
});

let listUrl = '';
let dir = '';
before(async () => {
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  listUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/list`;
  dir = await mkdtemp(join(import.meta.dirname, 'tmp-'));
  await writeFile(join(dir, 'card.png'), png);
});
after(async () => { server.close(); await rm(dir, { recursive: true }); });

const prove = (args: string[], list = listUrl) => new Promise<{ code: number; out: string }>((resolve) =>
  execFile(process.execPath, [join(import.meta.dirname, '../scripts/prove.ts'), ...args], { env: { ...process.env, MAW_GATEWAY_LIST: list } },
    (err, stdout, stderr) => resolve({ code: err ? 1 : 0, out: stdout + stderr })));

test('Gemini: calls a tool, then answers from its result, in two requests', async () => {
  seen.length = 0;
  const { code, out } = await prove(['gemini']);
  assert.equal(code, 0, out);
  const calls = seen.filter((s) => s.url.startsWith('/g/'));
  assert.equal(calls.length, 2);
  assert.ok(calls.every((c) => !c.auth && c.url.endsWith('/gemini-3.5-flash-lite:generateContent')));
  const history = JSON.parse(calls[1].body.toString()).contents;
  assert.equal(history[1].parts[0].thoughtSignature, 'sig');
  assert.equal(history[2].parts[0].functionResponse.id, 'c1');
});

test('Gemini: a used-up allowance is recognised and not retried', async () => {
  quota = true; seen.length = 0;
  const { code, out } = await prove(['gemini']);
  quota = false;
  assert.equal(code, 1);
  assert.match(out, /RESOURCE_EXHAUSTED/);
  assert.equal(seen.filter((s) => s.url.startsWith('/g/')).length, 1);
});

test('Box: uploads once, with attributes first, and reads back the same bytes', async () => {
  seen.length = 0;
  const { code, out } = await prove(['box', join(dir, 'card.png')]);
  assert.equal(code, 0, out);
  assert.match(out, /"identical":true/);
  const uploads = seen.filter((s) => s.url.includes('/upload/'));
  assert.equal(uploads.length, 1);
  assert.ok(uploads[0].body.indexOf('name="attributes"') < uploads[0].body.indexOf('name="file"'));
});

test('Box: a taken name is reported', async () => {
  taken = true;
  const { code, out } = await prove(['box', join(dir, 'card.png')]);
  taken = false;
  assert.equal(code, 1);
  assert.match(out, /item_name_in_use/);
});

test('A missing connector is explained', async () => {
  const { code, out } = await prove(['gemini'], listUrl.replace('/list', '/empty'));
  assert.equal(code, 1);
  assert.match(out, /missing or does not allow this Sprite/);
});

test('Connectors: a list that is not ready just after waking is asked for again', async () => {
  const real = process.env.MAW_GATEWAY_LIST;
  let asked = 0;
  const slow = createServer((_req, res) => { res.statusCode = ++asked < 3 ? 503 : 200; res.end(JSON.stringify({ connections: [{ provider: 'box', gateway_base_url: 'http://pretend/b/' }] })); });
  await new Promise<void>((r) => slow.listen(0, '127.0.0.1', r));
  process.env.MAW_GATEWAY_LIST = `http://127.0.0.1:${(slow.address() as AddressInfo).port}/list`;
  try { assert.equal(await gatewayFor('box'), 'http://pretend/b'); assert.equal(asked, 3); } finally { if (real) process.env.MAW_GATEWAY_LIST = real; else delete process.env.MAW_GATEWAY_LIST; slow.close(); }
});
