# Contributing scenarios — MoraMora community stages

A scenario is **data, not code**: a pack of three files plus a registry line.
Merged packs appear as `COMMUNITY · by @you` cards on the stage-select screen
and are deep-linkable via `weatheroom.app/?pack=<id>`.

## Pack layout

```
public/packs/community/<id>/
  scene-<id>-v1.json      the stage manifest (below)
  scene-<id>-v1.geojson   parcel features (ZCTA or finer grain)
  scene-<id>-v1.pmtiles   vector tiles for the basemap layer
```

Register it in `public/packs/community.json`:

```json
[{ "id": "<id>", "author": "@yourgh", "teaches": "one-line lesson" }]
```

`teaches` is **required** — every stage must name what it teaches (a statute,
a hydrology fact, an actuarial concept). The library is a curriculum.

## Manifest (scene-<id>-v1.json)

Same shape as `SCENES` in `src/rules.js`:

```json
{
  "id": "cedar-rapids-2008",
  "name": "Cedar Rapids",
  "physics": "levee",                 // pluvial | coastal | levee
  "event": "Cedar River crest, June 2008 (DR-1763)",
  "center": [-91.68, 41.98],
  "zoom": 11.5,
  "days": 45, "pods": 16,
  "moratoriumDay": 28,                // day the binding freeze starts
  "declareDay": 35,                   // day §675.1 shield rises (null = none)
  "floodDay": 45,                     // day the water arrives
  "epicenter": [-91.67, 41.97],       // breach/surge center
  "coneR0": 10, "coneR1": 2,          // cone shrink, km
  "tools": ["scan", "bind", "mitigate", "pickup"],
  "severity": 19044,                  // county median NFIP loss/claim, USD
  "sheet": {
    "forecast": "one line — what is knowable",
    "surface": "one line — how the water moves",
    "hazard": "one line — the rule that bites"
  },
  "challenges": ["cleanbook"],        // from CHALLENGES in rules.js
  "householdLabel": "the named household for the ledger line"
}
```

## Parcel GeoJSON properties

| prop | type | meaning |
|---|---|---|
| `zcta` | string | parcel id (unique) |
| `flood_pct_a` | 0–100 | share of parcel in Zone A/AE (SFHA proxy) |
| `sfha` | bool | derived: any SFHA presence |
| geometry | Polygon | parcel boundary |

`demand` (homes-ish weight) is derived from parcel area × zone class at load.

## Calibrating `severity`

Median NFIP loss-per-claim for the county, from the claims parquet:

```sh
duckdb -c "
SELECT ROUND(MEDIAN(c.nfip_mean_loss_per_claim))
FROM 'nfip_claims_zcta.parquet' c JOIN 'zcta_county_crosswalk.parquet' w USING(zcta_id)
WHERE c.nfip_has_claims AND w.county_fips = '<fips5>';"
```

## Review bar

- Manifest validates against the field list above (unknown physics, missing
  sheet, or a missing `teaches` line = rejected).
- A headless episode must terminate and flood >0 parcels.
- Timeline must leave ≥1 effective bind day (floodDay − 30 ≥ 1).
- Statute constants (BINDING_WAIT_DAYS etc.) are global — scenarios may not
  override them.
