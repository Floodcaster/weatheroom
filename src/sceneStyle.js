// Per-scene MapLibre style over the ZCTA-grain flood pack.
// Layer name in every pack: `zones` (properties: zcta, county,
// flood_pct_a, flood_pct_x500, flood_pct_x, sfha).
// Basemap: CARTO dark raster (OSM data) so SFHA fills read on mobile.

export function sceneStyle(sceneId) {
  return {
    version: 8,
    sources: {
      basemap: {
        type: 'raster',
        tiles: ['https://basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png'],
        tileSize: 256,
        attribution: '© OpenStreetMap contributors © CARTO · Flood data: FEMA/Census TIGER (public domain)',
        maxzoom: 19,
      },
      scene: {
        type: 'vector',
        url: `pmtiles:///packs/scene-${sceneId}-v1.pmtiles`,
      },
    },
    layers: [
      { id: 'basemap', type: 'raster', source: 'basemap', paint: { 'raster-opacity': 0.85 } },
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
              0.25, '#2a5c78',
              0.5, '#3d86a8',
              1, '#4fa3c4',
            ],
          ],
          'fill-opacity': 0.55,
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
