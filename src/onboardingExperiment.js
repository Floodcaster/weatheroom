// WR-EXP-001: browser-level anonymous allocation. No profile or identity data.
import { BINDING_WAIT_DAYS } from './rules.js';
export const EXPERIMENT = 'wr_exp_001_onboarding_v1';
export const PROJECT_ID = 928514;
export const STORAGE_KEY = 'wr_exp_001_player_v1';
export const CONSENT_KEY = 'wr_analytics_consent_v1';
export const VARIANTS = Object.freeze(['A', 'B', 'C', 'D']);
export function factors(variant) {
  if (!VARIANTS.includes(variant)) throw new Error('invalid variant');
  return { variant, mission_intro: Number(variant === 'B' || variant === 'D'),
    guided_first_decision: Number(variant === 'C' || variant === 'D') };
}
export function productionEnabled(env, location) {
  return env.PROD === true && location.origin === 'https://weatheroom.app' &&
    env.VITE_WR_EXPERIMENT_ENABLED === 'true' &&
    !!env.VITE_WR_AMPLITUDE_API_KEY?.trim() && !!env.VITE_WR_BUILD_ID?.trim();
}
export function qaArm(env, location) {
  if (!env.DEV || !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) return null;
  const v = new URLSearchParams(location.search).get('wr_qa_variant');
  return VARIANTS.includes(v) ? v : null;
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function readConsent(storage) {
  try { return storage.getItem(CONSENT_KEY) === 'yes'; } catch { return false; }
}
export function setConsent(storage, yes) {
  try {
    storage.setItem(CONSENT_KEY, yes ? 'yes' : 'no');
    if (!yes) storage.removeItem(STORAGE_KEY);
    return storage.getItem(CONSENT_KEY) === (yes ? 'yes' : 'no');
  } catch { return false; }
}
export function getAssignment(storage, crypto, now = Date.now) {
  if (!readConsent(storage)) return null;
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      return UUID.test(p.id) && VARIANTS.includes(p.variant) && Number.isFinite(p.assignedAt) ? p : null;
    }
    const p = { id: crypto.randomUUID(), variant: VARIANTS[crypto.getRandomValues(new Uint8Array(1))[0] & 3],
      assignedAt: now(), exposedAt: null, exposureAck: false, completedRun: null };
    storage.setItem(STORAGE_KEY, JSON.stringify(p));
    return storage.getItem(STORAGE_KEY) === JSON.stringify(p) ? p : null;
  } catch { return null; }
}
function trackFields(g) {
  return { track_id: String(g.scene.id).slice(0, 80), scenario_seed: g.seed, share_pct: g.share };
}
export function createTracker({ storage, crypto, assignment, buildId, send, now = Date.now }) {
  let active = true;
  let chain = Promise.resolve();
  let run = null;
  const p = assignment;
  const allowed = () => {
    if (!active || !readConsent(storage)) return false;
    try {
      const current = JSON.parse(storage.getItem(STORAGE_KEY));
      return current?.id === p.id && current.variant === p.variant;
    } catch { return false; }
  };
  function save() {
    if (!allowed()) return false;
    try {
      const current = JSON.parse(storage.getItem(STORAGE_KEY));
      if (current?.id !== p.id) return false;
      // Never overwrite a newer completed run from a second tab.
      if ((current.completedRun?.time ?? 0) > (p.completedRun?.time ?? 0)) p.completedRun = current.completedRun;
      p.exposureAck ||= current.exposureAck;
      p.exposedAt = current.exposedAt ?? p.exposedAt;
      storage.setItem(STORAGE_KEY, JSON.stringify(p)); return true;
    } catch { return false; }
  }
  function event(type, insertId, at, fields = {}) {
    return { event_type: type, device_id: p.id, insert_id: insertId, time: at,
      event_properties: { experiment_id: EXPERIMENT, ...factors(p.variant), schema_version: 1,
        build_id: buildId, environment: 'production', traffic_type: 'human', ...fields } };
  }
  function enqueue(e) {
    chain = chain.then(async () => {
      if (!allowed()) return;
      // All outcomes must follow an acknowledged exposure. Retry the same
      // exposure insert_id if a prior attempt failed.
      if (!p.exposureAck && e.event_type !== 'wr_experiment_exposed') {
        if (!p.exposedAt || !await send(event('wr_experiment_exposed', p.id + ':exposure', p.exposedAt))) return;
        p.exposureAck = true; save();
      }
      // Consent/assignment may change while an exposure request is in flight.
      if (!allowed()) return;
      if (e.event_type === 'wr_experiment_exposed' && p.exposureAck) return;
      if (await send(e) && e.event_type === 'wr_experiment_exposed') { p.exposureAck = true; save(); }
    }).catch(() => {});
    return chain;
  }
  function expose() {
    if (!allowed()) return;
    p.exposedAt ??= now();
    if (!save()) return;
    if (!p.exposureAck) enqueue(event('wr_experiment_exposed', p.id + ':exposure', p.exposedAt));
  }
  function runEvent(type, fields = {}, unique = type) {
    if (!run || !allowed()) return;
    enqueue(event(type, run.id + ':' + unique, now(), { run_id: run.id, ...run.fields,
      elapsed_ms: Math.max(0, now() - run.startedAt), ...fields }));
  }
  return {
    expose,
    start(g) {
      if (!allowed() || p.exposedAt == null) return;
      const previous = p.completedRun;
      run = { id: crypto.randomUUID(), startedAt: now(), fields: trackFields(g), bound: false, completed: false };
      runEvent('wr_run_started');
      if (previous) runEvent('wr_replay_started', { previous_run_id: previous.id });
    },
    firstBind(g, result) {
      if (!run || run.bound || run.completed || !result?.ok || result.voided) return;
      run.bound = true;
      runEvent('wr_first_bind', { game_day: g.day, in_force_before_flood: g.day + BINDING_WAIT_DAYS <= g.scene.floodDay });
      if (factors(p.variant).guided_first_decision) runEvent('wr_tutorial_completed');
    },
    complete(g) {
      if (!run || run.completed) return;
      run.completed = true;
      runEvent('wr_run_completed', { premiums: g.premiums, claims: g.claims, fines: g.fines,
        net_result: g.premiums - g.claims - g.fines, covered_pct: g.totalDemand ? Math.round(g.coveredWeight / g.totalDemand * 100) : 0,
        bound_count: g.boundCount, strikes: g.penalties.length });
      p.completedRun = { id: run.id, time: now() }; save();
    },
    shareClick() {
      if (!run?.completed || !allowed()) return null;
      runEvent('wr_share_clicked'); return run.id;
    },
    shareComplete(runId) { if (run?.completed && run.id === runId) runEvent('wr_share_completed'); },
    error(category) {
      if (['load_failed', 'run_failed'].includes(category)) runEvent('wr_run_error', { error_category: category });
    },
    abandon() { run = null; },
    stop() { active = false; run = null; },
    flush() { return chain; },
  };
}
export function amplitudeSender(key, fetchFn = fetch) {
  return async (event) => {
    try {
      const r = await fetchFn('https://api2.amplitude.com/2/httpapi', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true,
        body: JSON.stringify({ api_key: key, events: [event] }),
      });
      if (!r.ok) return false;
      const receipt = await r.json();
      return receipt.code === 200 && receipt.events_ingested === 1;
    } catch { return false; }
  };
}
