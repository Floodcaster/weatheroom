// deck.gl scene layer — GeoJsonLayer extruded by flood_pct_a.
// Same source data as the flat vector layer; PMTiles stays the packed
// artifact, GeoJSON is the render-time feature source deck.gl needs.
import { GeoJsonLayer } from '@deck.gl/layers';

const cache = new Map();

function getGeojson(sceneId) {
  if (!cache.has(sceneId)) {
    cache.set(
      sceneId,
      fetch(`/packs/scene-${sceneId}-v1.geojson`).then((r) => {
        if (!r.ok) throw new Error(`geojson ${r.status}`);
        return r.json();
      })
    );
  }
  return cache.get(sceneId);
}

const MAX_ELEVATION_M = 900;

export async function sceneDeckLayer(sceneId) {
  const data = await getGeojson(sceneId);
  return new GeoJsonLayer({
    id: `zones-3d-${sceneId}`,
    data,
    extruded: true,
    filled: true,
    stroked: true,
    wireframe: false,
    getElevation: (f) => ((f.properties.flood_pct_a ?? 0) / 100) * MAX_ELEVATION_M,
    getFillColor: (f) => {
      if (f.properties.sfha) return [61, 155, 209, 190];
      const p = (f.properties.flood_pct_a ?? 0) / 100;
      return [22 + p * 60, 48 + p * 110, 63 + p * 130, 170];
    },
    getLineColor: [127, 196, 232, 120],
    getLineWidth: 1,
    lineWidthUnits: 'pixels',
    pickable: true,
  });
}
