// deck.gl layers driven by game state — zones recolor by status, the cone
// is a shrinking scatter disc, bound parcels carry countdown labels, and
// the water layer ramps in at flood. Called on every state change.
import { GeoJsonLayer, ScatterplotLayer, TextLayer } from '@deck.gl/layers';
import { TripsLayer } from '@deck.gl/geo-layers';
import { BINDING_WAIT_DAYS } from './rules.js';
import { inForce } from './game.js';
import { packUrl } from './packLoader.js';

const cache = new Map();

export function getGeojson(sceneId) {
  if (!cache.has(sceneId)) {
    cache.set(
      sceneId,
      fetch(packUrl(sceneId, 'geojson')).then((r) => {
        if (!r.ok) throw new Error(`geojson ${r.status}`);
        return r.json();
      })
    );
  }
  return cache.get(sceneId);
}

const MAX_ELEVATION_M = 900;
const KM = 1000;

function fillColor(g) {
  return (f) => {
    const p = g.parcels[f.properties.zcta];
    if (!p) return [30, 50, 64, 150];
    if (g.phase === 'flood' || g.phase === 'done') {
      if (p.flooded) return [30, 90, 160, 210];           // water
      if (inForce(p, g.scene.floodDay)) return [46, 130, 90, 190];
      return [22, 40, 52, 140];
    }
    if (g.book && !g.book.has(f.properties.zcta)) return [18, 30, 40, 95]; // outside your book
    if (p.voided) return [160, 50, 50, 170];
    if (inForce(p, g.day)) return [46, 130, 90, 200]; // existing coverage survives freeze
    if (p.boundDay != null && p.nonrenewalDay != null && p.nonrenewalDay <= g.day) return [100, 100, 110, 160];
    if (p.boundDay != null) return p.boundDay + BINDING_WAIT_DAYS <= g.scene.floodDay ? [200, 150, 60, 200] : [160, 90, 65, 185];
    if (p.frozen) return [24, 32, 40, 200]; // freeze of new binds only
    if (p.mitigated) return [60, 160, 150, 190];
    const q = (p.floodPct ?? 0) / 100;
    return p.sfha ? [61, 155, 209, 185] : [22 + q * 60, 48 + q * 110, 63 + q * 130, 165];
  };
}

