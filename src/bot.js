// MoraMora bot — policy search made playable. A config is a policy
// parameterization; botChoose() maps (state, config) → action each tick.
import { BINDING_WAIT_DAYS } from './rules.js';
import { inBook } from './game.js';

// Config: { zones:'any'|'sfha'|'x', headroom:0-15, scanPct:0-50, mitigate:0|1 }
export const ARCHETYPES = {
  auditor:  { zones: 'any',  headroom: 10, scanPct: 50, mitigate: 1 },
  cowboy:   { zones: 'x',    headroom: 0,  scanPct: 10, mitigate: 0 },
  actuary:  { zones: 'any',  headroom: 5,  scanPct: 30, mitigate: 1 },
};

export function serialize(cfg) {
  return `${cfg.zones}.${cfg.headroom}.${cfg.scanPct}.${cfg.mitigate}`;
}

export function parseBot(s) {
  const [zones, h, sc, m] = String(s || '').split('.');
  if (!['any', 'sfha', 'x'].includes(zones)) return null;
  return { zones, headroom: +h || 0, scanPct: +sc || 0, mitigate: +m ? 1 : 0 };
}

export function cfgName(cfg) {
  for (const [name, a] of Object.entries(ARCHETYPES)) {
    if (a.zones === cfg.zones && a.headroom === cfg.headroom && a.scanPct === cfg.scanPct && a.mitigate === cfg.mitigate)
      return name.toUpperCase();
  }
  return 'CUSTOM';
}

// Decision order per day: if the top-priority parcel can't mature a bind
// (day + wait + headroom > floodDay), MITIGATE it if allowed; else skip.
// Scans throttle to scanPct of the daily battery.
export function botChoose(g, cfg, scansToday) {
  const zoneOk = (p) => cfg.zones === 'any' || (cfg.zones === 'sfha' ? p.sfha : !p.sfha);
  const candidates = Object.values(g.parcels)
    .filter((p) => inBook(g, p) && !p.frozen && !p.voided && p.boundDay == null && !p.mitigated && zoneOk(p))
    .sort((a, b) => b.demand * (0.5 + b.floodPct / 100) - a.demand * (0.5 + a.floodPct / 100));
  if (!candidates.length) return null;
  const top = candidates[0];

  if (!top.scanned && cfg.scanPct > 0 && scansToday < Math.max(1, Math.round(4 * (cfg.scanPct / 100)))) {
    return { tool: 'scan', zcta: top.zcta };
  }
  const matures = g.day + BINDING_WAIT_DAYS + cfg.headroom <= g.scene.floodDay;
  if (matures) return { tool: 'bind', zcta: top.zcta };
  if (cfg.mitigate) return { tool: 'mitigate', zcta: top.zcta };
  return null;
}
