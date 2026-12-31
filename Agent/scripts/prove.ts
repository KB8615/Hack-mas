// Proves the connections with as few calls as possible.
//   node scripts/prove.ts gemini
//   node scripts/prove.ts box <picture.png>
// Prints no connection ids, account names or file ids.
import { readFile } from 'node:fs/promises';
import { downloadFile, sha1, uploadFile } from '../src/box.ts';
import { GEMINI_MODEL, generate, type Content } from '../src/gemini.ts';

const [what, file] = process.argv.slice(2);
const started = Date.now();
const report = (o: object) => console.log(JSON.stringify({ ...o, ms: Date.now() - started }));

if (what === 'gemini') {
  const tools = [{
    name: 'list_upcoming_birthdays',
    description: 'Lists birthdays in the next number of days.',
    parameters: { type: 'object', properties: { days: { type: 'integer' } }, required: ['days'] },
  }];
  const system = 'You are Wick, a warm birthday helper. Use tools for facts. Answer in one short sentence.';
  const contents: Content[] = [{ role: 'user', parts: [{ text: 'Who has a birthday in the next 7 days?' }] }];

  const first = await generate({ system, contents, tools });
  const calls = first.content.parts.filter((p) => p.functionCall);
  report({ step: 'tool call', model: GEMINI_MODEL, calls: calls.map((p) => p.functionCall), signed: calls.some((p) => p.thoughtSignature), finish: first.finishReason, usage: first.usage });
  const call = calls[0]?.functionCall;
  if (call?.name !== 'list_upcoming_birthdays' || call.args?.days !== 7) throw new Error('Gemini did not make the expected tool call');

  contents.push(first.content, {
    role: 'user',
    parts: [{ functionResponse: { ...(call.id && { id: call.id }), name: call.name, response: { people: [{ name: 'Pretend Priya', inDays: 3, likes: 'blueberry cake' }] } } }],
  });
  const second = await generate({ system, contents, tools });
  const text = second.content.parts.filter((p) => !p.thought).map((p) => p.text ?? '').join('');
  report({ step: 'answer', text, finish: second.finishReason, usage: second.usage });
  if (!text.includes('Priya')) throw new Error('The answer did not use the tool result');
} else if (what === 'box' && file) {
  const bytes = new Uint8Array(await readFile(file));
  const saved = await uploadFile('make-a-wish-connection-test.png', bytes, 'image/png');
  report({ step: 'uploaded', name: saved.name, size: saved.size, sha1Matches: saved.sha1 === sha1(bytes) });
  const back = await downloadFile(saved.id);
  const same = Buffer.compare(Buffer.from(back), Buffer.from(bytes)) === 0;
  report({ step: 'downloaded', size: back.length, identical: same });
  if (!same) throw new Error('The downloaded file differs');
} else {
  console.error('Usage: node scripts/prove.ts gemini | box <picture.png>');
  process.exitCode = 2;
}
