# Scene proofs

Playwright (Chromium 131, 390×844 mobile viewport) against
<https://weatheroom.app>, Pages deployment `e1b0f6c0`, 2026-12-03 ~21:10Z.

| Shot | Scene | Pack | What it shows |
|---|---|---|---|
| `scene-sf-v1.png` | San Francisco | `scene-sf-v1.pmtiles` (107 ZCTAs) | ZCTA outlines + low `flood_pct_a` fills over the Esri dark basemap; Treasure Island clearly bounded |
| `scene-pajaro-v1.png` | Pajaro / Watsonville | `scene-pajaro-v1.pmtiles` (48 ZCTAs) | Uniform high-A-zone fill — Pajaro Valley is a floodplain; the fill IS the March 2023 story |
| `scene-la-v1.png` | Los Angeles | `scene-la-v1.pmtiles` (295 ZCTAs) | Flood-percentage gradient across the basin; lighter patches = hills |
| `scene-la-3d-v1.png` | Los Angeles 3D | `scene-la-v1.geojson` via deck.gl | deck.gl `GeoJsonLayer` over MapLibre with `flood_pct_a` elevation (0–100 → 0–900 m) |
| `scene-pajaro-3d-v1.png` | Pajaro 3D | `scene-pajaro-v1.geojson` via deck.gl | Same extrusion layer over the floodplain scene |
| `game-title.png` | MoraMora title | — | START SHIFT card over the Pajaro stage |
| `game-binds.png` | Mid-run, day ~22 | — | Bound parcel amber with countdown label, cone ring tightening, ticker warning "in force day 47 · AFTER the water" |
| `game-report.png` | Report card | — | Coverage %, FAIR Plan count, Ninth Street ledger line, strike list |

Test note: the only console noise was raster-tile `ERR_ABORTED`s
during `flyTo` scene swaps (in-flight fetches cancelled by `setStyle`),
which is expected. No pack errors after the two fixes in `73a065e`+:

1. CARTO `dark_all` tiles now watermark "API KEY REQUIRED" — swapped to
   Esri `World_Dark_Gray_Base` (public).
2. Cloudflare Pages static assets ignore HTTP `Range` — `src/packLoader.js`
   loads packs fully into memory and registers an in-memory pmtiles source
   (`getBytes` returns `ArrayBuffer` slices). Revert to `new PMTiles(url)`
   when packs move to a range-capable host (R2/S3).
