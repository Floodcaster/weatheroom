<script>
  import { onMount } from 'svelte';
  import maplibregl from 'maplibre-gl';
  import 'maplibre-gl/dist/maplibre-gl.css';
  import { MapboxOverlay } from '@deck.gl/mapbox';
  import { SCENES, FLOOD_PHYSICS, BINDING_WAIT_DAYS, DAY_MS, FIRST_DECISION_MS, ANNUAL_PREMIUM_PER_HOME, FLOODED_HOME_CLAIM_FRACTION, CHALLENGES } from './rules.js';
  import { sceneStyle } from './sceneStyle.js';
  import { loadPack, loadRegistry, loadSceneManifest } from './packLoader.js';
  import { THUMBS } from './thumbs.js';
  import { getGeojson, buildLayers } from './deckScene.js';
  import { leveesFor, leveeTrips, warLayersTo } from './warroom.js';
  import { buildBrief } from './briefing.js';
  import { createGame, tick, act, evalMedals, inBook, inForce } from './game.js';
  import { startAudio, setRain, tickSound, deadSound, breach, bookBell } from './audio.js';
  import { loadProfile, createProfile, suggestHandle, postScore, getBoard } from './profile.js';
  import { train, ALGOS } from './rl/train.js';
  import { encodeState, stepAction } from './rl/adapter.js';
  import { botChoose, serialize, parseBot, cfgName } from './bot.js';
  import Telemetry from './telemetry.svelte';

  let mapEl, map, overlay;
  let features = $state(null);
  let scene = $state(SCENES[2]);          // Pajaro — the emotional core opens
  let g = $state(null);
  let tool = $state('bind');
  let pitched = $state(false);
  let waterT = $state(0);
  let scanned = $state(null);
  let timer = null;
  let floodTimer = null;
  let planningSeconds = $state(0);
  let profile = $state(loadProfile());
  let board = $state(null);
  let regEmail = $state('');
  let regHandle = $state(suggestHandle());
  let regCode = $state(new URLSearchParams(location.search).get('code') || '');
  let regErr = $state('');
  let shared = $state('');      // share-copy feedback
  // Challenge link: ?vs=Handle:61&s=stage
  const vs = new URLSearchParams(location.search).get('vs')?.split(':');
  const challenge = vs?.length === 2 ? { handle: vs[0], pct: +vs[1] } : null;
  const sharedBot = parseBot(new URLSearchParams(location.search).get('bot'));
  let tuned = $state(sharedBot ? { ...sharedBot } : null); // TUNE IT scratch copy
  let community = $state([]); // [{id, author, teaches, scene}] community packs
  let share = $state(100);      // market-share: % of homes in your book
  let peek = $state(null);      // track id with pace-notes expanded

  // RL trainer state
  let mode = $state('manual');        // manual | train | botwatch
  let trainAlgo = $state('qtable');
  let trainEps = $state(80);
  let tprog = $state(null);
  let winner = $state(null);
  let botCfg = $state(null);
  let hist = $state([]); // telemetry samples [{day, premiums}]

  // TACMAP — satellite war-room: FEMA NFHL raster + animated NLD levee pulses
  let warroom = $state(false);
  let trips = $state(null); // levee trips for TripsLayer
  let warT = 0;             // pulse clock (not reactive — feeds deck only)
  let warAnim;

  // Market brief — scripted per-track flyover before the shift
  let brief = $state(null); // {stops, i}
  let briefTimer;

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
      window.__mm = () => ({ // headless verification hook — read-only
        layers: map.getStyle().layers.map((l) => l.id),
        loaded: map.loaded(), tilesLoaded: map.areTilesLoaded(),
        center: map.getCenter().toArray(), zoom: map.getZoom(),
      });
      features = (await getGeojson(scene.id)).features;
      // Community scenarios: registry → manifests → stage cards.
      const reg = await loadRegistry();
      community = (await Promise.all(reg.map(async (e) => {
        try { return { ...e, scene: { ...await loadSceneManifest(e.id), community: true, author: e.author } }; }
        catch { return null; }
      }))).filter(Boolean);
      const allScenes = [...SCENES, ...community.map((c) => c.scene)];
      const sParam = new URLSearchParams(location.search).get('s') ?? new URLSearchParams(location.search).get('pack');
      const target = allScenes.find((s) => s.id === sParam) ?? scene;
      if (target.id !== scene.id) {
        scene = target;
        await loadPack(target.id);
        map.setStyle(sceneStyle(target.id));
        map.jumpTo({ center: target.center, zoom: target.zoom });
        features = (await getGeojson(target.id)).features;
      }
      g = createGame(scene, { features }, undefined, share);
      refresh();
    });
    return () => { clearInterval(timer); clearInterval(floodTimer); clearInterval(warAnim); clearTimeout(briefTimer); map?.remove(); };
  });

  let negRung = false; // margin-call bell — edge-triggered on net<0
  function refresh() {
    if (!g) return;
    g = { ...g }; // new ref → deck updateTriggers + svelte reactivity
    if (!negRung && g.premiums - g.claims - g.fines < 0 && (g.premiums > 0 || g.fines > 0)) {
      negRung = true;
      bookBell();
    }
    const mark = brief ? { center: brief.stops[brief.i].center, tone: brief.stops[brief.i].tone, radius: 450 + (warT % 15) * 55 } : null;
    if (overlay && features) overlay.setProps({ layers: buildLayers(features, g, { pitched, waterT, leveeTrips: trips, warT, mark }) });
  }

  let briefWasWar = false;
  function playBrief() {
    if (!g || !features) return;
    brief = buildBrief(g, features);
    if (!brief) return;
    briefWasWar = warroom;
    if (!warroom) toggleWarroom(); // satellite — a blank dark flyover teaches nothing
    runStop(0);
  }

  function runStop(i) {
    if (!brief || i >= brief.stops.length) { skipBrief(); return; }
    brief = { ...brief, i };
    const st = brief.stops[i];
    map?.easeTo({ center: st.center, zoom: st.zoom, pitch: 45, duration: 2600 });
    refresh();
    briefTimer = setTimeout(() => runStop(i + 1), 3300);
  }

  function skipBrief() {
    clearTimeout(briefTimer);
    brief = null;
    if (!briefWasWar && warroom) toggleWarroom();
    map?.easeTo({ center: scene.center, zoom: scene.zoom, pitch: pitched ? 55 : 0, duration: 1200 });
    refresh();
  }

  function startShift() {
    if (brief) skipBrief();
    startAudio();
    mode = 'manual';
    g.phase = 'play';
    refresh();
    clearInterval(timer);
    const until = performance.now() + FIRST_DECISION_MS;
    planningSeconds = Math.ceil(FIRST_DECISION_MS / 1000);
    timer = setInterval(() => {
      planningSeconds = Math.max(0, Math.ceil((until - performance.now()) / 1000));
      if (planningSeconds === 0) startStormClock();
    }, 200);
  }

  function startStormClock() {
    clearInterval(timer);
    planningSeconds = 0;
    timer = setInterval(() => {
      if (g.phase !== 'play') return;
      tick(g);
      hist = [...hist, { day: g.day, premiums: g.premiums }];
      setRain(g.day / g.scene.floodDay);
      if (g.phase === 'flood') runFlood();
      refresh();
    }, DAY_MS);
  }

  function runFlood() {
    clearInterval(timer);
    breach();
    setRain(0);
    if (!warroom) toggleWarroom(); // breach cam — satellite theater for the money shot
    const ep = scene.epicenter ?? g.cone.center;
    map.easeTo({ center: ep, zoom: Math.max(scene.zoom, 12.3), pitch: 62, duration: 1900 }); // dive on the breach
    const t0 = performance.now();
    const b0 = map.getBearing();
    clearInterval(floodTimer);
    floodTimer = setInterval(() => {
      waterT = Math.min(1, (performance.now() - t0) / 5200);
      map.easeTo({ bearing: b0 + waterT * 45, duration: 120 }); // slow orbit while the wave spreads
      refresh();
      if (waterT >= 1) {
        clearInterval(floodTimer); g.phase = 'done'; refresh();
        map.easeTo({ center: scene.center, zoom: scene.zoom, pitch: 38, duration: 2200 }); // pull back — whole footprint
        if (profile) {
          g.coveredPct = coveredPct;
          postScore(profile, scene.id, g, winner?.algo || 'HAND').then(() => getBoard(scene.id)).then((b) => (board = b));
        }
      }
    }, 50);
  }

  function onMapClick(e) {
    if (!g || g.phase !== 'play' || !features) return;
    const info = overlay?.pickObject?.({ x: e.point.x, y: e.point.y, radius: 4, layerIds: [`zones-${scene.id}`] });
    const zcta = info?.object?.properties?.zcta;
    if (!zcta) return;
    applyAction(tool, zcta);
  }

  function applyAction(action, zcta) {
    if (!g || g.phase !== 'play' || mode !== 'manual') return;
    const r = act(g, action, zcta);
    if (!r.ok) { refresh(); return; }
    if (action === 'scan') { scanned = g.parcels[zcta]; tickSound(); }
    else if (r.voided || r.fined) deadSound();
    else tickSound();
    if (action === 'bind' && !r.voided) {
      scanned = null;
      if (planningSeconds > 0 && r.timely) startStormClock();
    }
    refresh();
  }

  async function pickStage(s) {
    scene = s;
    clearInterval(timer); clearInterval(floodTimer); planningSeconds = 0;
    scanned = null; waterT = 0; hist = []; winner = null;
    negRung = false;
    trips = null; // new track, new levee bbox
    await loadPack(s.id);
    features = (await getGeojson(s.id)).features;
    g = createGame(s, { features }, undefined, share);
    map?.setStyle(sceneStyle(s.id));
    if (warroom) map?.once('idle', () => warLayersTo(map, true)); // style wipe cleared them — re-add after reload
    map?.flyTo({ center: s.center, zoom: s.zoom, pitch: pitched ? 55 : 0 });
    refresh();
    playBrief(); // market orientation — the flyover before the shift
  }

  function newGame() {
    clearInterval(timer); clearInterval(floodTimer); planningSeconds = 0;
    g = createGame(scene, { features }, undefined, share);
    tool = 'bind'; scanned = null; waterT = 0; board = null; hist = []; winner = null; negRung = false;
    refresh();
  }

  async function register() {
    regErr = '';
    try {
      profile = await createProfile(regEmail.trim(), regHandle.trim(), regCode.trim());
      profile.code = regCode.trim().toUpperCase();
      localStorage.setItem('mm_profile', JSON.stringify(profile));
      g.coveredPct = coveredPct;
      await postScore(profile, scene.id, g, winner?.algo || 'HAND');
      board = await getBoard(scene.id);
    } catch (e) { regErr = e.message; }
  }

  let voted = $state(false);
  let freeText = $state('');
  async function vote(pick) {
    try {
      await fetch('/api/suggest', { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ pick, handle: profile?.handle }) });
      voted = pick;
    } catch {}
  }
  async function sendFree() {
    if (!freeText.trim()) return;
    try {
      await fetch('/api/suggest', { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ free: freeText.trim(), handle: profile?.handle }) });
      voted = 'free'; freeText = '';
    } catch {}
  }

  async function startTraining() {
    tprog = { ep: 0, gen: 0, of: trainAlgo === 'cem' ? 8 : trainEps, best: null };
    winner = await train(trainAlgo, scene, { features }, trainEps, (p) => (tprog = p), share);
    if (winner.kind === 'config') botCfg = winner.config;
  }

  function runBotCfg(cfg, algo) {
    winner = { kind: 'config', algo, config: cfg, score: null };
    runWinner();
  }

  function runWinner() {
    clearInterval(floodTimer); planningSeconds = 0;
    mode = 'botwatch';
    g = createGame(scene, { features }, undefined, share);
    g.phase = 'play';
    hist = [];
    refresh();
    clearInterval(timer);
    timer = setInterval(() => {
      if (g.phase !== 'play') return;
      let scans = 0, guard = 0;
      while (g.battery > 0 && guard++ < 6) {
        if (winner.kind === 'config') {
          const a = botChoose(g, winner.config, scans);
          if (!a) break;
          if (a.tool === 'scan') scans += 1;
          act(g, a.tool, a.zcta);
        } else {
          const { applied } = stepAction(g, winner.policy.act(encodeState(g), g));
          if (!applied) break;
        }
      }
      tick(g);
      if (g.day % 3 === 0) hist = [...hist, { day: g.day, premiums: g.premiums }];
      setRain(g.day / g.scene.floodDay);
      if (g.phase === 'flood') runFlood();
      if (g.day % 5 === 0 || g.phase !== 'play') refresh(); // botwatch: cheap repaint
    }, Math.round(DAY_MS * 0.6));
  }

  async function challenge_a_friend() {
    const who = profile?.handle ?? 'a friend';
    const code = profile?.myCode ? `&code=${profile.myCode}` : '';
    const botParam = winner?.config ? `&bot=${serialize(winner.config)}` : '';
    const link = `${location.origin}/?s=${scene.id}${code}&vs=${who}:${coveredPct}${botParam}`;
    const text = `MORAMORA — ${who} covered ${coveredPct}% of demand in ${scene.name}. Beat it: ${link}`;
    try { await navigator.clipboard.writeText(text); shared = 'link copied'; }
    catch { shared = link; }
  }

  function toggle3d() {
    pitched = !pitched;
    map?.easeTo({ pitch: pitched ? 55 : 0 });
    refresh();
  }

  async function toggleWarroom() {
    warroom = !warroom;
    if (map) warLayersTo(map, warroom); // runtime layers — no style rebuild, no blank flash
    clearInterval(warAnim);
    if (!warroom) { refresh(); return; }
    trips ??= leveeTrips(await leveesFor(features ?? []));
    const t0 = performance.now();
    warAnim = setInterval(() => {
      warT = ((performance.now() - t0) / 100) % 100;
      // straight to deck — no svelte spread, ~8fps is plenty for a pulse
      if (overlay && features && g) {
        const mark = brief ? { center: brief.stops[brief.i].center, tone: brief.stops[brief.i].tone, radius: 450 + (warT % 15) * 55 } : null;
        overlay.setProps({ layers: buildLayers(features, g, { pitched, waterT, leveeTrips: trips, warT, mark }) });
      }
    }, 120);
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
      <button class:active={warroom} onclick={toggleWarroom} title="satellite + real FEMA flood grid + levee status">TACMAP</button>
    </nav>
  </header>

  {#if g && g.phase !== 'title'}
    <div class="hud">
      <div class="hud-row">
        <span class="stage">TRACK {scene.stageNo} · {scene.name.toUpperCase()}</span>
        <span class="day">DAY {g.day}/{scene.days}</span>
        <span class="res">PODS {g.pods} · ⚡{g.battery}</span>
        {#if g.share < 100}<span class="res book">BOOK {(100*g.bookHomes/g.totalHomes).toFixed(1)}%</span>{/if}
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

  {#if g && g.phase === 'play'}
    <Telemetry {g} {hist} {scene} />
  {/if}
  <div class="map" bind:this={mapEl}></div>

  {#if g && g.phase === 'flood'}
    <div class="cine cine-top"></div>
    <div class="cine cine-bot"></div>
    <div class="breachbanner">
      ⚠ BREACH DAY — {scene.name.toUpperCase()}
      <span class="claimtick">claims ${((g.claims || 0) * waterT).toLocaleString('en-US', { maximumFractionDigits: 0 })}</span>
    </div>
  {/if}

  {#if g && g.phase === 'play'}
    <div class="belt">
      {#each scene.tools as t (t)}
        <button class:active={tool === t} disabled={mode !== 'manual'} onclick={() => { tool = t; if (t !== 'scan') scanned = null; }} title={TOOL_HINT[t]}>{TOOL_LABEL[t]}</button>
      {/each}
      <span class="hint" aria-live="polite">{planningSeconds > 0 ? `Planning: ${planningSeconds}s — scan a parcel, then bind before the clock starts.` : g.day > deadlineDay ? 'Coverage placed now is too late for this storm.' : TOOL_HINT[tool]}</span>
    </div>
  {/if}

  {#if scanned && g?.phase === 'play'}
    <div class="scan">
      <div><b>{scanned.zcta}</b> · {scanned.county}<br />
      zone {scanned.sfha ? 'SFHA' : 'X'} · risk {Math.round(scanned.floodPct)}% · ~{scanned.demand} homes<br />
      bind today → in force day {g.day + BINDING_WAIT_DAYS}
      {g.day + BINDING_WAIT_DAYS > scene.floodDay ? ' — AFTER THE WATER' : ''}</div>
      <div class="scan-actions">
        <button disabled={!inBook(g, scanned) || scanned.boundDay != null || scanned.frozen || g.pods <= 0 || g.battery <= 0 || mode !== 'manual'} onclick={() => applyAction('bind', scanned.zcta)}>BIND THIS AREA</button>
        <button onclick={() => (scanned = null)} aria-label="Close scan details">CLOSE</button>
      </div>
    </div>
  {/if}

  {#if brief}
    <div class="brief-slate">
      <p class="bs-tag" data-tone={brief.stops[brief.i].tone}>{brief.stops[brief.i].tag}</p>
      <p class="bs-line">{brief.stops[brief.i].line}</p>
      <p class="bs-sub">{brief.stops[brief.i].sub}</p>
      <div class="bs-dots">
        {#each brief.stops as _, j}
          <span class:on={j === brief.i}></span>
        {/each}
      </div>
      <button class="chip" onclick={skipBrief}>SKIP BRIEF ▸</button>
    </div>
  {/if}

  {#if g?.phase === 'title' && !brief}
    <div class="overlay">
      <div class="card">
        <h2>MORAMORA</h2>
        {#if challenge}
          <p class="chall">{challenge.handle} covered {challenge.pct}% of {scene.name}.<br /><b>Beat it.</b></p>
        {:else}
          <p class="tag">Coverage binds in 30 days.<br />The river doesn't.</p>
        {/if}
        {#if sharedBot}
          <div class="botbox">
            <p class="dim">{challenge?.handle ?? 'a friend'}'s bot — <b>{cfgName(sharedBot)}</b> <code>{serialize(sharedBot)}</code></p>
            <div class="cta">
              <button class="go" onclick={() => runBotCfg(sharedBot, cfgName(sharedBot))}>RUN THEIR BOT</button>
              <button class="chip" onclick={() => (mode = 'tune')}>TUNE IT</button>
            </div>
          </div>
        {/if}
        {#if mode === 'tune' && tuned}
          <div class="trainbox">
            <div class="chips">
              {#each ['any', 'sfha', 'x'] as z}
                <button class="chip" class:active={tuned.zones === z} onclick={() => (tuned = { ...tuned, zones: z })}>{z.toUpperCase()}</button>
              {/each}
            </div>
            <div class="eps">fuse headroom <input type="number" bind:value={tuned.headroom} min="0" max="15" style="width:3rem" /> d
              · scan <input type="number" bind:value={tuned.scanPct} min="0" max="50" style="width:3rem" />%
              · <label><input type="checkbox" checked={!!tuned.mitigate} onchange={(e) => (tuned = { ...tuned, mitigate: e.target.checked ? 1 : 0 })} /> mitigate</label></div>
            <button class="go" onclick={() => runBotCfg(tuned, cfgName(tuned))}>RUN MY BOT</button>
          </div>
        {/if}
        {#if profile}
          <p class="welcome">welcome back, <b>{profile.handle}</b></p>
        {/if}
        {#snippet paceNotes(s)}
          {#if s.sheet}
            <p><b>forecast</b> — {s.sheet.forecast}</p>
            <p><b>surface</b> — {s.sheet.surface}</p>
            <p><b>hazard</b> — {s.sheet.hazard}</p>
          {/if}
          {#if s.severity}<p><b>severity</b> — ${s.severity.toLocaleString()} median claim</p>{/if}
        {/snippet}
        <div class="stages">
          {#each SCENES as s}
            <div class="stage-card" class:sel={scene.id === s.id} role="button" tabindex="0"
                 onclick={() => pickStage(s)} onkeydown={(e) => e.key === 'Enter' && pickStage(s)}>
              <span class="s-no">TRACK {s.stageNo}
                {#if s.tier}<span class={`tier t-${s.tier.toLowerCase()}`}>{s.tier}</span>{/if}
                <span class="info" onclick={(e) => { e.stopPropagation(); peek = peek === s.id ? null : s.id; }}>ⓘ</span>
              </span>
              <span class="s-name">{s.name}</span>
              <span class="s-phys">{FLOOD_PHYSICS[s.physics].label} · {s.days}d · {s.pods} pods</span>
              <span class="s-tools">{s.tools.map((t) => TOOL_LABEL[t]).join(' · ')}</span>
              {#if s.whofor}<span class="s-who">{s.whofor}</span>{/if}
              {#if THUMBS[s.id]}
                <svg class="t-thumb" viewBox={`0 0 ${THUMBS[s.id].w} ${THUMBS[s.id].h}`}>
                  {#each THUMBS[s.id].paths as d, i}
                    <path {d} class={THUMBS[s.id].sfha[i] ? 'sfha' : ''} />
                  {/each}
                </svg>
              {/if}
              {#if peek === s.id}<div class="peek">{@render paceNotes(s)}</div>{/if}
            </div>
          {/each}
          {#each community as c}
            <div class="stage-card" class:sel={scene.id === c.scene.id} role="button" tabindex="0"
                 onclick={() => pickStage(c.scene)} onkeydown={(e) => e.key === 'Enter' && pickStage(c.scene)}>
              <span class="s-no">COMMUNITY{c.author ? ` · by ${c.author}` : ''}
                {#if c.scene.tier}<span class={`tier t-${c.scene.tier.toLowerCase()}`}>{c.scene.tier}</span>{/if}
                <span class="info" onclick={(e) => { e.stopPropagation(); peek = peek === c.scene.id ? null : c.scene.id; }}>ⓘ</span>
              </span>
              <span class="s-name">{c.scene.name}</span>
              <span class="s-phys">{FLOOD_PHYSICS[c.scene.physics]?.label ?? c.scene.physics} · {c.scene.days}d · {c.scene.pods} pods</span>
              <span class="s-tools">{(c.scene.tools || []).map((t) => TOOL_LABEL[t]).join(' · ')}</span>
              {#if c.teaches}<span class="s-teach">teaches: {c.teaches}</span>{/if}
              {#if c.scene.whofor}<span class="s-who">{c.scene.whofor}</span>{/if}
              {#if c.scene.thumb}
                <svg class="t-thumb" viewBox={`0 0 ${c.scene.thumb.w} ${c.scene.thumb.h}`}>
                  {#each c.scene.thumb.paths as d, i}
                    <path {d} class={c.scene.thumb.sfha[i] ? 'sfha' : ''} />
                  {/each}
                </svg>
              {/if}
              {#if peek === c.scene.id}<div class="peek">{@render paceNotes(c.scene)}</div>{/if}
            </div>
          {/each}
        </div>
        <p class="dim newhint">swipe the tracks → · new on the desk? start with TRACK 1 — fewer tools.</p>
        <p class="brief"><b class="pace">{scene.stageNo ? `TRACK ${scene.stageNo} · ` : 'COMMUNITY · '}{scene.name.toUpperCase()}</b><br />{scene.event}</p>
        {#if scene.sheet}
          <div class="sheet">
            <p class="pace">PACE NOTES — {scene.name.toUpperCase()}</p>
            {@render paceNotes(scene)}
            <div class="chips">
              {#each scene.challenges ?? [] as c}
                <span class="chip medal">★ {CHALLENGES[c].label} — {c === 'ninth' && household && !inBook(g, household) ? 'unavailable: household outside your book' : CHALLENGES[c].desc}</span>
              {/each}
            </div>
          </div>
        {/if}
        <div class="sharebox">
          <span class="dim">your book:</span>
          {#each [100, 50, 35, 20, 10] as sh}
            <button class="chip" class:active={share === sh} onclick={() => { share = sh; newGame(); }}>{sh === 100 ? 'whole market' : `${sh}%`}</button>
          {/each}
          {#if g?.share < 100}
            <span class="dim">{g.bookHomes.toLocaleString()} of {g.totalHomes.toLocaleString()} homes (ACS) · actual {(100*g.bookHomes/g.totalHomes).toFixed(1)}%</span>
          {/if}
        </div>
        <div class="modes">
          <button class:active={mode === 'manual'} onclick={() => (mode = 'manual')}>PLAY</button>
          <button class:active={mode !== 'manual'} onclick={() => (mode = 'train')}>TRAIN BOT</button>
        </div>
        {#if mode === 'train'}
          <div class="trainbox">
            <div class="chips">
              {#each Object.keys(ALGOS) as a}
                <button class="chip" class:active={trainAlgo === a} onclick={() => (trainAlgo = a)}>{ALGOS[a]}</button>
              {/each}
            </div>
            <div class="eps">episodes <input type="number" bind:value={trainEps} min="10" max="500" style="width:4rem" /></div>
            {#if tprog}
              <div class="tprog">
                {trainAlgo === 'cem' ? `gen ${tprog.gen}/${tprog.of}` : `ep ${tprog.ep}/${tprog.of}`}
                {tprog.best != null ? ` · best ${tprog.best.toFixed(1)}` : ''}
              </div>
            {/if}
            {#if winner}
              <p class="dim">{winner.algo}{winner.score != null ? ` — score ${winner.score.toFixed(1)}` : ''}{winner.config ? ` · ${cfgName(winner.config)}` : ''}</p>
              <button class="go" onclick={runWinner}>WATCH IT RUN</button>
            {:else}
              <button class="go" onclick={startTraining}>TRAIN</button>
            {/if}
          </div>
        {:else}
          <button class="go" onclick={startShift}>START SHIFT</button>
          <button class="chip" onclick={playBrief} title="market flyover — top risks, steals, breach point">▶ MARKET BRIEF</button>
        {/if}
      </div>
    </div>
  {/if}

  {#if g?.phase === 'done'}
    <div class="overlay">
      <div class="card report">
        <h2>MORAMORA — {scene.name}</h2>
        <p class="verdict">
          {winner ? `${winner.algo} bot` : 'You'} — {scene.pods} pods · {Object.keys(g.parcels).length} parcels
          {winner?.config ? ` · ${serialize(winner.config)}` : ''}
        </p>
        {#if g.share < 100}
          <p class="dim">your book: {g.share}% target · {(100*g.bookHomes/g.totalHomes).toFixed(1)}% actual · {g.bookHomes.toLocaleString()} of {g.totalHomes.toLocaleString()} homes — whole-area draw (ACS B25001)</p>
        {/if}
        <p>
          <b>{coveredPct}%</b> of {g.share < 100 ? 'your book' : 'demand'} covered ·
          <b>{g.uninsuredFloodedHomes.toLocaleString()}</b> homes in uninsured flooded areas ({g.fairPlan} areas) ·
          {g.boundCount} bound · {g.penalties.length} strikes
        </p>
        <p class="pnl">
          Illustrative book result ${Math.round(g.premiums).toLocaleString()} premiums
          − ${Math.round(g.claims).toLocaleString()} claims
          − ${Math.round(g.fines).toLocaleString()} fines
          = <b class:neg={g.premiums - g.claims - g.fines < 0}>
            ${Math.round(g.premiums - g.claims - g.fines).toLocaleString()}</b>
        </p>
        <p class="dim">Annual written premium: ${ANNUAL_PREMIUM_PER_HOME}/insured home. Event losses assume {FLOODED_HOME_CLAIM_FRACTION * 100}% of insured homes in flooded areas claim the modeled mean paid loss. Game-balance assumptions, not a calibrated insurance forecast. No expenses or reinsurance modeled.
        </p>
        <p class="dim">{g.claimHomes.toLocaleString()} modeled claim homes · {g.mitigatedUninsuredHomes.toLocaleString()} uninsured homes in mitigated flooded areas (still uninsured).</p>
        {#if scene.lesson}
          <p class="lesson">the teach: {scene.lesson}</p>
        {/if}
        {#if evalMedals(g).length}
          <p class="medals">★ {evalMedals(g).map((m) => CHALLENGES[m].label).join(' · ')}</p>
        {/if}
        {#if household}
          <p class="ledger">
            {scene.householdLabel}:
            {#if !inBook(g, household)}
              outside your selected book — medal unavailable
            {:else if inForce(household, scene.floodDay)}
              bound day {household.boundDay} · in force at water day {scene.floodDay} · {household.flooded ? 'covered flooded area' : 'stayed dry'}
            {:else if household.boundDay != null}
              bound day {household.boundDay} · not active when water arrived
            {:else if household.flooded}
              uninsured flooded area
            {:else}
              never bound · stayed dry
            {/if}
          </p>
        {/if}
        {#each g.penalties as pen}<p class="pen">⚠ {pen}</p>{/each}
        {#if board?.length}
          <div class="board">
            <p class="b-head">TODAY'S BOARD — {scene.name.toUpperCase()}</p>
            {#each board as row, i}
              <div class="b-row" class:me={row.handle === profile?.handle}>
                <span>#{i + 1} {row.handle}{#if row.algo && row.algo !== 'HAND'} <i class="algo">{row.algo}</i>{/if}</span><span>{row.coveredPct}%</span>
              </div>
            {/each}
          </div>
        {/if}
        {#if !profile}
          <div class="reg">
            <p class="b-head">PUT IT ON THE BOARD</p>
            <input bind:value={regEmail} type="email" placeholder="email — the daily storm list" />
            <input bind:value={regHandle} placeholder="callsign" maxlength="18" />
            <input bind:value={regCode} placeholder="invite code" />
            {#if regErr}<p class="pen">⚠ {regErr}</p>{/if}
            <button class="go" onclick={register}>REGISTER & POST</button>
          </div>
        {/if}
        <div class="suggest">
          <p class="b-head">NEXT STORM? — vote for the next track</p>
          {#if voted}
            <p class="dim">vote logged{voted === 'free' ? ' — noted' : ''}</p>
          {:else}
            <div class="chips">
              {#each ['planada', 'tulare-lake', 'corcoran'] as pick}
                <button class="chip" onclick={() => vote(pick)}>{pick}</button>
              {/each}
            </div>
            <div class="free">
              <input bind:value={freeText} placeholder="or name a place…" maxlength="140" />
              <button class="chip" onclick={sendFree}>→</button>
            </div>
          {/if}
        </div>
        <div class="cta">
          <button class="go" onclick={challenge_a_friend}>CHALLENGE A FRIEND</button>
          <button class="go" onclick={newGame}>PLAY AGAIN</button>
        </div>
        {#if profile?.myCode}<p class="dim invite">your invite: <b>{profile.myCode}</b> — it rides your challenge links</p>{/if}
        {#if shared}<p class="dim">{shared}</p>{/if}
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
  .shell { position: relative; display: grid; grid-template-rows: auto auto auto minmax(0,1fr) auto auto auto; height: 100dvh; }
  header { padding: .55rem .8rem; display: flex; gap: .6rem; align-items: center; flex-wrap: wrap; }
  h1 { font-size: 1rem; letter-spacing: .18em; margin: 0; }
  nav { display: flex; gap: .4rem; }
  button { background: #16303f; color: #e8f0f2; border: 1px solid #2a4a5c; border-radius: .4rem; padding: .35rem .7rem; font-size: .85rem; }
  button.active { background: #2a6f8e; border-color: #4fa3c4; }
  header { grid-row: 1; }
  .map { grid-row: 4; min-height: 0; min-width: 0; }
  footer { grid-row: 7; }
  nav { flex-wrap: wrap; }
  @media (max-width: 450px) {
    header { padding: .3rem .5rem; gap: .3rem; }
    nav { gap: .25rem; }
    nav button { padding: .3rem .4rem; font-size: .72rem; }
  }

  .hud { grid-row: 2; padding: .2rem .8rem .4rem; font-size: .78rem; }
  .hud-row { display: flex; justify-content: space-between; font-variant-numeric: tabular-nums; }
  .day { color: #ffd97a; font-weight: 700; }
  .res { color: #9fd3e8; }
  .ribbon { position: relative; height: 12px; background: #12293a; border-radius: 6px; margin-top: .3rem; }
  .ribbon .fill { height: 100%; background: linear-gradient(90deg, #2a6f8e, #4fa3c4); border-radius: 6px; }
  .flag { position: absolute; top: -8px; transform: translateX(-50%); font-size: .72rem; }
  .flag.red { filter: saturate(1.4); }
  .ticker { margin-top: .35rem; color: #ffd97a; font-size: .78rem; min-height: 1em; }

  .belt { grid-row: 6; display: flex; gap: .4rem; padding: .4rem .8rem; align-items: center; flex-wrap: wrap; }
  .belt button { font-weight: 700; letter-spacing: .06em; min-height: 44px; touch-action: manipulation; }
  .hint { font-size: .72rem; color: #8fb3c0; flex: 1 0 100%; min-height: 2em; }

  .scan { grid-row: 5; display: flex; flex-wrap: wrap; gap: .35rem; justify-content: space-between; background: rgba(11,29,42,.92); border: 1px solid #2a4a5c; border-radius: .5rem; padding: .4rem .7rem; font-size: .78rem; }
  .scan-actions { display: flex; gap: .3rem; align-items: center; }
  .scan-actions button { min-height: 44px; touch-action: manipulation; }

  .overlay { position: absolute; inset: 0; display: grid; place-items: center; background: rgba(6,15,22,.78); z-index: 10; }
  .card { background: #0d2231; border: 1px solid #2a4a5c; border-radius: .8rem; padding: 1.4rem 1.6rem; max-width: min(320px, calc(100vw - 3.8rem)); max-height: 90dvh; overflow-y: auto; text-align: center; }
  .card h2 { letter-spacing: .2em; margin: 0 0 .6rem; font-size: 1.15rem; }
  .tag { color: #4fa3c4; font-weight: 700; font-size: .9rem; }
  .brief, .verdict, .ledger { font-size: .82rem; color: #b8d4de; line-height: 1.5; }
  .ledger { border-top: 1px solid #2a4a5c; padding-top: .6rem; color: #ffd97a; }
  .pen { color: #ff9a7a; font-size: .76rem; margin: .2rem 0; }
  .stages { display: flex; flex-direction: row; gap: .5rem; margin: .6rem 0;
    overflow-x: auto; scroll-snap-type: x mandatory; -webkit-overflow-scrolling: touch;
    align-items: flex-start; padding-bottom: .3rem;
    mask-image: linear-gradient(to right, #000 90%, transparent); /* right fade = swipe affordance */ }
  .stage-card { display: flex; flex-direction: column; align-items: flex-start; text-align: left;
    padding: .5rem .7rem; border-radius: .5rem; min-width: 74%; max-width: 300px;
    scroll-snap-align: start; }
  .stage-card.sel { background: #1d4a63; border-color: #4fa3c4; }
  .s-no { font-size: .62rem; letter-spacing: .15em; color: #ffd97a; }
  .s-name { font-weight: 800; font-size: .95rem; }
  .s-phys, .s-tools { font-size: .68rem; color: #8fb3c0; }
  .go { background: #2a6f8e; border-color: #4fa3c4; font-weight: 800; letter-spacing: .12em; padding: .6rem 1.4rem; margin-top: .6rem; }
  .chall { color: #ffd97a; font-size: .92rem; line-height: 1.45; }
  .welcome { font-size: .76rem; color: #8fb3c0; margin: 0; }
  .board { border-top: 1px solid #2a4a5c; margin-top: .6rem; padding-top: .4rem; text-align: left; }
  .b-head { font-size: .66rem; letter-spacing: .14em; color: #8fb3c0; margin: .3rem 0; }
  .b-row { display: flex; justify-content: space-between; font-size: .8rem; font-variant-numeric: tabular-nums; padding: .1rem 0; }
  .b-row.me { color: #ffd97a; font-weight: 800; }
  .reg { border-top: 1px solid #2a4a5c; margin-top: .6rem; padding-top: .4rem; display: flex; flex-direction: column; gap: .4rem; }
  .reg input { background: #12293a; border: 1px solid #2a4a5c; border-radius: .4rem; color: #e8f0f2; padding: .45rem .6rem; font-size: .85rem; }
  .cta { display: flex; gap: .5rem; justify-content: center; flex-wrap: wrap; }
  .suggest { border-top: 1px solid #2a4a5c; margin-top: .6rem; padding-top: .4rem; }
  .chips { display: flex; gap: .4rem; justify-content: center; flex-wrap: wrap; }
  .chip { font-size: .76rem; padding: .3rem .6rem; }
  .free { display: flex; gap: .4rem; margin-top: .4rem; }
  .free input { flex: 1; background: #12293a; border: 1px solid #2a4a5c; border-radius: .4rem; color: #e8f0f2; padding: .35rem .6rem; font-size: .8rem; }
  .modes { display: flex; gap: .4rem; justify-content: center; margin-top: .5rem; }
  .trainbox { border-top: 1px solid #2a4a5c; margin-top: .6rem; padding-top: .5rem; }
  .eps { font-size: .74rem; color: #8fb3c0; margin-top: .4rem; }
  .eps input { background: #12293a; border: 1px solid #2a4a5c; border-radius: .3rem; color: #e8f0f2; padding: .2rem .3rem; }
  .tprog { font-size: .76rem; color: #ffd97a; font-variant-numeric: tabular-nums; margin-top: .4rem; }
  .chip.active { background: #2a6f8e; border-color: #4fa3c4; }
  .botbox { border: 1px solid #2a4a5c; border-radius: .5rem; padding: .5rem; margin-top: .5rem; }
  .botbox code { color: #ffd97a; font-size: .74rem; }
  .pnl { font-size: .82rem; font-variant-numeric: tabular-nums; }
  .pnl .neg, .neg { color: #ff9a7a; }
  .algo { font-style: normal; font-size: .68rem; color: #ffd97a; border: 1px solid #4a5a3c; border-radius: .3rem; padding: 0 .3rem; margin-left: .2rem; }
  .sheet { text-align: left; font-size: .72rem; color: #8fb3c0; border-top: 1px solid #2a4a5c; margin-top: .5rem; padding-top: .4rem; }
  .sheet .pace { font-size: .62rem; letter-spacing: .15em; color: #ffd97a; margin-bottom: .3rem; }
  .sheet p { margin: .15rem 0; }
  .sheet b { color: #ffd97a; font-weight: 600; }
  .chip.medal { border: 1px solid #4a5a3c; color: #b8d08a; border-radius: .3rem; font-size: .68rem; }
  .medals { color: #ffd97a; font-size: .8rem; }
  .lesson { color: #b8d08a; font-size: .76rem; font-style: italic; }
  .sharebox { display: flex; gap: .35rem; align-items: center; flex-wrap: wrap; margin: .5rem 0; }
  .res.book { color: #ffd97a; font-weight: 700; }
  .s-teach { font-size: .68rem; color: #b8d08a; font-style: italic; }
  .s-who { font-size: .68rem; color: #9fc6d5; }
  .tier { font-size: .58rem; letter-spacing: .08em; border-radius: .25rem; padding: 0 .3rem; margin-left: .35rem; }
  .t-novice { color: #7ec97e; border: 1px solid #3c5a3c; }
  .t-intermediate { color: #ffd97a; border: 1px solid #5a4a2c; }
  .t-exam { color: #ff9a7a; border: 1px solid #5a342c; }
  .info { float: right; color: #6f93a2; cursor: pointer; font-size: .8rem; padding: 0 .2rem; }
  .info:hover { color: #ffd97a; }
  .peek { margin-top: .4rem; padding-top: .3rem; border-top: 1px dashed #2a4a5c; font-size: .68rem; color: #8fb3c0; }
  .peek p { margin: .12rem 0; }
  .peek b { color: #ffd97a; }
  .newhint { font-size: .68rem; margin-top: .5rem; }
  .stage-card { position: relative; padding-right: 6.4rem; }
  .stage-card .peek { margin-right: -5.7rem; }
  .cine { position: fixed; left: 0; right: 0; height: 5.5vh; background: #000; z-index: 40; }
  .cine-top { top: 0; }
  .cine-bot { bottom: 0; }
  .breachbanner { position: fixed; top: 7vh; left: 0; right: 0; z-index: 41; text-align: center;
    color: #ff6a5e; font-weight: 800; letter-spacing: .22em; font-size: .95rem;
    text-shadow: 0 2px 10px #000, 0 0 24px rgba(255,60,50,.6); }
  .breachbanner .claimtick { display: block; margin-top: .3rem; color: #ffd97a; letter-spacing: .1em;
    font-size: .8rem; font-variant-numeric: tabular-nums; }
  .brief-slate { position: fixed; left: 50%; bottom: 7vh; transform: translateX(-50%); z-index: 45;
    width: min(340px, 92vw); background: rgba(8, 20, 30, .88); border: 1px solid #2a4a5c;
    border-radius: .6rem; padding: .7rem .9rem; text-align: center; backdrop-filter: blur(3px); }
  .bs-tag { font-size: .66rem; letter-spacing: .28em; font-weight: 800; margin: 0; }
  .bs-tag[data-tone='risk'] { color: #ff6a5e; }
  .bs-tag[data-tone='steal'] { color: #ffd97a; }
  .bs-tag[data-tone='wound'] { color: #ff4040; }
  .bs-tag[data-tone='map'] { color: #7fc4e8; }
  .bs-line { font-weight: 800; font-size: .92rem; margin: .25rem 0 0; }
  .bs-sub { font-size: .74rem; color: #8fb3c0; margin: .15rem 0 0; }
  .bs-dots { display: flex; gap: .3rem; justify-content: center; margin: .5rem 0 .4rem; }
  .bs-dots span { width: 6px; height: 6px; border-radius: 50%; background: #2a4a5c; }
  .bs-dots span.on { background: #ffd97a; }
  .t-thumb { position: absolute; right: .6rem; top: .6rem; width: 88px; opacity: .9; }
  .t-thumb path { fill: rgba(61, 128, 160, .35); stroke: rgba(127, 196, 232, .6); stroke-width: .4; }
  .t-thumb path.sfha { fill: rgba(61, 155, 209, .5); stroke: rgba(160, 220, 245, .75); }

  footer { padding: .5rem .8rem; display: flex; justify-content: space-between; gap: 1rem; font-size: .75rem; flex-wrap: wrap; }
  .dim { color: #8fb3c0; }
</style>
