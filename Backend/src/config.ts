import { SettingsError } from './mailer.ts';

export interface Config {
  appSecret: string;
  ownerPassword: string;
  judgePassword: string;
  cronSecret: string;
  timeZone: string;
  production: boolean;
  /** The only address reminder emails can go to. Empty means reminders stay inside the app. */
  ownerReminderEmail: string;
  limits: {
    emailsPerVisitorPerDay: number;
    emailsAllJudgesPerDay: number;
    emailsPerDay: number;
    chatsPerVisitorPerDay: number;
    chatsPerDay: number;
    chatsPerMinute: number;
    keepsakesPerVisitorPerDay: number;
    keepsakesPerDay: number;
    signInTriesPer15Min: number;
    judgeVisitsPerHour: number;
  };
}

export function configFromEnv(env: Record<string, string | undefined> = process.env): Config {
  const problems: string[] = [];
  const need = (name: string, min: number) => {
    const v = env[name] ?? '';
    if (v.length < min) problems.push(`${name} must be at least ${min} characters`);
    return v;
  };
  const num = (name: string, fallback: number) => {
    const raw = env[name];
    if (raw === undefined || raw === '') return fallback;
    const v = Number(raw);
    if (!Number.isInteger(v) || v < 0) problems.push(`${name} must be a whole number`);
    return v;
  };
  const c: Config = {
    appSecret: need('APP_SECRET', 32),
    ownerPassword: need('OWNER_PASSWORD', 12),
    judgePassword: need('JUDGE_PASSWORD', 10),
    cronSecret: need('CRON_SECRET', 16),
    timeZone: env.TIME_ZONE || 'Asia/Kolkata',
    production: env.NODE_ENV === 'production',
    ownerReminderEmail: (env.OWNER_REMINDER_EMAIL ?? '').trim(),
    limits: {
      emailsPerVisitorPerDay: num('EMAILS_PER_VISITOR_PER_DAY', 3),
      emailsAllJudgesPerDay: num('EMAILS_ALL_JUDGES_PER_DAY', 25),
      emailsPerDay: num('EMAILS_PER_DAY', 40),
      chatsPerVisitorPerDay: num('CHATS_PER_VISITOR_PER_DAY', 20),
      chatsPerDay: num('CHATS_PER_DAY', 150),
      chatsPerMinute: num('CHATS_PER_MINUTE', 5),
      keepsakesPerVisitorPerDay: num('KEEPSAKES_PER_VISITOR_PER_DAY', 20),
      keepsakesPerDay: num('KEEPSAKES_PER_DAY', 200),
      signInTriesPer15Min: num('SIGN_IN_TRIES_PER_15_MIN', 10),
      judgeVisitsPerHour: num('JUDGE_VISITS_PER_HOUR', 30),
    },
  };
  if (c.ownerPassword && c.ownerPassword === c.judgePassword) problems.push('OWNER_PASSWORD and JUDGE_PASSWORD must be different');
  if (problems.length) throw new SettingsError(`Backend settings need attention: ${problems.join('; ')}.`);
  return c;
}
