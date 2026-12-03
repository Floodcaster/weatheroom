# Scene Packs

Moratorium ships one offline-capable PMTiles pack per scene (LA, SF, Pajaro).
The pack convention is lifted verbatim from `fc-mobile-poc-seat-*/map-pack/`:

- `manifest.json` pins the pack's **raw-byte sha256**, size, AOI, license, and
  download URI. The client verifies the digest **before** presenting a pack as
  available.
- Every pack is `authoritative: false`, `purpose: PRESENTATION`. Pack
  membership or rendering is never authorization or an authoritative
  area-of-interest boundary — the game's legal zones come from `rules.js`
  + scene state, not from tile geometry.
- Versioned filenames are **immutable**: a new pack is a new file and a new
  manifest, never an overwrite. `scene-la-v1.pmtiles` → `scene-la-v2.pmtiles`.
- `manifest.example.json` is the format reference; `style.json` is the
  minimal MapLibre style the first real pack should extend.

## Per-scene fields (extends the example manifest)

- `scene_id`: `la` | `sf` | `pajaro` — binds the pack to `SCENES` in `src/rules.js`.
- `event`: the real declaration it replays (e.g. `DR-4699` for Pajaro).

## Status

`scene-{sf,la,pajaro}-v1.pmtiles` are live — ZCTA-grain FEMA flood
percentages + TIGER boundaries, joined at build time from
`s3://swarm-floodrsct-data/raw/geocertdb2026/` (450 ZCTAs across
06075/06081/06001, 06037, 06053/06087). Each pack has a sibling
`scene-<id>-v1.manifest.json` with its sha256 pin. Lineage copies +
source GeoJSON are archived at
`s3://swarm-floodrsct-data/processed/weatheroom-packs/v1/`
(presentation derivative, not a governed bronze write).

Honest limit: ZCTA grain — a ZCTA marked `sfha` means "contains SFHA
area," not "every parcel inside is flood zone." Per-polygon SFHA waits
on the filed NFHL request (NEX-174).
