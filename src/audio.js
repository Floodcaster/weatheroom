// Procedural AV spine — Web Audio only, zero assets. Rain bed intensity
// follows cone progress; breach cuts to silence then a low rumble.
let ctx = null, rain = null, rainGain = null;

export function startAudio() {
  if (ctx) return;
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    last = (last + 0.02 * w) / 1.02; // brown-ish noise
    d[i] = last * 3.5;
  }
  rain = ctx.createBufferSource();
  rain.buffer = buf; rain.loop = true;
  const filt = ctx.createBiquadFilter();
  filt.type = 'bandpass'; filt.frequency.value = 2200; filt.Q.value = 0.6;
  rainGain = ctx.createGain(); rainGain.gain.value = 0.0;
  rain.connect(filt).connect(rainGain).connect(ctx.destination);
  rain.start();
}

export function setRain(level) { // 0..1 — tracks cone progress
  rainGain?.gain.setTargetAtTime(0.02 + level * 0.10, ctx.currentTime, 0.4);
}

export function tickSound() {
  if (!ctx) return;
  const o = ctx.createOscillator(), gn = ctx.createGain();
  o.frequency.value = 880; o.type = 'triangle';
  gn.gain.setValueAtTime(0.08, ctx.currentTime);
  gn.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.09);
  o.connect(gn).connect(ctx.destination);
  o.start(); o.stop(ctx.currentTime + 0.1);
}

export function deadSound() { // moratorium dead-button thunk
  if (!ctx) return;
  const o = ctx.createOscillator(), gn = ctx.createGain();
  o.frequency.setValueAtTime(160, ctx.currentTime);
  o.frequency.exponentialRampToValueAtTime(60, ctx.currentTime + 0.18);
  gn.gain.setValueAtTime(0.15, ctx.currentTime);
  gn.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
  o.connect(gn).connect(ctx.destination);
  o.start(); o.stop(ctx.currentTime + 0.22);
}

export function bookBell() { // margin call — the book just went negative
  if (!ctx) return;
  const strike = (t) => {
    const o = ctx.createOscillator(), p = ctx.createOscillator(), gn = ctx.createGain();
    o.type = 'square'; o.frequency.value = 1318.5;      // E6 body
    p.type = 'sine'; p.frequency.value = 2637;          // metallic partial
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.exponentialRampToValueAtTime(0.13, t + 0.012);
    gn.gain.exponentialRampToValueAtTime(0.001, t + 1.15);
    o.connect(gn); p.connect(gn); gn.connect(ctx.destination);
    o.start(t); p.start(t); o.stop(t + 1.2); p.stop(t + 1.2);
  };
  const t0 = ctx.currentTime;
  strike(t0); strike(t0 + 0.55); strike(t0 + 1.1); // three tolls — call, call, call
}

export function breach() {
  try { navigator.vibrate?.([180, 60, 260]); } catch {}
  if (!ctx) return;
  rainGain?.gain.setTargetAtTime(0.0, ctx.currentTime, 0.1); // the silence beat
  setTimeout(() => {
    const o = ctx.createOscillator(), gn = ctx.createGain(), f = ctx.createBiquadFilter();
    o.type = 'sawtooth'; o.frequency.value = 55;
    f.type = 'lowpass'; f.frequency.value = 140;
    gn.gain.setValueAtTime(0.0001, ctx.currentTime);
    gn.gain.exponentialRampToValueAtTime(0.22, ctx.currentTime + 1.2);
    gn.gain.exponentialRampToValueAtTime(0.02, ctx.currentTime + 5);
    o.connect(f).connect(gn).connect(ctx.destination);
    o.start(); o.stop(ctx.currentTime + 5.2);
  }, 450);
}
