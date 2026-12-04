// Real flood-insurance rules, as game constants. Every value here traces to a
// real statute/regulation — see docs/DESIGN.md §8 for citations.

// 44 CFR §61.11(d): standard NFIP binding wait (game-days).
export const BINDING_WAIT_DAYS = 30;
// §61.11(a): wait inside the 13 months after a FIRM map revision.
export const REMAP_WAIT_DAYS = 1;
// Ins. Code §678(c): non-renewal notice fuse.
export const NONRENEWAL_FUSE_DAYS = 75;
// Ins. Code §675.1 / §675.55: post-declaration non-renewal shield.
export const SHIELD_DAYS = 365;

export const FLOOD_PHYSICS = {
  pluvial:   { label: 'Pluvial / flash',      warning: 'short' },
  coastal:   { label: 'Coastal compound',     warning: 'long'  },
  levee:     { label: 'Riverine / levee breach', warning: 'binary' },
};

// Wall-clock pacing: one game-day per tick. ~90-second stages.
export const DAY_MS = 1500;
// Daily action pool — spend-or-lose (critic fix F3: forces a decision cadence).
export const BATTERY_PER_DAY = 4;

// Desk economics — calibrated from geocertdb2026 NFIP claims
// (s3://swarm-floodrsct-data/raw/geocertdb2026/nfip_claims_zcta.parquet,
// median mean-loss-per-claim joined to county FIPS):
//   LA County  $7,049 · SF County $11,528 · Monterey (Pajaro) $16,552
// Premium: NFIP national average ≈ $800/yr → $2.19 per in-force day.
// Fine: administrative penalty per strike (Ins. Code scale) — $5,000.
export const PREMIUM_PER_DAY = 800 / 365;
export const FINE_PER_STRIKE = 5000;
export const MITIGATION_CREDIT = 0.4; // CRS-flavored claim reduction

// Stage challenges — rally-stage medals. check ids evaluated in game.js.
export const CHALLENGES = {
  contrarian: { label: 'CONTRARIAN',   desc: 'cover ≥3 Zone X parcels — bet against the map' },
  cleanbook:  { label: 'CLEAN BOOK',   desc: 'finish with zero strikes' },
  ninth:      { label: 'NINTH STREET', desc: 'the household was covered when the water came' },
};

export const SCENES = [
  {
    id: 'la',
    name: 'Los Angeles',
    physics: 'pluvial',
    event: 'AR pluvial flooding (Jan–Feb 2023)',
    center: [-118.24, 34.05],
    zoom: 10.4,
    stageNo: 1,
    days: 40,
    pods: 14,
    moratoriumDay: 16,   // storm imminent → binding freeze inside cone
    declareDay: null,    // no shield stage 1
    floodDay: 40,
    epicenter: [-118.25, 34.10],
    coneR0: 22,          // km — wide, noncommittal cone (pluvial unknown)
    coneR1: 7,
    tools: ['scan', 'bind'],
    severity: 7049,      // median NFIP loss/claim, LA County (geocertdb2026)
    sheet: {
      forecast: 'AR breaks up — water falls anywhere on the map',
      surface: 'scattered hits — Zone X takes losses too',
      hazard: 'no shield this stage · moratorium slams day 16',
    },
    challenges: ['contrarian'],
    tier: 'NOVICE',
    whofor: 'first storm — scattered hits, forgiving fuse',
    lesson: 'the AR does not read your flood map — Zone X took losses the SFHA layer painted safe',
    householdLabel: 'Sepulveda Basin block',
  },
  {
    id: 'sf',
    name: 'San Francisco',
    physics: 'coastal',
    event: 'King tide + surge + AR (Dec 2022–Jan 2023)',
    center: [-122.42, 37.77],
    zoom: 10.6,
    stageNo: 2,
    days: 60,
    pods: 20,
    moratoriumDay: 44,
    declareDay: 52,
    floodDay: 60,
    epicenter: [-122.39, 37.80],
    coneR0: 14,          // narrower — tide math is knowable, surge timing isn't
    coneR1: 4,
    tools: ['scan', 'bind', 'mitigate'],
    severity: 11528,     // SF County
    sheet: {
      forecast: 'king tide is knowable · the surge band is not',
      surface: 'correlated — the whole shoreline band floods at once',
      hazard: 'double jeopardy: moratorium day 44 · §675.1 shield day 52',
    },
    challenges: ['cleanbook'],
    tier: 'INTERMEDIATE',
    whofor: 'double jeopardy — two laws land in the same week',
    lesson: 'moratorium and shield can land in the same week — the law moves faster than your book',
    householdLabel: 'Mission Creek rowhouse',
  },
  {
    id: 'pajaro',
    name: 'Pajaro',
    physics: 'levee',
    event: 'Pajaro River levee breach (2023-03-11, DR-4699)',
    center: [-121.75, 36.90],
    zoom: 11.4,
    stageNo: 3,
    days: 45,
    pods: 18,
    moratoriumDay: 30,
    declareDay: 38,
    floodDay: 45,
    epicenter: [-121.762, 36.905], // ~Murphy Crossing breach site
    coneR0: 9,           // the unknown is WHERE along the levee, not if
    coneR1: 1.5,
    tools: ['scan', 'bind', 'mitigate', 'pickup'],
    severity: 16552,     // Monterey County — rural riverine hits hardest
    sheet: {
      forecast: 'the levee will go · WHERE along it is unknown',
      surface: 'binary — the whole valley floor goes at the breach',
      hazard: 'shortest fuse on the tour: 15 effective bind days',
    },
    challenges: ['ninth'],
    tier: 'EXAM',
    whofor: 'the exam — shortest fuse, binary surface, no room to learn mid-run',
    lesson: 'you cannot bind after the storm is named — §61.11(d) is the whole game',
    householdLabel: 'Ninth Street household',
  },
];
