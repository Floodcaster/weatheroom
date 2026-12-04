<script>
  import { onMount } from 'svelte';
  import maplibregl from 'maplibre-gl';
  import 'maplibre-gl/dist/maplibre-gl.css';
  import { MapboxOverlay } from '@deck.gl/mapbox';
  import { SCENES, FLOOD_PHYSICS, BINDING_WAIT_DAYS, DAY_MS } from './rules.js';
  import { sceneStyle } from './sceneStyle.js';
  import { loadPack } from './packLoader.js';
  import { getGeojson, buildLayers } from './deckScene.js';
  import { createGame, tick, act } from './game.js';
  import { startAudio, setRain, tickSound, deadSound, breach } from './audio.js';

  let mapEl, map, overlay;
  let features = $state(null);
  let scene = $state(SCENES[2]);          // Pajaro — the emotional core opens
  let g = $state(null);
  let tool = $state('bind');
  let pitched = $state(false);
  let waterT = $state(0);
  let scanned = $state(null);
  let timer = null;

  const deadlineDay = $derived(scene.floodDay - BINDING_WAIT_DAYS);

  onMount(() => {
    loadPack(scene.id).then(async () => {
      map = new maplibregl.Map({
        container: mapEl,
        style: sceneStyle(scene.id),
        center: scene.center,
        zoom: scene.zoom,
        attributionControl: { compact: true },
      });
      map.addControl(new maplibregl.NavigationControl());
      overlay = new MapboxOverlay({ interleaved: true, layers: [] });
      map.addControl(overlay);
      map.on('click', onMapClick);
      features = (await getGeojson(scene.id)).features;
      g = createGame(scene, { features });
      refresh();
    });
    return () => { clearInterval(timer); map?.remove(); };
  });

  function refresh() {
    if (!g) return;
    g = { ...g }; // new ref → deck updateTriggers + svelte reactivity
    if (overlay && features) overlay.setProps({ layers: buildLayers(features, g, { pitched, waterT }) });
  }

  function startShift() {
    startAudio();
    g.phase = 'play';
    refresh();
    clearInterval(timer);
    timer = setInterval(() => {
      if (g.phase !== 'play') return;
      tick(g);
      setRain(g.day / g.scene.floodDay);
      if (g.phase === 'flood') runFlood();
      refresh();
    }, DAY_MS);
  }

  function runFlood() {
    clearInterval(timer);
    breach();
    setRain(0);
    const t0 = performance.now();
    const b0 = map.getBearing();
    const anim = setInterval(() => {
      waterT = Math.min(1, (performance.now() - t0) / 4500);
      map.easeTo({ bearing: b0 + waterT * 40, duration: 120 }); // news-chopper orbit
      refresh();
      if (waterT >= 1) { clearInterval(anim); g.phase = 'done'; refresh(); }
    }, 50);
  }

  function onMapClick(e) {
    if (!g || g.phase !== 'play' || !features) return;
    const info = overlay?.pickObject?.({ x: e.point.x, y: e.point.y, radius: 4, layerIds: [`zones-${scene.id}`] });
    const zcta = info?.object?.properties?.zcta;
    if (!zcta) return;
    const r = act(g, tool, zcta);
    if (!r.ok) return;
    if (tool === 'scan') { scanned = g.parcels[zcta]; tickSound(); }
    else if (r.voided || r.fined) deadSound();
    else tickSound();
    refresh();
  }

  async function pickStage(s) {
    scene = s;
    clearInterval(timer);
    scanned = null; waterT = 0;
    await loadPack(s.id);
    features = (await getGeojson(s.id)).features;
    g = createGame(s, { features });
    map?.setStyle(sceneStyle(s.id));
    map?.flyTo({ center: s.center, zoom: s.zoom, pitch: pitched ? 55 : 0 });
    refresh();
  }

  function newGame() {
    g = createGame(scene, { features });
    tool = 'bind'; scanned = null; waterT = 0;
    refresh();
  }

  function toggle3d() {
    pitched = !pitched;
    map?.easeTo({ pitch: pitched ? 55 : 0 });
    refresh();
  }

  const TOOL_LABEL = { scan: 'SCAN', bind: 'BIND', mitigate: 'MITIGATE', pickup: 'PICKUP' };
  const TOOL_HINT = {
    scan: 'reveal zone · risk · fuse',
    bind: `30d to in-force (§61.11d)`,
    mitigate: 'cut the loss, CRS credit',
    pickup: '75d fuse · dead in shield',
  };

  const coveredPct = $derived(g && g.totalDemand ? Math.round((g.coveredWeight / g.totalDemand) * 100) : 0);
  const household = $derived(g?.parcels?.[g.householdZcta]);
