// POST /api/suggest {pick, free?, handle?} → {ok:true}
// GET  /api/suggest → {votes:{pick:n}, free:[..latest]}
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json' } });

export async function onRequestPost({ request, env }) {
  const b = await request.json().catch(() => ({}));
  const pick = String(b.pick || '').replace(/[^\w-]/g, '').slice(0, 40);
  const free = String(b.free || '').replace(/<[^>]*>/g, '').slice(0, 140);
  if (!pick && !free) return json({ error: 'empty' }, 400);
  if (pick) {
    const key = `suggest:pick:${pick}`;
    const n = +(await env.PLAYERS.get(key) || 0) + 1;
    await env.PLAYERS.put(key, String(n));
  }
  if (free) {
    await env.PLAYERS.put(`suggest:free:${Date.now()}:${crypto.randomUUID().slice(0, 6)}`,
      JSON.stringify({ text: free, handle: String(b.handle || 'anon').slice(0, 24) }));
  }
  return json({ ok: true });
}

export async function onRequestGet({ env }) {
  const list = await env.PLAYERS.list({ prefix: 'suggest:pick:' });
  const votes = {};
  for (const k of list.keys) votes[k.name.slice(13)] = +(await env.PLAYERS.get(k.name) || 0);
  const freeList = await env.PLAYERS.list({ prefix: 'suggest:free:' });
  const free = (await Promise.all(freeList.keys.slice(-10).map((k) => env.PLAYERS.get(k.name, 'json')))).filter(Boolean);
  return json({ votes, free });
}
