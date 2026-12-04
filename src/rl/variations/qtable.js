// Q-table learner — direct port of rsct-marl-experiment
// src/agents/q_learning.py (QLearningAgent): tabular Q[s][a],
// epsilon-greedy, lr=0.1, gamma=0.95, epsilon 1.0→0.05 ×0.995/episode.
import { ACTIONS } from '../adapter.js';

export function makeQTable({ lr = 0.1, gamma = 0.95, epsStart = 1.0, epsEnd = 0.05, epsDecay = 0.995 } = {}) {
  const q = new Map();
  let epsilon = epsStart;
  const row = (s) => {
    if (!q.has(s)) q.set(s, new Float64Array(ACTIONS.length));
    return q.get(s);
  };
  return {
    algo: 'QLEARN',
    act(s) {
      const r = row(s);
      if (Math.random() < epsilon) return Math.floor(Math.random() * ACTIONS.length);
      let bi = 0;
      for (let i = 1; i < r.length; i++) if (r[i] > r[bi]) bi = i;
      return bi;
    },
    learn(s, a, r, s2, done) {
      const qr = row(s), qr2 = row(s2);
      let mx = -Infinity;
      for (const v of qr2) if (v > mx) mx = v;
      const target = done ? r : r + gamma * mx;
      qr[a] += lr * (target - qr[a]);
    },
    onEpisodeEnd() { epsilon = Math.max(epsEnd, epsilon * epsDecay); },
    greedy() { return { act: (s) => { const r = row(s); let bi = 0; for (let i = 1; i < r.length; i++) if (r[i] > r[bi]) bi = i; return bi; } }; },
    size() { return q.size; },
  };
}
