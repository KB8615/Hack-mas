import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';

export const SPRITE = 'make-a-wish';
const root = join(import.meta.dirname, '../..');
const run = promisify(execFile);
/** Runs the project's own flyctl with the project's own sign-in. */
export async function fly(...args: string[]): Promise<string> {
  try {
    return (await run(join(root, '.tools/flyctl/flyctl.exe'), args, { env: { ...process.env, FLY_CONFIG_DIR: join(root, '.fly') }, timeout: 90_000, maxBuffer: 1e7 })).stdout.trim();
  } catch (e) {
    // Arguments and output can hold addresses, so only the shape of the trouble is shown.
    const { code, stderr = '' } = e as { code?: unknown; stderr?: string };
    throw new Error(`flyctl ${args.slice(0, 2).join(' ')} failed (${code}): ${stderr.replace(/https?:\/\/\S+/g, '<address>').slice(0, 300)}`);
  }
}
