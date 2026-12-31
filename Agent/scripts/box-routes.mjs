// Finds out which Box routes the connector allows. Run on the Sprite: node box-routes.mjs
// Prints statuses and field names only: no ids, addresses or account names.
const list = await (await fetch('http://sprite.internal/v1/gateway/list')).json();
const base = list.connections.find((c) => c.provider === 'box').gateway_base_url.replace(/\/$/, '');
const say = (step, status, more = {}) => console.log(JSON.stringify({ step, status, ...more }));
const call = async (method, path, body) => {
  const form = body instanceof FormData;
  const res = await fetch(base + path, { method, body: form ? body : body && JSON.stringify(body), headers: body && !form ? { 'content-type': 'application/json' } : {} });
  const text = await res.text();
  let data; try { data = JSON.parse(text); } catch { data = {}; }
  return { status: res.status, data, code: data.code ?? data.error };
};
const folder = async (step, name, parent) => {
  const r = await call('POST', '/2.0/folders', { name, parent: { id: parent } });
  const c = r.data.context_info?.conflicts;
  say(step, r.status, { code: r.code, conflicts: Array.isArray(c) ? 'array' : typeof c, conflictHasId: !!(Array.isArray(c) ? c[0] : c)?.id });
  return r.data.id ?? (Array.isArray(c) ? c[0] : c)?.id;
};
const root = await folder('make folder', 'Make a Wish connection test', '0');
await folder('make it again', 'Make a Wish connection test', '0');
if (root) {
  const inner = await folder('make folder inside', 'Pretend Priya', root);
  const items = await call('GET', `/2.0/folders/${root}/items?fields=id,type,name,size,sha1,created_at&limit=1000`);
  say('list folder', items.status, { code: items.code, entries: items.data.entries?.map((e) => [e.type, e.name]) });
  for (const step of ['upload into folder', 'upload the same name']) {
    const f = new FormData();
    f.append('attributes', JSON.stringify({ name: 'list.txt', parent: { id: inner } }));
    f.append('file', new Blob(['Pretend Priya, 3 March'], { type: 'text/plain' }), 'list.txt');
    const r = await call('POST', '/upload/files/content', f);
    const c = r.data.context_info?.conflicts;
    say(step, r.status, { code: r.code, conflict: c && Object.keys(c), sha1: !!(r.data.entries?.[0] ?? c)?.sha1 });
    const id = r.data.entries?.[0]?.id ?? c?.id;
    if (id && step.startsWith('upload into')) say('file details', (await call('GET', `/2.0/files/${id}`)).status);
  }
}
const s = await call('GET', '/2.0/search?query=nothing&limit=1'); say('search', s.status, { code: s.code });
