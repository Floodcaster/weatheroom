<script>
  import { onMount } from 'svelte';
  import maplibregl from 'maplibre-gl';
  import 'maplibre-gl/dist/maplibre-gl.css';
  import { SCENES, FLOOD_PHYSICS, BINDING_WAIT_DAYS } from './rules.js';
  import { sceneStyle } from './sceneStyle.js';
  import { loadPack } from './packLoader.js';

  let scene = $state(SCENES[0]);
  let mapEl;
  let map;

  onMount(() => {
    loadPack(scene.id).then(() => {
      map = new maplibregl.Map({
        container: mapEl,
        style: sceneStyle(scene.id),
        center: scene.center,
        zoom: scene.zoom,
      });
      map.addControl(new maplibregl.NavigationControl());
    });
    return () => map?.remove();
  });

  function pick(s) {
    scene = s;
    loadPack(s.id).then(() => {
      map?.setStyle(sceneStyle(s.id));
      map?.flyTo({ center: s.center, zoom: s.zoom });
    });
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
