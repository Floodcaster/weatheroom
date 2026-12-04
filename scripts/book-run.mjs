// Premium consult — run a book of business through the scenario library.
// Book = a parcel pack (each parcel = a policy, demand weight = exposure).
// Posture: whole book bound day 1 (in force day 30), no strikes.
// Output: markdown memo — per-scenario premiums / claims / net / concentration.
import { createGame, tick } from '../src/game.js';
import { SCENES } from '../src/rules.js';
import { readFileSync } from 'fs';
import { basename } from 'path';

const [bookPath] = process.argv.slice(2);
if (!bookPath) { console.error('usage: node scripts/book-run.mjs <book.geojson>'); process.exit(1); }
const book = JSON.parse(readFileSync(bookPath));

const sceneFiles = {
  la: 'public/packs/scene-la-v1.json', sf: 'public/packs/scene-sf-v1.json',
  pajaro: 'public/packs/scene-pajaro-v1.json',
  planada: 'public/packs/community/planada/scene-planada-v1.json',
};

console.log(`# Consult memo — ${basename(bookPath)}`);
console.log(`${book.features.length} policies · book run ${new Date().toISOString().slice(0, 10)}\n`);
console.log('| scenario | premiums | claims | net | concentration |');
console.log('|---|---|---|---|---|');

for (const [id, f] of Object.entries(sceneFiles)) {
  let scene;
  try { scene = JSON.parse(readFileSync(f)); } catch { scene = SCENES.find((s) => s.id === id); }
  const g = createGame(scene, book, 1);
  g.phase = 'play';
  // Underwritten book: every policy bound day 1 (pods waived — the book exists).
  for (const p of Object.values(g.parcels)) { p.boundDay = 1; }
  while (g.phase === 'play' && g.day < scene.floodDay) tick(g);
  const net = g.premiums - g.claims - g.fines;
  // Concentration: share of claims from the largest covered loss.
  const top = Math.max(0, ...g.coveredParcels.map((c) => {
    const p = g.parcels[c.zcta]; return scene.severity * p.demand;
  }));
  const conc = g.claims ? `${Math.round((top / g.claims) * 100)}% in largest loss` : '—';
  const fmt = (n) => '$' + Math.round(n).toLocaleString();
  console.log(`| ${scene.name} | ${fmt(g.premiums)} | ${fmt(g.claims)} | ${fmt(net)} | ${conc} |`);
}
console.log('\npremiums ≈ $2.19/home-day in force · claims = county median severity × demand (geocertdb2026 NFIP)');
