// RL environment adapter — MoraMora as an MDP.
// Port boundary: mirrors rsct-marl-experiment env/agent interface
// (encode → discrete key, act → macro-action, step → reward).
import { BINDING_WAIT_DAYS, ANNUAL_PREMIUM_PER_HOME } from '../rules.js';
import { createGame, tick, act, dailySeed, inBook, inForce } from '../game.js';

// Macro-actions over priority-sorted candidates — keeps |A| = 5
// (parcel-choice remains heuristic; the LEARNED part is tool timing).
export const ACTIONS = ['BIND_SFHA', 'BIND_ANY', 'SCAN_TOP', 'MITIGATE_TOP', 'WAIT'];

function topParcel(g, pred) {
  let best = null, bs = -1;
  for (const p of Object.values(g.parcels)) {
    if (!pred(p)) continue;
    const s = p.demand * (0.5 + p.floodPct / 100);
    if (s > bs) { bs = s; best = p; }
  }
  return best;
}

export function encodeState(g) {
  const s = g.scene;
  const fuse = s.floodDay - g.day;
  const fuseBand = fuse < 10 ? 0 : fuse < 20 ? 1 : fuse < 30 ? 2 : fuse < 40 ? 3 : 4;
  const podsBand = g.pods === 0 ? 0 : g.pods < s.pods / 2 ? 1 : 2;
  const total = Object.keys(g.parcels).length;
  let frozen = 0, bound = 0;
  for (const p of Object.values(g.parcels)) { frozen += p.frozen; bound += p.boundDay != null; }
  const frozenBand = frozen / total < 0.1 ? 0 : frozen / total < 0.5 ? 1 : 2;
  const boundBand = bound < 5 ? 0 : bound < 12 ? 1 : 2;
  return `${fuseBand}.${g.battery}.${podsBand}.${frozenBand}.${boundBand}`;
}

// Features for parametric policies (REINFORCE).
export function features(g) {
  const s = g.scene;
  const total = Object.keys(g.parcels).length;
  let frozen = 0, bound = 0, scanned = 0;
  for (const p of Object.values(g.parcels)) { frozen += p.frozen; bound += p.boundDay != null; scanned += p.scanned; }
  return [
    1,
    (s.floodDay - g.day) / s.floodDay,
    g.battery / 4,
    g.pods / s.pods,
    frozen / total,
    bound / total,
    scanned / total,
  ];
}

// Apply one macro-action; returns {applied, r} immediate reward.
export function stepAction(g, idx) {
  const a = ACTIONS[idx];
  const before = g.penalties.length;
  let applied = true, p = null;
  if (a === 'BIND_SFHA') { p = topParcel(g, (q) => inBook(g, q) && q.sfha && !q.frozen && !q.voided && q.boundDay == null); applied = p && act(g, 'bind', p.zcta).ok; }
  else if (a === 'BIND_ANY') { p = topParcel(g, (q) => inBook(g, q) && !q.frozen && !q.voided && q.boundDay == null); applied = p && act(g, 'bind', p.zcta).ok; }
  else if (a === 'SCAN_TOP') { p = topParcel(g, (q) => !q.scanned); applied = p && act(g, 'scan', p.zcta).ok; }
  else if (a === 'MITIGATE_TOP') { p = topParcel(g, (q) => inBook(g, q) && !q.mitigated && q.boundDay == null); applied = p && act(g, 'mitigate', p.zcta).ok; }
  else g.battery = 0; // WAIT = hold for the rest of the day
  let r = -0.01; // time cost
  if ((a === 'BIND_SFHA' || a === 'BIND_ANY') && applied && p && !p.voided) {
    // §61.11(d): a bind that can't mature before the water is a wasted pod —
    // the cardinal sin of the desk. Teach it early or the agent binds late forever.
    r += g.day + BINDING_WAIT_DAYS <= g.scene.floodDay
      ? 0.1 + 0.1 * (p.floodPct / 100)
      : -0.3;
  }
  if (g.penalties.length > before) r -= 0.5;            // strikes hurt immediately
  if (applied === false || applied === undefined) r -= 0.02; // wasted decision
  return { applied: !!applied, r };
}

function inForceCount(g) {
  let n = 0;
  for (const p of Object.values(g.parcels)) {
    if (inForce(p, g.day)) n += 1;
  }
  return n;
}

// Terminal return: the game's own score first (covered% — what humans optimize
// and what the board ranks), P&L as a gentle severity-normalized nudge so the
// agent feels adverse selection without abandoning the coverage mandate.
function terminal(g) {
  const coveredPct = g.totalDemand ? (g.coveredWeight / g.totalDemand) * 100 : 0;
  const pnl = 100 * (g.premiums - g.claims - g.fines) / Math.max(1, g.totalDemand * ANNUAL_PREMIUM_PER_HOME);
  return coveredPct - 0.2 * g.fairPlan - 5 * g.penalties.length + 0.5 * pnl;
}

// Run a full episode with a learner {act(stateKey)->idx, learn(s,a,r,s2,done), onEpisodeEnd}
export function runEpisode(agent, scene, geojson, seed = dailySeed(scene.id), share = 100) {
  const g = createGame(scene, geojson, seed, share);
  g.phase = 'play';
  let ret = 0;
  while (g.phase === 'play' && g.day < g.scene.floodDay) {
    for (let guard = 0; g.battery > 0 && guard < 12; guard++) {
      const s = encodeState(g);
      const a = agent.act(s, g);
      const { applied, r } = stepAction(g, a);
      if (!applied) break;
      const s2 = encodeState(g);
      ret += r;
      agent.learn?.(s, a, r, s2, false);
      if (g.phase !== 'play') break;
    }
    tick(g);
    ret += 0.02 * inForceCount(g); // dense early-bind nudge (in-force book earns)
  }
  ret += terminal(g);
  agent.onEpisodeEnd?.(terminal(g));
  return { ret, covered: g.coveredWeight, fairPlan: g.fairPlan, strikes: g.penalties.length };
}
