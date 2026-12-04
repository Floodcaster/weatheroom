// Chunked trainer — episodes run in setTimeout slices so the UI stays live.
import { runEpisode } from './adapter.js';
import { makeQTable } from './variations/qtable.js';
import { makeCEM } from './variations/cem.js';
import { makeReinforce } from './variations/reinforce.js';

export const ALGOS = { qtable: 'Q-LEARN', cem: 'CEM', reinforce: 'REINFORCE' };

export function train(algoKey, scene, geojson, episodes, onProgress, share = 100) {
  return new Promise((resolve) => {
    const history = [];
    if (algoKey === 'cem') {
      const cem = makeCEM({ iters: episodes });
      const loop = () => {
        const r = cem.step(scene, geojson, undefined, share);
        history.push(r.bestScore);
        onProgress?.({ gen: r.gen, of: cem.iters, best: r.bestScore, history });
        if (r.gen < cem.iters) setTimeout(loop, 0);
        else resolve({ kind: 'config', algo: 'CEM', config: r.best, score: r.bestScore, history });
      };
      loop();
      return;
    }
    const agent = algoKey === 'reinforce' ? makeReinforce() : makeQTable();
    let ep = 0, best = -Infinity;
    const chunk = () => {
      const n = Math.min(ep + 10, episodes);
      for (; ep < n; ep++) {
        const { ret } = runEpisode(agent, scene, geojson, undefined, share);
        if (ret > best) best = ret;
        history.push(ret);
      }
      onProgress?.({ ep, of: episodes, best, history });
      if (ep < episodes) setTimeout(chunk, 0);
      else resolve({ kind: 'policy', algo: ALGOS[algoKey], policy: agent.greedy(), score: best, history });
    };
    chunk();
  });
}
