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
// Common, bounded real-time planning grace before the storm clock begins.
export const FIRST_DECISION_MS = 45000;
// Daily action pool — spend-or-lose (critic fix F3: forces a decision cadence).
export const BATTERY_PER_DAY = 4;

// Desk economics — calibrated from geocertdb2026 NFIP claims
// (s3://swarm-floodrsct-data/raw/geocertdb2026/nfip_claims_zcta.parquet,
// median mean-loss-per-claim joined to county FIPS):
//   LA County  $7,049 · SF County $11,528 · Monterey (Pajaro) $16,552
// Illustrative annual policy-book economics, NOT a fitted insurance tariff.
// Annual written premium is compared with modeled event losses, not a few
// days of earned premium. Only a fraction of homes in a flooded ZCTA claim.
// The incident fraction is a provisional game-balance assumption, not data.
export const ANNUAL_PREMIUM_PER_HOME = 800;
export const FLOODED_HOME_CLAIM_FRACTION = 0.05;
// Fine: illustrative administrative penalty per strike — $5,000.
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
      hazard: 'no shield this stage · moratorium day 16 · after the useful bind window (day 10)',
    },
    challenges: ['contrarian'],
    tier: 'NOVICE',
    whofor: 'first storm — simpler tools, last useful bind day 10',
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
      hazard: 'moratorium day 44 · last useful bind day 30; shield day 52 (context only)',
    },
    challenges: ['cleanbook'],
    tier: 'INTERMEDIATE',
    whofor: 'correlated coastal risk · longer bind window',
    lesson: 'a long warning window does not eliminate concentrated coastal losses',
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
      hazard: 'last useful bind day 15 · moratorium day 30',
    },
    challenges: ['ninth'],
    tier: 'EXAM',
    whofor: 'the exam — binary flood outcome, last useful bind day 15',
    lesson: 'coverage must mature before the water arrives — the 30-day wait is the game',
    householdLabel: 'Ninth Street household',
  },
];
