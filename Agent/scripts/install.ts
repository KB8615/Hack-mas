// Puts Wick on the existing Sprite. It never makes, removes or resizes a Sprite.
//   node scripts/install.ts                          no backend yet: only /health works
//   node scripts/install.ts https://the-site.example  the deployed site's address
import { join } from 'node:path';
import { fly, SPRITE } from './fly.ts';

const site = process.argv[2] ? new URL(process.argv[2]) : undefined;
if (site && site.protocol !== 'https:' && site.hostname !== 'localhost') throw new Error('The site address must start with https.');
const home = '/home/sprite/agent', agent = join(import.meta.dirname, '..');

await fly('sprites', 'file', 'push', '-r', join(agent, 'src'), join(agent, 'package.json'), `${SPRITE}:${home}/`);
await fly('sprites', 'services', 'register', SPRITE, 'http', '--port', '8080', '--cwd', home, ...(site ? ['--env', `MAW_BACKEND_URL=${site.origin}`] : []), '--', 'node', 'src/server.ts');
// Registering the same service again leaves the old program running, so new code needs this.
await fly('sprites', 'services', 'restart', SPRITE, 'http');
console.log(`Wick is installed${site ? ' and knows where the site is' : ', without a site'}.`);
