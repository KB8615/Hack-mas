/** Makes .env.local with fresh practice passwords the first time. Git ignores that file. */
import { randomBytes } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const file = join(import.meta.dirname, '../.env.local');
if (!existsSync(file)) {
  const secret = (n: number) => randomBytes(n).toString('base64url');
  writeFileSync(file, [
    '# Practice settings for this computer only. Email and chat only pretend.',
    `APP_SECRET=${secret(36)}`,
    `CRON_SECRET=${secret(24)}`,
    `OWNER_PASSWORD=${secret(12)}`,
    `JUDGE_PASSWORD=${secret(12)}`,
    'TIME_ZONE=Asia/Kolkata',
    'MAIL_MODE=fake',
    'SPRITE_MODE=fake',
    '',
  ].join('\n'), { mode: 0o600 });
  console.log('Made Frontend/.env.local with fresh practice passwords. Open that file to see them.');
}
