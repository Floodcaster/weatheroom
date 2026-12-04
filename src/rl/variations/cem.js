// CEM — cross-entropy search over the 4-knob bot config.
// Genome: [zoneCode(0=any,1=sfha,2=x), headroom 0-15, scanPct 0-50, mitigate 0-1]
// Population sampled Gaussian → score by episode return → refit on elites.
import { createGame, tick, act, dailySeed } from '../../game.js';
import { botChoose } from '../../bot.js';
import { BINDING_WAIT_DAYS } from '../../rules.js';

const NAMES = ['any', 'sfha', 'x'];
const toCfg = (g) => ({ zones: NAMES[Math.max(0, Math.min(2, Math.round(g[0])))], headroom: Math.round(Math.max(0, Math.min(15, g[1]))), scanPct: Math.round(Math.max(0, Math.min(50, g[2]))), mitigate: g[3] > 0.5 ? 1 : 0 });

function scoreCfg(cfg, scene, geojson, seed, share = 100) {
  const g = createGame(scene, geojson, seed, share);
  g.phase = 'play';
  let scans = 0;
  while (g.phase === 'play' && g.day < g.scene.floodDay) {
    for (let guard = 0; g.battery > 0 && guard < 12; guard++) {
      const a = botChoose(g, cfg, scans);
      if (!a) break;
      const res = act(g, a.tool, a.zcta);
      if (!res.ok) break;
      if (a.tool === 'scan') scans += 1;
    }
    scans = 0;
    tick(g);
  }
  const coveredPct = g.totalDemand ? (g.coveredWeight / g.totalDemand) * 100 : 0;
  return coveredPct - 0.2 * g.fairPlan - 5 * g.penalties.length;
}

export function makeCEM({ pop = 16, elite = 4, iters = 8, sigma0 = 4 } = {}) {
  // Prior mean: a sane mid-point config.
  const mu = [0, 5, 25, 0.5];
  const sigma = [sigma0, sigma0, sigma0 * 4, sigma0 / 4];
  const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  let best = null, gen = 0;
  return {
    algo: 'CEM',
    // step() runs one generation; returns {gen, best, bestScore}
    step(scene, geojson, seed, share = 100) {
      const sample = Array.from({ length: pop }, () => mu.map((m, i) => m + gauss() * sigma[i]));
      const scored = sample.map((g) => ({ g, s: scoreCfg(toCfg(g), scene, geojson, seed, share) })).sort((a, b) => b.s - a.s);
      const elites = scored.slice(0, elite);
      for (let i = 0; i < mu.length; i++) {
        mu[i] = elites.reduce((t, e) => t + e.g[i], 0) / elites.length;
        sigma[i] = Math.sqrt(elites.reduce((t, e) => t + (e.g[i] - mu[i]) ** 2, 0) / elites.length) + 0.05;
      }
      gen += 1;
      if (!best || scored[0].s > best.s) best = { cfg: toCfg(scored[0].g), s: scored[0].s };
      return { gen, best: best.cfg, bestScore: best.s };
    },
    iters,
  };
}
