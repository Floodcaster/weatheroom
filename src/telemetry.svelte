<script>
  // Telemetry strip — the desk's instruments. Pure SVG, updated per tick.
  // hist: [{day, premiums, covered}] sampled each game-day.
  import { BINDING_WAIT_DAYS } from './rules.js';
  import { coverageStatus } from './game.js';
  let { g, hist, scene } = $props();

  const W = 150, H = 34;
  const spark = $derived.by(() => {
    if (!hist?.length) return '';
    const mx = Math.max(1, ...hist.map((h) => h.premiums));
    const n = hist.length;
    return hist.map((h, i) => `${((i / Math.max(1, n - 1)) * W).toFixed(1)},${(H - 3 - (h.premiums / mx) * (H - 6)).toFixed(1)}`).join(' ');
  });
  const status = $derived(coverageStatus(g));
  const covPct = $derived(g.totalDemand ? Math.min(1, (status.pending + status.active) / g.totalDemand) : 0);
  const pct = n => g.totalDemand ? Math.round(100*n/g.totalDemand) : 0;
  const frozenPct = $derived.by(() => {
    if (!g) return 0;
    const ps = Object.values(g.parcels);
    return ps.filter((p) => p.frozen).length / ps.length;
  });
  const fuseDays = $derived(Math.max(0, scene.floodDay - BINDING_WAIT_DAYS - (g?.day ?? 0) + 1));
  const ARC = Math.PI * 26; // semicircle r=26
</script>

<div class="telemetry">
  <div class="dial">
    <svg viewBox="0 0 60 34" width="52" height="30">
      <path d="M4 30 A26 26 0 0 1 56 30" fill="none" stroke="#1d3442" stroke-width="5"/>
      <path d="M4 30 A26 26 0 0 1 56 30" fill="none" stroke={covPct > 0.5 ? '#7ec97e' : '#ffd97a'} stroke-width="5"
            stroke-dasharray={`${covPct * ARC} ${ARC}`} style="transition: stroke-dasharray .5s"/>
    </svg>
    <span class="dial-n">{Math.round(covPct * 100)}%</span>
    <span class="dial-l">timely booked</span>
  </div>
  <div class="dial">
    <svg viewBox="0 0 60 34" width="52" height="30">
      <path d="M4 30 A26 26 0 0 1 56 30" fill="none" stroke="#1d3442" stroke-width="5"/>
      <path d="M4 30 A26 26 0 0 1 56 30" fill="none" stroke="#ff7a5c" stroke-width="5"
            stroke-dasharray={`${frozenPct * ARC} ${ARC}`} style="transition: stroke-dasharray .5s"/>
    </svg>
    <span class="dial-n">{Math.round(frozenPct * 100)}%</span>
    <span class="dial-l">frozen</span>
  </div>
  <div class="spark">
    <svg viewBox={`0 0 ${W} ${H}`} width="150" height="34" preserveAspectRatio="none">
      {#if scene.moratoriumDay}<line x1={(scene.moratoriumDay / scene.floodDay) * W} y1="0" x2={(scene.moratoriumDay / scene.floodDay) * W} y2={H} stroke="#ff7a5c" stroke-width="1" stroke-dasharray="2,2"/>{/if}
      <polyline points={spark} fill="none" stroke="#7ec97e" stroke-width="1.5"/>
    </svg>
    <span class="dial-l">premiums ${Math.round(g?.premiums ?? 0).toLocaleString()}</span>
  </div>
  <div class="dial fuse" class:crit={fuseDays <= 5}>
    <span class="dial-n big">{fuseDays}</span>
    <span class="dial-l">bind days<br />left (inclusive)</span>
  </div>
  <div class="coverage-status" aria-live="polite">Pending {pct(status.pending)}% · active {pct(status.active)}% · too late {pct(status.tooLate)}% · expired {pct(status.expired)}%</div>
</div>

<style>
  .telemetry {
    grid-row: 3; margin: 0 .4rem; min-width: 0;
    display: flex; flex-wrap: wrap; gap: .3rem; align-items: center; justify-content: space-between;
    background: rgba(10, 22, 30, .78); border: 1px solid #1d3442; border-radius: .5rem;
    padding: .3rem .5rem; pointer-events: none;
    font-variant-numeric: tabular-nums;
  }
  .dial { display: flex; flex-direction: column; align-items: center; min-width: 52px; }
  .dial-n { font-size: .72rem; font-weight: 700; color: #e8f0f2; margin-top: -22px; }
  .dial-l { font-size: .58rem; color: #8fb3c0; text-transform: uppercase; letter-spacing: .04em; margin-top: 10px; text-align: center; line-height: 1.1; }
  .dial.fuse .big { font-size: 1.3rem; margin-top: 0; }
  .dial.fuse .dial-l { margin-top: 0; }
  .dial.fuse.crit .big { color: #ff7a5c; animation: pulse 1s infinite; }
  .spark { display: flex; flex-direction: column; align-items: center; min-width: 0; flex: 1; }
  .spark svg { max-width: 100%; }
  .coverage-status { flex: 1 0 100%; font-size: .68rem; color: #b8d4de; text-align: center; }
  .spark .dial-l { margin-top: 0; }
  @keyframes pulse { 50% { opacity: .5; } }
</style>
