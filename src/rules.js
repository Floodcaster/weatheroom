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
    householdLabel: 'Ninth Street household',
  },
];
