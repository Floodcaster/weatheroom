// REINFORCE — softmax linear policy over adapter.features(g).
// Weights [F×A]; per-episode Monte Carlo return updates θ += α·G·∇logπ.
import { ACTIONS, features } from '../adapter.js';

const F = 7, A = ACTIONS.length;

export function makeReinforce({ lr = 0.02, baselineDecay = 0.9 } = {}) {
  const W = Array.from({ length: F }, () => Float64Array.from({ length: A }, () => (Math.random() - 0.5) * 0.1));
  let baseline = 0, traj = [];
  const pi = (g) => {
    const f = features(g), logits = new Float64Array(A);
    for (let a = 0; a < A; a++) for (let i = 0; i < F; i++) logits[a] += W[i][a] * f[i];
    const mx = Math.max(...logits);
    let sum = 0;
    const p = logits.map((l) => { const e = Math.exp(l - mx); sum += e; return e; });
    return p.map((e) => e / sum);
  };
  return {
    algo: 'REINFORCE',
    act(s, g) {
      const p = pi(g);
      let r = Math.random(), a = 0;
      for (; a < A - 1; a++) { r -= p[a]; if (r <= 0) break; }
      traj.push({ g: features(g), a });
      return a;
    },
    learn() {}, // Monte Carlo — updates at episode end
    onEpisodeEnd(G) {
      const adv = G - baseline;
      baseline = baselineDecay * baseline + (1 - baselineDecay) * G;
      for (const { g: f, a } of traj) {
        for (let i = 0; i < F; i++) {
          const logits = new Float64Array(A);
          for (let b = 0; b < A; b++) for (let j = 0; j < F; j++) logits[b] += W[j][b] * f[j];
          const mx = Math.max(...logits); let sum = 0;
          const p = logits.map((l) => { const e = Math.exp(l - mx); sum += e; return e / sum; });
          for (let b = 0; b < A; b++) W[i][b] += lr * adv * f[i] * ((b === a ? 1 : 0) - p[b]);
        }
      }
      traj = [];
    },
    greedy() {
      return { act: (s, g) => { const p = pi(g); let bi = 0; for (let i = 1; i < A; i++) if (p[i] > p[bi]) bi = i; return bi; } };
    },
  };
}
