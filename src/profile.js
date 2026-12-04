// Player profile — localStorage + /api/profile (email → playerId).
// Suggested handles are flood-themed; editable before first save.
const KEY = 'mm_profile';

const ADJ = ['Slack', 'King', 'Low', 'High', 'Gray', 'Still', 'Flash', 'Tidal', 'Levee', 'ZoneX'];
const NOUN = ['Watcher', 'Runner', 'Ranger', 'Pilot', 'Scout', 'Keeper', 'Drifter', 'Marshal', 'Surveyor', 'Warden'];
const TAIL = ['Tide', 'Surge', 'Water', 'Levee', 'Flood', 'Gauge', 'Cone', 'Bind'];

export function suggestHandle(rng = Math.random) {
  const pick = (a) => a[Math.floor(rng() * a.length)];
  return `${pick(ADJ)}${pick(NOUN)}_${pick(TAIL)}${Math.floor(rng() * 90 + 10)}`;
}

export function loadProfile() {
  try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
}

export async function createProfile(email, handle, code) {
  const r = await fetch('/api/profile', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, handle, code }),
  });
  const d = await r.json();
  if (!r.ok) throw new Error(d.error || 'profile failed');
  localStorage.setItem(KEY, JSON.stringify(d));
  return d;
}

export async function postScore(profile, stage, g, algo = 'HAND') {
  try {
    const r = await fetch('/api/score', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        playerId: profile.playerId, stage, algo,
        coveredPct: g.coveredPct, fairPlan: g.fairPlan,
        bound: g.boundCount, strikes: g.penalties.length,
      }),
    });
    return await r.json();
  } catch { return null; }
}

export async function getBoard(stage) {
  try {
    const r = await fetch(`/api/score?stage=${stage}`);
    return (await r.json()).board || [];
  } catch { return []; }
}
