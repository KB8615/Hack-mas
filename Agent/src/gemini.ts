import { gatewayFor } from './gateway.ts';

export const GEMINI_MODEL = 'gemini-3.5-flash-lite';

export type Part = {
  text?: string;
  thought?: boolean;
  thoughtSignature?: string;
  functionCall?: { id?: string; name: string; args?: Record<string, unknown> };
  functionResponse?: { id?: string; name: string; response: Record<string, unknown> };
};
export type Content = { role: 'user' | 'model'; parts: Part[] };
export type Tool = { name: string; description: string; parameters: Record<string, unknown> };

export class GeminiError extends Error {
  status: number;
  code: string;
  /** True when Gemini says it is the allowance for the day, not the minute, that is gone. */
  daily: boolean;
  constructor(status: number, code: string, message: string, daily = false) {
    super(message);
    this.status = status;
    this.code = code;
    this.daily = daily;
  }
  /** True when the free allowance (per minute or per day) is used up. */
  get outOfQuota() {
    return this.status === 429;
  }
}

/** The quota that ran out is named in the error's details, such as "GenerateRequestsPerDayPerProjectPerModel-FreeTier". */
const dailyLimit = (error: any): boolean =>
  (Array.isArray(error?.details) ? error.details : []).some((d: any) =>
    (Array.isArray(d?.violations) ? d.violations : []).some((v: any) => /per_?day/i.test(`${v?.quotaId} ${v?.quotaMetric}`)));

/**
 * One request to Gemini. Add the returned `content` to the history unchanged:
 * its parts can carry thought signatures that the next request must include.
 */
export async function generate(input: {
  system?: string;
  contents: Content[];
  tools?: Tool[];
  /** Keep the tools in view but ask for words only. */
  wordsOnly?: boolean;
  maxOutputTokens?: number;
  signal?: AbortSignal;
}): Promise<{ content: Content; usage: Record<string, unknown>; finishReason?: string }> {
  const base = await gatewayFor('gemini');
  const res = await fetch(`${base}/v1beta/models/${GEMINI_MODEL}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    signal: AbortSignal.any([AbortSignal.timeout(30_000), ...(input.signal ? [input.signal] : [])]),
    body: JSON.stringify({
      ...(input.system && { systemInstruction: { parts: [{ text: input.system }] } }),
      contents: input.contents,
      ...(input.tools && { tools: [{ functionDeclarations: input.tools }] }),
      ...(input.wordsOnly && { toolConfig: { functionCallingConfig: { mode: 'NONE' } } }),
      generationConfig: { maxOutputTokens: input.maxOutputTokens ?? 1024 },
    }),
  });
  const body = (await res.json().catch(() => ({}))) as any;
  if (!res.ok) {
    throw new GeminiError(res.status, body.error?.status ?? 'UNKNOWN', body.error?.message ?? `Gemini answered ${res.status}`, dailyLimit(body.error));
  }
  const candidate = body.candidates?.[0];
  if (!candidate?.content?.parts) {
    throw new GeminiError(res.status, candidate?.finishReason ?? 'EMPTY', 'Gemini returned no answer');
  }
  return { content: candidate.content, usage: body.usageMetadata ?? {}, finishReason: candidate.finishReason };
}