</script>

<div class="shell">
  <header>
    <img class="mark" src="/brand/Favicon.svg" alt="" width="20" height="20" />
    <h1>MORAMORA</h1>
    <nav>
      {#each SCENES as s}
        <button class:active={scene.id === s.id} onclick={() => pickStage(s)}>{s.name}</button>
      {/each}
      <button class:active={pitched} onclick={toggle3d}>3D</button>
    </nav>
  </header>

  {#if g && g.phase !== 'title'}
    <div class="hud">
      <div class="hud-row">
        <span class="stage">STAGE {scene.stageNo} · {scene.name.toUpperCase()}</span>
        <span class="day">DAY {g.day}/{scene.days}</span>
        <span class="res">PODS {g.pods} · ⚡{g.battery}</span>
      </div>
      <div class="ribbon">
        <div class="fill" style="width:{(g.day / scene.days) * 100}%"></div>
        <div class="flag" style="left:{(deadlineDay / scene.days) * 100}%" title="last useful bind">⛳</div>
        <div class="flag red" style="left:{(scene.moratoriumDay / scene.days) * 100}%" title="moratorium">⛔</div>
        {#if scene.declareDay}
          <div class="flag" style="left:{(scene.declareDay / scene.days) * 100}%" title="§675.1 shield">🛡</div>
        {/if}
        <div class="flag" style="left:98%" title="the water">🌊</div>
      </div>
      {#if g.log.length}
        <div class="ticker">{g.log[g.log.length - 1].msg}</div>
      {/if}
    </div>
  {/if}

  <div class="map" bind:this={mapEl}></div>

  {#if g && g.phase === 'play'}
    <div class="belt">
      {#each scene.tools as t}
        <button class:active={tool === t} onclick={() => (tool = t)} title={TOOL_HINT[t]}>{TOOL_LABEL[t]}</button>
      {/each}
      <span class="hint">{TOOL_HINT[tool]}</span>
    </div>
  {/if}

  {#if scanned && g?.phase === 'play'}
    <div class="scan" onclick={() => (scanned = null)}>
      <b>{scanned.zcta}</b> · {scanned.county}<br />
      zone {scanned.sfha ? 'SFHA' : 'X'} · risk {Math.round(scanned.floodPct)}% · ~{scanned.demand} homes<br />
      bind today → in force day {g.day + BINDING_WAIT_DAYS}
      {g.day + BINDING_WAIT_DAYS > scene.floodDay ? ' — AFTER THE WATER' : ''}
    </div>
  {/if}

  {#if g?.phase === 'title'}
    <div class="overlay">
      <div class="card">
        <h2>MORAMORA</h2>
        <p class="tag">Coverage binds in 30 days.<br />The river doesn't.</p>
        <p class="brief">
          STAGE {scene.stageNo} · {scene.name} · {FLOOD_PHYSICS[scene.physics].label}<br />
          {scene.days} days of water coming. {scene.pods} pods.
          {scene.event}
        </p>
        <button class="go" onclick={startShift}>START SHIFT</button>
      </div>
    </div>
  {/if}

  {#if g?.phase === 'done'}
    <div class="overlay">
      <div class="card report">
        <h2>MORAMORA — {scene.name}</h2>
        <p class="verdict">{scene.pods} pods. {Object.keys(g.parcels).length} parcels. You chose.</p>
        <p>
          <b>{coveredPct}%</b> of demand covered ·
          <b>{g.fairPlan}</b> parcels to the FAIR Plan ·
          {g.boundCount} bound · {g.penalties.length} strikes
        </p>
        {#if household}
          <p class="ledger">
            {scene.householdLabel}:
            {#if household.boundDay != null}
              bound day {household.boundDay} · in force day {household.boundDay + BINDING_WAIT_DAYS} ·
              water day {scene.floodDay}
              {household.boundDay + BINDING_WAIT_DAYS <= scene.floodDay ? ' — covered' : ' — too late'}
            {:else if household.flooded}
              never bound · water day {scene.floodDay} — FAIR Plan
            {:else}
              never bound · stayed dry
            {/if}
          </p>
        {/if}
        {#each g.penalties as pen}<p class="pen">⚠ {pen}</p>{/each}
        <p class="tag">Coverage binds in 30 days. The river doesn't.</p>
        <button class="go" onclick={newGame}>PLAY AGAIN</button>
      </div>
    </div>
  {/if}

  <footer>
    <span>{scene.name} · {FLOOD_PHYSICS[scene.physics].label}</span>
    <span class="dim">44 CFR §61.11 · CA §675.1 · real FEMA/TIGER data · {g?.phase ?? ''}</span>
  </footer>
</div>

<style>
  :global(body) { margin: 0; background: #0b1d2a; color: #e8f0f2; font-family: system-ui; }
  .shell { position: relative; display: grid; grid-template-rows: auto auto 1fr auto auto; height: 100dvh; }
  header { padding: .55rem .8rem; display: flex; gap: .6rem; align-items: center; flex-wrap: wrap; }
  h1 { font-size: 1rem; letter-spacing: .18em; margin: 0; }
  nav { display: flex; gap: .4rem; }
  button { background: #16303f; color: #e8f0f2; border: 1px solid #2a4a5c; border-radius: .4rem; padding: .35rem .7rem; font-size: .85rem; }
  button.active { background: #2a6f8e; border-color: #4fa3c4; }
  .map { min-height: 0; }

  .hud { padding: .2rem .8rem .4rem; font-size: .78rem; }
  .hud-row { display: flex; justify-content: space-between; font-variant-numeric: tabular-nums; }
  .day { color: #ffd97a; font-weight: 700; }
  .res { color: #9fd3e8; }
  .ribbon { position: relative; height: 12px; background: #12293a; border-radius: 6px; margin-top: .3rem; }
  .ribbon .fill { height: 100%; background: linear-gradient(90deg, #2a6f8e, #4fa3c4); border-radius: 6px; }
  .flag { position: absolute; top: -8px; transform: translateX(-50%); font-size: .72rem; }
  .flag.red { filter: saturate(1.4); }
  .ticker { margin-top: .35rem; color: #ffd97a; font-size: .78rem; min-height: 1em; }

  .belt { display: flex; gap: .4rem; padding: .4rem .8rem; align-items: center; flex-wrap: wrap; }
  .belt button { font-weight: 700; letter-spacing: .06em; }
  .hint { font-size: .72rem; color: #8fb3c0; margin-left: auto; }

  .scan { position: absolute; left: .8rem; bottom: 5.2rem; background: rgba(11,29,42,.92); border: 1px solid #2a4a5c; border-radius: .5rem; padding: .5rem .7rem; font-size: .78rem; z-index: 5; }

  .overlay { position: absolute; inset: 0; display: grid; place-items: center; background: rgba(6,15,22,.78); z-index: 10; }
  .card { background: #0d2231; border: 1px solid #2a4a5c; border-radius: .8rem; padding: 1.4rem 1.6rem; max-width: 320px; text-align: center; }
  .card h2 { letter-spacing: .2em; margin: 0 0 .6rem; font-size: 1.15rem; }
  .tag { color: #4fa3c4; font-weight: 700; font-size: .9rem; }
  .brief, .verdict, .ledger { font-size: .82rem; color: #b8d4de; line-height: 1.5; }
  .ledger { border-top: 1px solid #2a4a5c; padding-top: .6rem; color: #ffd97a; }
  .pen { color: #ff9a7a; font-size: .76rem; margin: .2rem 0; }
  .go { background: #2a6f8e; border-color: #4fa3c4; font-weight: 800; letter-spacing: .12em; padding: .6rem 1.4rem; margin-top: .6rem; }

  footer { padding: .5rem .8rem; display: flex; justify-content: space-between; gap: 1rem; font-size: .75rem; flex-wrap: wrap; }
  .dim { color: #8fb3c0; }
</style>
