// In-memory PMTiles loader.
// Cloudflare Pages static assets ignore HTTP Range requests, so the
// pmtiles:// URL source cannot byte-read. Packs are small (0.5–1 MB):
// fetch whole, serve getBytes from memory. When packs move to a
// range-capable host (R2, S3+CF), this reverts to plain PMTiles(url).
import { PMTiles, Protocol } from 'pmtiles';
import maplibregl from 'maplibre-gl';

export const protocol = new Protocol();
maplibregl.addProtocol('pmtiles', protocol.tile);

const loaded = new Map();
let communityIds = new Set();

// Community scenarios register in /packs/community.json and ship as
// /packs/community/<id>/scene-<id>-v1.{pmtiles,geojson,json} — the same
// scene-<id>-v1 naming keeps the pmtiles protocol key consistent.
export async function loadRegistry() {
  try {
    const r = await fetch('/packs/community.json');
    if (!r.ok) return [];
    const list = await r.json();
    communityIds = new Set(list.map((e) => e.id));
    return list;
  } catch { return []; }
}

export function packUrl(sceneId, ext) {
  return communityIds.has(sceneId)
    ? `/packs/community/${sceneId}/scene-${sceneId}-v1.${ext}`
    : `/packs/scene-${sceneId}-v1.${ext}`;
}

// Community stage manifest → a SCENES-shaped record.
export async function loadSceneManifest(sceneId) {
  const r = await fetch(packUrl(sceneId, 'json'));
  if (!r.ok) throw new Error(`scene manifest ${r.status}`);
  return r.json();
}

export async function loadPack(sceneId) {
  if (loaded.has(sceneId)) return;
  const res = await fetch(packUrl(sceneId, 'pmtiles'));
  if (!res.ok) throw new Error(`pack fetch ${res.status}`);
  const buf = await res.arrayBuffer();
  const source = {
    getKey: () => `scene-${sceneId}-v1`,
    getBytes: (offset, length) =>
      Promise.resolve({ data: buf.slice(offset, offset + length) }),
  };
  protocol.add(new PMTiles(source));
  loaded.set(sceneId, true);
}
