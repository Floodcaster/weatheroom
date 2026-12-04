// MoraMora game engine — deterministic, seeded, pure-JS state machine.
// Outcome resolves from (seed, ordered inputs) → replayable (DESIGN.md §9).
import { BINDING_WAIT_DAYS, BATTERY_PER_DAY, PREMIUM_PER_DAY, FINE_PER_STRIKE, MITIGATION_CREDIT } from './rules.js';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

function centroid(geom) {
  const ring = geom.type === 'Polygon' ? geom.coordinates[0] : geom.coordinates[0][0];
  let x = 0, y = 0;
  for (const [lng, lat] of ring) { x += lng; y += lat; }
  return [x / ring.length, y / ring.length];
}

// Approx polygon area in km² — real geometry, used as exposure weight
// (critic fix F1: parcels must differentiate on bind value).
function areaKm2(geom) {
  const rings = geom.type === 'Polygon' ? [geom.coordinates[0]] : geom.coordinates.map((p) => p[0]);
  let a = 0;
  for (const ring of rings) {
    const lat0 = ring[0][1] * (Math.PI / 180);
    const kx = 111.32 * Math.cos(lat0), ky = 110.57;
    for (let i = 0; i < ring.length - 1; i++) {
      a += (ring[i][0] * kx) * (ring[i + 1][1] * ky) - (ring[i + 1][0] * kx) * (ring[i][1] * ky);
    }
  }
  return Math.abs(a) / 2;
}

function distKm(a, b) {
  const dx = (a[0] - b[0]) * 111.32 * Math.cos(((a[1] + b[1]) / 2) * (Math.PI / 180));
  const dy = (a[1] - b[1]) * 110.57;
  return Math.hypot(dx, dy);
}

// Daily-seed: same storm for everyone that day.
export function dailySeed(sceneId) {
  const d = new Date().toISOString().slice(0, 10);
  return hashStr(`${sceneId}:${d}`);
}

// Portfolio constraint: a carrier only acts on its own book.
export function inBook(g, p) { return !g.book || g.book.has(p.zcta); }

export function createGame(scene, geojson, seed = dailySeed(scene.id), share = 100) {
  const rng = mulberry32(seed);
  const parcels = {};
  let totalHomes = 0;
  for (const f of geojson.features) {
    const p = f.properties;
    const c = centroid(f.geometry);
    const area = areaKm2(f.geometry);
    // Real exposure: ACS B25001 housing units when baked into the pack,
    // else the legacy area-weighted estimate.
    const demand = Math.max(1, Math.round(p.homes ?? area * (p.sfha ? 8 : 4)));
    parcels[p.zcta] = {
      zcta: p.zcta, county: p.county, sfha: !!p.sfha,
      floodPct: p.flood_pct_a ?? 0, center: c, area, demand,
      sev: p.sev > 0 ? p.sev : 0,
      scanned: false, frozen: false, boundDay: null, mitigated: false,
      voided: false, flooded: false, floodRoll: rng(),
    };
    totalHomes += demand;
  }

  // Market-share book: seeded fixed order, take parcels until the home
  // target is met — share=10's book is a subset of share=20's.
  let book = null, bookHomes = totalHomes, totalDemand = totalHomes;
  if (share < 100) {
    const target = (share / 100) * totalHomes;
    const brng = mulberry32(seed ^ 0x9e3779b9);
    const order = Object.values(parcels).map((p) => [brng(), p]).sort((a, b) => a[0] - b[0]);
    book = new Set();
    bookHomes = 0;
    for (const [, p] of order) {
      if (bookHomes >= target) break;
      book.add(p.zcta); bookHomes += p.demand;
    }
    totalDemand = bookHomes;
  }

  // Seeded wobble path: cone center starts offset from epicenter, converges
  // with jitter — the front is the unknown, drawn once, replayable.
  const startAng = rng() * Math.PI * 2;
  const startOff = scene.coneR0 * (0.55 + rng() * 0.3);
  const jitters = Array.from({ length: scene.days + 1 }, () => (rng() - 0.5) * 2);

  // Tracked household: the flooded-relevant parcel nearest scene center.
  const vals = Object.values(parcels);
  const household = vals.reduce((a, b) =>
    distKm(a.center, scene.center) < distKm(b.center, scene.center) ? a : b);

  const cosLat = 111.32 * Math.cos(scene.epicenter[1] * Math.PI / 180);
  const coneStart = [
    scene.epicenter[0] + Math.cos(startAng) * startOff / cosLat,
    scene.epicenter[1] + Math.sin(startAng) * startOff / 110.57,
  ];

  return {
    scene, seed, phase: 'title', day: 0,
    pods: scene.pods, battery: BATTERY_PER_DAY,
    parcels, totalDemand, householdZcta: household.zcta,
    book, bookHomes, totalHomes, share,
    coneStart, cone: { center: coneStart.slice(), radius: scene.coneR0 },
    jitters,
    shield: false, moratoriumOn: false,
    penalties: [], fairPlan: 0,
    coveredWeight: 0, boundCount: 0, floodedCount: 0, coveredParcels: [],
    premiums: 0, claims: 0, fines: 0,
    log: [],
  };
}

