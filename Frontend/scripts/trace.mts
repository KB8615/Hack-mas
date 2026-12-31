/** Lists what the hosted /api function would carry, and fails if a needed file is missing or a private one is in. */
import { readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

const root = join(import.meta.dirname, '../..');
const nft = join(import.meta.dirname, '../.next/server/app/api/[...path]/route.js.nft.json');
const files: string[] = JSON.parse(readFileSync(nft, 'utf8')).files.map((f: string) => relative(root, join(dirname(nft), f)).replaceAll('\\', '/'));
const size = (f: string) => { try { const s = statSync(join(root, f)); return s.isFile() ? s.size : 0; } catch { return 0; } };
const groups = new Map<string, number>();
for (const f of files) { const k = f.split('/').slice(0, f.includes('node_modules') ? 4 : 3).join('/'); groups.set(k, (groups.get(k) ?? 0) + size(f)); }
for (const [k, n] of [...groups].sort((a, b) => b[1] - a[1]).slice(0, 25)) console.log(`${(n / 1e6).toFixed(2).padStart(8)} MB  ${k}`);
console.log(`${files.length} files, ${(files.reduce((t, f) => t + size(f), 0) / 1e6).toFixed(1)} MB (the limit on Vercel is 250 MB)`);

const need: [string, RegExp][] = [
  ['card fonts', /Backend\/assets\/fonts\/Caveat_700Bold\.ttf$/],
  ['HarfBuzz WebAssembly', /harfbuzzjs\/dist\/harfbuzz\.wasm$/],
  ['native PNG drawer', /resvgjs\.[\w-]+\.node$/],
  ['Postgres client', /node_modules\/pg\/lib\/index\.js$/],
  ['mail client', /node_modules\/nodemailer\/dist\/.+js$/],
];
const missing = need.filter(([, re]) => !files.some((f) => re.test(f))).map(([n]) => n);
const secret = files.filter((f) => /(^|\/)(\.env(?!\.example)|\.fly|\.tools|\.sprites|\.data|\.npm-cache)/.test(f));
if (missing.length) console.error('MISSING:', missing.join(', '));
if (secret.length) console.error('PRIVATE FILES INCLUDED:', secret.length, secret.slice(0, 5).join(', '));
process.exitCode = missing.length || secret.length ? 1 : 0;
if (!process.exitCode) console.log('Everything needed is in, and nothing private.');