export function buildLayers(features, g, { pitched = false, waterT = 0, leveeTrips = null, warT = 0, mark = null } = {}) {
  const TONE = { risk: [255, 90, 70], steal: [255, 217, 122], wound: [255, 60, 60], map: [127, 196, 232] };
  const layers = [
    // TACMAP: levee defense lines — a pulse travels each segment; cyan while
    // it holds, red once the water is through. TripsLayer owns the motion.
    ...(leveeTrips?.length
      ? [
          new TripsLayer({
            id: 'levees',
            data: leveeTrips,
            getPath: (d) => d.path,
            getTimestamps: (d) => d.timestamps,
            getColor:
              g.phase === 'flood' || g.phase === 'done' ? [255, 70, 70] : [140, 240, 255],
            currentTime: warT,
            trailLength: 30,
            widthMinPixels: 4.5,
            capRounded: true,
            jointRounded: true,
            fadeTrail: true,
            updateTriggers: { getColor: [g.phase] },
          }),
        ]
      : []),
    // Market-brief callout — tone-colored pulse ring on the current stop
    ...(mark
      ? [
          new ScatterplotLayer({
            id: 'briefmark',
            data: [{ position: mark.center }],
            getPosition: (d) => d.position,
            getRadius: mark.radius ?? 700,
            filled: false,
            stroked: true,
            getLineColor: [...(TONE[mark.tone] ?? TONE.map), 240],
            getLineWidth: 4,
            lineWidthUnits: 'pixels',
            updateTriggers: { getLineColor: [mark.tone] },
          }),
        ]
      : []),
    new GeoJsonLayer({
      id: `zones-${g.scene.id}`,
      data: features,
      extruded: pitched,
      filled: true,
      stroked: true,
      getElevation: (f) => {
        const p = g.parcels[f.properties.zcta];
        return ((p?.floodPct ?? 0) / 100) * MAX_ELEVATION_M;
      },
      getFillColor: fillColor(g),
      getLineColor: (f) => {
        const p = g.parcels[f.properties.zcta];
        if (inForce(p, g.day)) return [126, 201, 126, 220];
        if (p?.boundDay != null && !p.voided) return [255, 200, 90, 220];
        if (p?.frozen) return [90, 90, 110, 160];
        return p?.sfha ? [127, 196, 232, 140] : [90, 120, 150, 110];
      },
      getLineWidth: 1.4,
      lineWidthUnits: 'pixels',
      pickable: true,
      updateTriggers: { getFillColor: [g], getLineColor: [g] },
      transitions: { getFillColor: 700, getLineColor: 700 }, // moratorium/binds sweep in
    }),
  ];

  if (g.phase === 'play') {
    layers.push(
      new ScatterplotLayer({
        id: 'cone',
        data: [{ position: g.cone.center, radius: g.cone.radius }],
        getPosition: (d) => d.position,
        getRadius: (d) => d.radius * KM,
        filled: false,
        getLineColor: [255, 190, 60, 200],
        stroked: true,
        getLineWidth: 2,
        lineWidthUnits: 'pixels',
        updateTriggers: { getPosition: [g.cone], getRadius: [g.cone] },
      })
    );

    const bound = Object.values(g.parcels).filter((p) => p.boundDay != null && !p.voided);
    if (bound.length) {
      layers.push(
        new TextLayer({
          id: 'rings',
          data: bound,
          getPosition: (p) => p.center,
          getText: (p) => {
            const left = Math.max(0, p.boundDay + BINDING_WAIT_DAYS - g.day);
            if (p.nonrenewalDay != null && p.nonrenewalDay <= g.day) return 'expired';
            if (p.boundDay + BINDING_WAIT_DAYS > g.scene.floodDay) return 'late';
            return left === 0 ? '✓' : `${left}d`;
          },
          getSize: 13,
          getColor: [255, 220, 130, 235],
          getPixelOffset: [0, -8],
          fontFamily: 'system-ui',
          fontWeight: 700,
          outlineWidth: 3,
          outlineColor: [10, 20, 30, 220],
          updateTriggers: { getText: [g.day], getPosition: [g] },
        })
      );
    }
  }

  if (g.phase === 'flood' || g.phase === 'done') {
    const flooded = features.filter((f) => g.parcels[f.properties.zcta]?.flooded);
    const [ex, ey] = g.scene.epicenter ?? g.cone.center;
    // Wave front: each parcel's water lags by distance from the breach point —
    // the flood visibly travels outward instead of all parcels popping at once.
    let maxD = 1;
    for (const f of flooded) {
      const c = g.parcels[f.properties.zcta]?.center;
      if (c) maxD = Math.max(maxD, Math.hypot(c[0] - ex, c[1] - ey));
    }
    const wave = (f) => {
      const c = g.parcels[f.properties.zcta]?.center;
      if (!c) return waterT;
      const d = Math.hypot(c[0] - ex, c[1] - ey) / maxD;
      return Math.max(0, Math.min(1, (waterT * 1.7 - d) / 0.7));
    };
    layers.push(
      new ScatterplotLayer({ // breach point — the wound in the defense line
        id: 'breachpt',
        data: [{ position: [ex, ey] }],
        getPosition: (d) => d.position,
        getRadius: 420,
        filled: true,
        getFillColor: [255, 60, 60, 230],
        stroked: true,
        getLineColor: [255, 180, 120, 220],
        getLineWidth: 2,
        lineWidthUnits: 'pixels',
      }),
      new ScatterplotLayer({ // expanding shockwave — rides waterT once
        id: 'shock',
        data: [{ position: [ex, ey] }],
        getPosition: (d) => d.position,
        getRadius: () => 500 + waterT * 14000,
        filled: false,
        stroked: true,
        getLineColor: [255, 90, 90, Math.round(200 * (1 - waterT))],
        getLineWidth: 3,
        lineWidthUnits: 'pixels',
        updateTriggers: { getRadius: [waterT], getLineColor: [waterT] },
      }),
      new GeoJsonLayer({
        id: 'water',
        data: flooded,
        filled: true,
        stroked: false,
        extruded: pitched,
        // Per-parcel water depth ∝ flood exposure — the surge isn't flat.
        getElevation: (f) =>
          (0.25 + 0.75 * ((g.parcels[f.properties.zcta]?.floodPct ?? 0) / 100)) * MAX_ELEVATION_M * 1.15 * wave(f),
        getFillColor: (f) => {
          const d = (g.parcels[f.properties.zcta]?.floodPct ?? 0) / 100;
          return [40, 120 + Math.round(60 * (1 - d)), 220, Math.round(40 + 160 * wave(f))];
        },
        updateTriggers: { getFillColor: [waterT], getElevation: [waterT] },
        transitions: { getElevation: 900, getFillColor: 900 }, // water rises, not pops
      })
    );
  }

  return layers;
}