function say(g, msg) { g.log = [...g.log.slice(-3), { day: g.day, msg }]; }

export function coneAt(g, day) {
  const s = g.scene;
  const t = Math.min(1, day / s.floodDay);
  const j = g.jitters[day] ?? 0;
  const cosLat = 111.32 * Math.cos(s.epicenter[1] * Math.PI / 180);
  return {
    center: [
      g.coneStart[0] + (s.epicenter[0] - g.coneStart[0]) * t + j * s.coneR1 * 0.12 / cosLat,
      g.coneStart[1] + (s.epicenter[1] - g.coneStart[1]) * t + j * s.coneR1 * 0.12 / 110.57,
    ],
    radius: s.coneR0 + (s.coneR1 - s.coneR0) * t,
  };
}

export function tick(g) {
  if (g.phase !== 'play') return g;
  g.day += 1;
  g.battery = BATTERY_PER_DAY; // spend-or-lose refill
  g.cone = coneAt(g, g.day);

  // Premium accrual: every in-force policy earns ~$2.19/day per demand unit.
  // §61.11(d) — a bind counts only after the 30-day wait matures.
  for (const p of Object.values(g.parcels)) {
    if (p.boundDay != null && !p.voided && p.boundDay + BINDING_WAIT_DAYS <= g.day) {
      g.premiums += PREMIUM_PER_DAY * p.demand;
    }
  }

  const s = g.scene;
  if (g.day === s.moratoriumDay) {
    g.moratoriumOn = true;
    say(g, 'binding moratorium — perimeter closing');
  }
  if (s.declareDay && g.day === s.declareDay) {
    g.shield = true;
    say(g, 'emergency declared — §675.1 shield up');
  }
  if (g.moratoriumOn) {
    for (const p of Object.values(g.parcels)) {
      if (!p.frozen && distKm(p.center, g.cone.center) <= g.cone.radius) p.frozen = true;
    }
  }
  if (g.day >= s.floodDay) resolveFlood(g);
  return g;
}

