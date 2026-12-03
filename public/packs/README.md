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

No real packs yet — the app currently falls back to the MapLibre demo style.
First packs get cut from `s3://swarm-floodrsct-data/raw/` CA-AOI extracts
(FIRM zones, USACE levees, NSI structures) per the gap list in
`docs/DESIGN.md`.
