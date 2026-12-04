// POST /api/score {playerId, stage, coveredPct, fairPlan, bound, strikes, algo?} → posted
// GET  /api/score?stage= → today's top 10 for that stage (daily seed = same storm)
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json' } });

const today = () => new Date().toISOString().slice(0, 10);

export async function onRequestPost({ request, env }) {
  const b = await request.json().catch(() => ({}));
  const p = b.playerId && await env.PLAYERS.get(`profile:${b.playerId}`);
  if (!p) return json({ error: 'unknown player' }, 401);
  if (!/^[a-z0-9-]{2,24}$/.test(b.stage || '')) return json({ error: 'bad stage' }, 400); // official + community stages
  const { handle } = JSON.parse(p);
  const entry = {
    handle,
    algo: /^[A-Z_]{1,12}$/.test(b.algo || '') ? b.algo : 'HAND',
    coveredPct: Math.max(0, Math.min(100, b.coveredPct | 0)),
    fairPlan: b.fairPlan | 0, bound: b.bound | 0, strikes: b.strikes | 0,
    ts: Date.now(),
  };
  const key = `score:${today()}:${b.stage}:${b.playerId}`;
  const prev = await env.PLAYERS.get(key);
  // keep the player's best run of the day — covered% then fewer FAIR Plan losses
  if (prev) {
    const old = JSON.parse(prev);
    if (old.coveredPct > entry.coveredPct || (old.coveredPct === entry.coveredPct && old.fairPlan <= entry.fairPlan)) {
      return json({ posted: false, beat: old });
    }
  }
  await env.PLAYERS.put(key, JSON.stringify(entry));
  return json({ posted: true });
}

export async function onRequestGet({ request, env }) {
  const stage = new URL(request.url).searchParams.get('stage') || 'pajaro';
  const list = await env.PLAYERS.list({ prefix: `score:${today()}:${stage}:` });
  const rows = (await Promise.all(list.keys.map((k) => env.PLAYERS.get(k.name, 'json'))))
    .filter(Boolean)
    .sort((a, b) => b.coveredPct - a.coveredPct || a.fairPlan - b.fairPlan || a.ts - b.ts)
    .slice(0, 10);
  return json({ stage, date: today(), board: rows });
}