export function act(g, tool, zcta) {
  const p = g.parcels[zcta];
  if (!p || g.phase !== 'play') return { ok: false };
  if (g.battery <= 0) { say(g, 'desk-hours spent — tomorrow'); return { ok: false }; }

  if (tool === 'scan') {
    g.battery -= 1; p.scanned = true;
    const matures = g.day + BINDING_WAIT_DAYS;
    say(g, `scan ${p.zcta}: ${p.sfha ? 'SFHA' : 'X'} · risk ${Math.round(p.floodPct)} · binds mature day ${matures}${matures > g.scene.floodDay ? ' — too late' : ''}`);
    return { ok: true, parcel: p, matures };
  }
  if (tool === 'bind') {
    if (!inBook(g, p)) { say(g, `${p.zcta} outside your book`); return { ok: false }; }
    g.battery -= 1;
    if (p.frozen) {
      p.voided = true; g.penalties.push(`voided bind ${p.zcta} (moratorium)`); g.fines += FINE_PER_STRIKE;
      say(g, `§61.11 strike — bind inside moratorium is VOID`);
      return { ok: true, voided: true };
    }
    if (g.pods <= 0) { say(g, 'no pods left'); g.battery += 1; return { ok: false }; }
    if (p.boundDay != null) return { ok: false };
    g.pods -= 1; g.boundCount += 1; p.boundDay = g.day;
    const matures = g.day + BINDING_WAIT_DAYS;
    say(g, `bound ${p.zcta} — in force day ${matures}${matures > g.scene.floodDay ? ' · AFTER the water' : ''}`);
    return { ok: true };
  }
  if (tool === 'mitigate') {
    if (!inBook(g, p)) { say(g, `${p.zcta} outside your book`); return { ok: false }; }
    if (p.mitigated || g.pods <= 0) { say(g, g.pods <= 0 ? 'no pods left' : 'already mitigated'); return { ok: false }; }
    g.battery -= 1; g.pods -= 1; p.mitigated = true;
    say(g, `mitigation on ${p.zcta} — loss cut, CRS credit`);
    return { ok: true };
  }
  if (tool === 'pickup') {
    g.battery -= 1;
    if (g.shield) {
      g.penalties.push(`illegal pickup ${p.zcta} (§675.1 shield)`); g.fines += FINE_PER_STRIKE;
      say(g, 'Commissioner fine — non-renewal inside the shield');
      return { ok: true, fined: true };
    }
    if (p.boundDay == null) { g.battery += 1; return { ok: false }; }
    p.boundDay = null; g.pods += 1;
    say(g, `non-renewal filed on ${p.zcta} — 75-day fuse started`);
    return { ok: true };
  }
  return { ok: false };
}

function resolveFlood(g) {
  const s = g.scene;
  for (const p of Object.values(g.parcels)) {
    if (s.physics === 'levee') {
      // Binary: the whole protected valley floor goes at once near the breach.
      p.flooded = distKm(p.center, s.epicenter) <= 16 && (p.sfha || p.floodPct >= 55);
    } else if (s.physics === 'pluvial') {
      // AR ignores the map — Zone X takes hits too.
      p.flooded = p.floodRoll < 0.12 + p.floodPct / 300 + (p.sfha ? 0.12 : 0);
    } else {
      // Coastal compound — correlated shoreline band floods at once.
      // (At ZCTA grain the waterfront SFHA slivers average to ~0; distance
      // to the surge epicenter is the honest proxy.)
      p.flooded = distKm(p.center, s.epicenter) <= 4.5;
    }
  }
  let covered = 0;
  for (const p of Object.values(g.parcels)) {
    if (!p.flooded) continue;
    g.floodedCount += 1;
    const inForce = p.boundDay != null && p.boundDay + BINDING_WAIT_DAYS <= s.floodDay;
    if (inForce) {
      covered += p.demand;
      g.coveredParcels.push({ zcta: p.zcta, sfha: p.sfha });
      // ZCTA mean paid loss (NFIP) × homes covered; county median as
      // fallback, mitigation earns the CRS credit.
      g.claims += (p.sev || s.severity) * p.demand * (p.mitigated ? 1 - MITIGATION_CREDIT : 1);
    } else if (!p.mitigated && inBook(g, p)) {
      g.fairPlan += 1;
    }
  }
  g.coveredWeight = covered;
  g.phase = 'flood';
  say(g, s.physics === 'levee' ? 'LEVEE BREACH' : 'the water arrives');
}

// Rally-stage medals — evaluated after the water. Ids from scene.challenges.
export function evalMedals(g) {
  const s = g.scene;
  const checks = {
    contrarian: () => g.coveredParcels.filter((p) => !p.sfha).length >= 3,
    cleanbook: () => g.penalties.length === 0,
    ninth: () => {
      const h = g.parcels[g.householdZcta];
      return h?.boundDay != null && h.boundDay + BINDING_WAIT_DAYS <= s.floodDay;
    },
  };
  return (s.challenges || []).filter((id) => checks[id]?.()).map((id) => id);
}
