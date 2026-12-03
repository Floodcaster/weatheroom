// Real flood-insurance rules, as game constants. Every value here traces to a
// real statute/regulation — see docs/DESIGN.md §4 for citations.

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

export const SCENES = [
  {
    id: 'sf',
    name: 'San Francisco',
    physics: 'coastal',
    event: 'King tide + surge + AR (Dec 2022–Jan 2023)',
    center: [-122.39, 37.79],
    zoom: 11.5,
  },
  {
    id: 'pajaro',
    name: 'Pajaro',
    physics: 'levee',
    event: 'Pajaro River levee breach (2023-03-11, DR-4699)',
    center: [-121.75, 36.90],
    zoom: 12.5,
  },
  {
    id: 'la',
    name: 'Los Angeles',
    physics: 'pluvial',
    event: 'AR pluvial flooding (Jan–Feb 2023)',
    center: [-118.24, 34.05],
    zoom: 11,
  },
];
