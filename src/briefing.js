// Market brief — a scripted flyover per track, derived from the pack's real
// parcel data. Ranks the exposure: biggest expected-loss parcels, the
// under-priced steals, and the breach point. Same math runs for every scene
// (official + community) so a new track ships its intro for free.
import { inBook } from './game.js';
import { BINDING_WAIT_DAYS, FLOODED_HOME_CLAIM_FRACTION } from './rules.js';

export function buildBrief(g, features) {
  const s = g.scene;
  const rows = features
    .map((f) => {
      const p = g.parcels[f.properties.zcta];
      if (!p) return null;
      const sev = p.sev || s.severity;
      const expLoss = sev * p.demand * (p.floodPct / 100) * FLOODED_HOME_CLAIM_FRACTION; // exposure proxy, not expected loss
      return { zcta: p.zcta, center: p.center, demand: p.demand, floodPct: p.floodPct, sev, sfha: p.sfha, expLoss };
    })
    .filter(Boolean);
  if (!rows.length) return null;

  const inScope = rows.filter((r) => inBook(g, r));
  const totalLoss = inScope.reduce((a, r) => a + r.expLoss, 0);
  const homes = inScope.reduce((a, r) => a + r.demand, 0);
  const byLoss = [...inScope].sort((a, b) => b.expLoss - a.expLoss);
  const risks = byLoss.slice(0, 2);
  const riskShare = totalLoss ? Math.round(((risks[0]?.expLoss ?? 0) / totalLoss) * 100) : 0;
  // the steal: dense exposure (premium-rich) with modest flood share
  const med = [...inScope].sort((a, b) => a.demand - b.demand)[Math.floor(inScope.length / 2)]?.demand ?? 0;
  const steal = [...inScope]
    .filter((r) => r.demand >= med && r.floodPct <= 40)
    .sort((a, b) => b.demand * (40 - b.floodPct) - a.demand * (40 - a.floodPct))[0];

  const z = (dz) => Math.min(13.6, Math.max(11, s.zoom + dz));
  const stops = [
    {
      tag: 'THE MARKET',
      line: `${s.name.toUpperCase()} — ${homes.toLocaleString()} homes in scope`,
      sub: `illustrative exposure proxy $${fmt(totalLoss)} · ${g.book ? `${(100*g.bookHomes/g.totalHomes).toFixed(1)}% actual book` : 'whole market'}`,
      center: s.center, zoom: s.zoom, tone: 'map',
    },
    ...risks.map((r, i) => ({
      tag: i === 0 ? 'HIGHEST RISK' : 'RISK #2',
      line: `ZCTA ${r.zcta} — ${r.floodPct}% exposure · $${fmt(r.sev)}/claim`,
      sub: `exposure proxy ${fmt(r.expLoss)} — ${riskShare && i === 0 ? `${riskShare}% of the book's modeled exposure in one area` : 'lives or dies by the map'}`,
      center: r.center, zoom: z(2.6), tone: 'risk',
    })),
    ...(steal
      ? [{
          tag: 'THE STEAL',
          line: `ZCTA ${steal.zcta} — ${steal.demand.toLocaleString()} homes · ${steal.floodPct}% exposure`,
          sub: steal.sfha ? 'in-zone, lower mapped exposure' : 'outside the SFHA — lower mapped exposure, not zero risk',
          center: steal.center, zoom: z(2.6), tone: 'steal',
        }]
      : []),
    {
      tag: 'THE WOUND',
      line: 'the breach point — where the water enters',
      sub: `${s.days}d forecast · ${Math.max(0, s.floodDay - BINDING_WAIT_DAYS + 1)} effective bind days`,
      center: s.epicenter ?? s.center, zoom: z(3), tone: 'wound',
    },
  ];
  return { stops };
}

const fmt = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : Math.round(n));
