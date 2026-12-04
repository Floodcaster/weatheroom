// TACMAP — the war-room overlay: real satellite imagery + the federal flood
// grid (FEMA NFHL) draped underneath, USACE National Levee Database segments
// as animated deck.gl pulse trails. All sources are public, keyless.

export const SAT_TILES =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
export const ROAD_TILES =
  'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}';
// NFHL flood-hazard-zone raster via the ArcGIS export endpoint — MapLibre
// fills {bbox-epsg-3857} per tile. Layer 28 = Flood Hazard Zones.
export const NFHL_TILES =
  'https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/export?bbox={bbox-epsg-3857}&bboxSR=3857&imageSR=3857&size=256,256&format=png32&transparent=true&layers=show:28&f=image';

const NLD_LINES =
  'https://services2.arcgis.com/FiaPA4ga0iQKduv3/arcgis/rest/services/NLD2_PUBLIC_v1/FeatureServer/7/query';

const leveeCache = new Map();

// Fetch NLD levee alignment lines intersecting the feature bbox.
// Returns [{path: [[lon,lat],...], name}] — empty array if none/offline.
export async function leveesFor(features) {
  let w = 180, s = 90, e = -180, n = -90;
  for (const f of features) {
    for (const ring of f.geometry.coordinates.flat(f.geometry.type === 'MultiPolygon' ? 1 : 0)) {
      for (const [x, y] of ring) {
        if (x < w) w = x; if (x > e) e = x;
        if (y < s) s = y; if (y > n) n = y;
      }
    }
  }
  const key = `${w.toFixed(2)},${s.toFixed(2)}`;
  if (leveeCache.has(key)) return leveeCache.get(key);
  const pad = 0.08;
  const q =
    `${NLD_LINES}?where=1%3D1` +
    `&geometry=${w - pad},${s - pad},${e + pad},${n + pad}` +
    '&geometryType=esriGeometryEnvelope&inSR=4326&spatialRel=esriSpatialRelIntersects' +
    '&outFields=SYSTEM_NAME&returnGeometry=true&outSR=4326&resultRecordCount=200&f=geojson';
  const out = fetch(q)
    .then((r) => (r.ok ? r.json() : { features: [] }))
    .then((d) =>
      (d.features || [])
        .flatMap((f) =>
          (f.geometry.type === 'MultiLineString' ? f.geometry.coordinates : [f.geometry.coordinates])
            .map((path) => ({ path, name: f.properties?.SYSTEM_NAME || 'levee' }))
        )
        .filter((l) => l.path.length >= 2)
    )
    .catch(() => []);
  leveeCache.set(key, out);
  return out;
}

// Synthesize TripsLayer trips: each levee path gets timestamps 0..1 so a
// pulse travels the whole line once per `period` seconds of currentTime.
export function leveeTrips(levees, period = 100) {
  return levees.map((l) => {
    const segs = l.path.length - 1;
    return { path: l.path, timestamps: l.path.map((_, i) => (i / segs) * period), name: l.name };
  });
}
