// POST /api/profile {email, handle, code} → {playerId, handle}
// Invite-gated identity-lite: a valid KV code is required to register.
// GET /api/profile?id= → profile
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json' } });

export async function onRequestPost({ request, env }) {
  const { email, handle, code } = await request.json().catch(() => ({}));
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email || '')) return json({ error: 'bad email' }, 400);
  const clean = String(handle || '').replace(/[^\w]/g, '').slice(0, 18);
  if (clean.length < 3) return json({ error: 'bad handle' }, 400);

  const key = `email:${email.toLowerCase()}`;
  const existing = await env.PLAYERS.get(key);
  if (existing) {
    const p = JSON.parse(await env.PLAYERS.get(`profile:${existing}`));
    if (p.handle !== clean) { p.handle = clean; await env.PLAYERS.put(`profile:${existing}`, JSON.stringify(p)); }
    return json({ playerId: existing, handle: p.handle, returning: true });
  }

  // invite gate — codes live in KV as code:{CODE} → {"uses":n,"max":n}
  const ck = `code:${String(code || '').toUpperCase()}`;
  const raw = await env.PLAYERS.get(ck);
  if (!raw) return json({ error: 'bad code' }, 403);
  const c = JSON.parse(raw);
  if (c.uses >= c.max) return json({ error: 'code spent' }, 403);
  c.uses += 1;
  await env.PLAYERS.put(ck, JSON.stringify(c));

  const playerId = crypto.randomUUID().slice(0, 12);
  const confirmToken = crypto.randomUUID();
  await env.PLAYERS.put(`profile:${playerId}`, JSON.stringify({ email: email.toLowerCase(), handle: clean, code: ck.slice(5), verified: false, confirmToken, created: Date.now() }));
  await env.PLAYERS.put(key, playerId);
  return json({ playerId, handle: clean });
}

export async function onRequestGet({ request, env }) {
  const id = new URL(request.url).searchParams.get('id');
  const p = id && await env.PLAYERS.get(`profile:${id}`);
  return p ? new Response(p, { headers: { 'content-type': 'application/json' } }) : json({ error: 'not found' }, 404);
}
