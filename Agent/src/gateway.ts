// Finds the Sprite's connectors. The gateway adds the real credential to each
// request, so no provider key ever exists on the Sprite.

const listUrl = () => process.env.MAW_GATEWAY_LIST ?? 'http://sprite.internal/v1/gateway/list';

type Connection = { provider: string; gateway_base_url: string };

/** Base URL for a provider, looked up fresh because it contains a private connection id. */
export async function gatewayFor(provider: 'gemini' | 'box'): Promise<string> {
  const res = await fetch(listUrl(), { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`Connector list answered ${res.status}`);
  const { connections = [] } = (await res.json()) as { connections?: Connection[] };
  const found = connections.find((c) => c.provider === provider);
  if (!found) throw new Error(`The ${provider} connector is missing or does not allow this Sprite`);
  return found.gateway_base_url.replace(/\/$/, '');
}
