<script>
  import { onMount } from 'svelte';
  import maplibregl from 'maplibre-gl';
  import 'maplibre-gl/dist/maplibre-gl.css';
  import { MapboxOverlay } from '@deck.gl/mapbox';
  import { SCENES, FLOOD_PHYSICS, BINDING_WAIT_DAYS } from './rules.js';
  import { sceneStyle } from './sceneStyle.js';
  import { loadPack } from './packLoader.js';
  import { sceneDeckLayer } from './deckScene.js';

  let scene = $state(SCENES[0]);
  let pitched = $state(false);
  let mapEl;
  let map;
  let overlay;

  onMount(() => {
    loadPack(scene.id).then(async () => {
      map = new maplibregl.Map({
        container: mapEl,
        style: sceneStyle(scene.id),
        center: scene.center,
        zoom: scene.zoom,
      });
      map.addControl(new maplibregl.NavigationControl());
      overlay = new MapboxOverlay({
        interleaved: true,
        layers: [await sceneDeckLayer(scene.id)],
      });
      map.addControl(overlay);
    });
    return () => map?.remove();
  });

  async function pick(s) {
    scene = s;
    await loadPack(s.id);
    map?.setStyle(sceneStyle(s.id));
    map?.flyTo({ center: s.center, zoom: s.zoom, pitch: pitched ? 55 : 0 });
    overlay?.setProps({ layers: [await sceneDeckLayer(s.id)] });
  }

  function toggle3d() {
    pitched = !pitched;
    map?.easeTo({ pitch: pitched ? 55 : 0 });
  }
</script>

<div class="shell">
  <header>
    <img class="mark" src="/brand/Favicon.svg" alt="" width="20" height="20" />
    <h1>MORATORIUM</h1>
    <nav>
      {#each SCENES as s}
        <button class:active={scene.id === s.id} onclick={() => pick(s)}>{s.name}</button>
      {/each}
      <button class:active={pitched} onclick={toggle3d}>3D</button>
    </nav>
  </header>

  <div class="map" bind:this={mapEl}></div>

  <footer>
    <span>{scene.name} · {FLOOD_PHYSICS[scene.physics].label}</span>
    <span class="dim">{scene.event} · coverage binds in {BINDING_WAIT_DAYS}d</span>
  </footer>
</div>

<style>
  :global(body) { margin: 0; background: #0b1d2a; color: #e8f0f2; font-family: system-ui; }
  .shell { display: grid; grid-template-rows: auto 1fr auto; height: 100dvh; }
  header { padding: .6rem .8rem; display: flex; gap: .6rem; align-items: center; flex-wrap: wrap; }
  .mark { display: block; }
  h1 { font-size: 1rem; letter-spacing: .18em; margin: 0; }
  nav { display: flex; gap: .4rem; }
  button { background: #16303f; color: #e8f0f2; border: 1px solid #2a4a5c; border-radius: .4rem; padding: .35rem .7rem; font-size: .85rem; }
  button.active { background: #2a6f8e; border-color: #4fa3c4; }
  .map { min-height: 0; }
  footer { padding: .5rem .8rem; display: flex; justify-content: space-between; gap: 1rem; font-size: .78rem; flex-wrap: wrap; }
  .dim { color: #8fb3c0; }
</style>
