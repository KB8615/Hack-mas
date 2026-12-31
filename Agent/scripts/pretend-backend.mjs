// Runs on the Sprite for under a minute, only to check Wick before the real site is online. Pretend data only.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
setTimeout(() => process.exit(), 55_000);
const id = '00000000-0000-4000-8000-000000000001';
const person = { id, name: 'Pretend Priya', relationship: 'Friend', birthMonth: 3, birthDay: 3, birthYear: null, hasEmail: true, notes: [{ id, text: 'Loves lemon cake' }], when: 'on 3 March', next: { date: '2027-03-03', inDays: 62, turning: null } };
const options = JSON.parse(readFileSync('/tmp/options.json', 'utf8')), png = readFileSync('/tmp/card.png');
createServer((req, res) => {
  const path = req.url.replace('/api/agent', '').split('?')[0];
  if (path.endsWith('.png')) return res.end(png);
  const out = { '/upcoming': { date: '2026-12-31', today: [], week: [], month: [] }, '/people': { people: [person] }, [`/people/${id}`]: person, '/outbox': { letters: [] }, '/postcard-options': options, [`/cards/${id}`]: { id, personId: id, design: {} } }[path];
  res.writeHead(out ? 200 : 404, { 'content-type': 'application/json' }).end(JSON.stringify(out ?? {}));
}).listen(8799, '127.0.0.1');
