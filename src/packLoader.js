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

export async function loadPack(sceneId) {
  if (loaded.has(sceneId)) return;
  const res = await fetch(`/packs/scene-${sceneId}-v1.pmtiles`);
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
