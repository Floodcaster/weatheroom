// Per-scene MapLibre style over the ZCTA-grain flood pack.
// Layer name in every pack: `zones` (properties: zcta, county,
// flood_pct_a, flood_pct_x500, flood_pct_x, sfha).
// Basemap: Esri World Dark Gray (public, no key) so SFHA fills read on mobile.
// The `scene` source key `scene-<id>-v1` is registered at runtime by
// loadPack() in packLoader.js (in-memory PMTiles source — hosts without
// HTTP byte-serving, e.g. Pages static assets, can't range-read).

import { SAT_TILES, ROAD_TILES, NFHL_TILES } from './warroom.js';

export function sceneStyle(sceneId, warroom = false) {
  const warSources = warroom
    ? {
        satellite: { type: 'raster', tiles: [SAT_TILES], tileSize: 256, maxzoom: 18 },
        nfhl: { type: 'raster', tiles: [NFHL_TILES], tileSize: 256, maxzoom: 15 },
        roads: { type: 'raster', tiles: [ROAD_TILES], tileSize: 256, maxzoom: 16 },
      }
    : {};
  const warLayers = warroom
    ? [
        { id: 'satellite', type: 'raster', source: 'satellite', paint: { 'raster-opacity': 1 } },
        { id: 'nfhl', type: 'raster', source: 'nfhl', paint: { 'raster-opacity': 0.32 } },
        { id: 'roads', type: 'raster', source: 'roads', paint: { 'raster-opacity': 0.75 } },
      ]
    : [];
  return {
    version: 8,
    sources: {
      basemap: {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        attribution:
          'Basemap: Esri, USGS, NOAA · Flood data: FEMA/Census TIGER (public domain)' +
          (warroom ? ' · NFHL: FEMA · Levees: USACE NLD' : ''),
        maxzoom: 16,
      },
      scene: {
        type: 'vector',
        url: `pmtiles://scene-${sceneId}-v1`,
      },
      ...warSources,
    },
    layers: [
      {
        id: 'basemap',
        type: 'raster',
        source: 'basemap',
        paint: { 'raster-opacity': warroom ? 0 : 0.85 },
      },
      ...warLayers,
      {
        id: 'zones-fill',
        type: 'fill',
        source: 'scene',
        'source-layer': 'zones',
        paint: {
          'fill-color': [
            'case',
            ['==', ['get', 'sfha'], true], '#3d9bd1',
            [
              'interpolate', ['linear'],
              ['coalesce', ['get', 'flood_pct_a'], 0],
              0, '#16303f',
              25, '#2a5c78',
              50, '#3d86a8',
              100, '#4fa3c4',
            ],
          ],
          'fill-opacity': warroom ? 0.3 : 0.55,
        },
      },
      {
        id: 'zones-outline',
        type: 'line',
        source: 'scene',
        'source-layer': 'zones',
        paint: {
          'line-color': ['case', ['==', ['get', 'sfha'], true], '#7fc4e8', '#4a6b8a'],
          'line-width': 1,
        },
      },
    ],
  };
}
