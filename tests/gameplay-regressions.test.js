import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, act, tick, inForce, coverageStatus, evalMedals } from '../src/game.js';
import { SCENES, ANNUAL_PREMIUM_PER_HOME, FLOODED_HOME_CLAIM_FRACTION, FIRST_DECISION_MS, FINE_PER_STRIKE } from '../src/rules.js';
const scene = {...SCENES[2], center:[0,0], epicenter:[0,0], severity:10000};
const polygon=(x)=>({type:'Polygon',coordinates:[[[x,0],[x+.001,0],[x+.001,.001],[x,.001],[x,0]]]});
const fixture={features:[{properties:{zcta:'wet',homes:100,sfha:true,flood_pct_a:100,sev:10000},geometry:polygon(0)},{properties:{zcta:'dry',homes:100,sfha:false,flood_pct_a:0,sev:10000},geometry:polygon(1)}]};
function game(s=scene,share=100){const g=createGame(s,fixture,2222810207,share);g.phase='play';return g;}
function advance(g,day){while(g.day<day&&g.phase==='play')tick(g);}
test('timely bind at day zero earns annual written premium once and immediate pending feedback',()=>{
 const g=game();assert.equal(act(g,'bind','wet').timely,true);
 assert.deepEqual(coverageStatus(g),{pending:100,active:0,tooLate:0,expired:0});
 advance(g,30);assert.equal(coverageStatus(g).active,100);
 advance(g,45);assert.equal(g.premiums,100*ANNUAL_PREMIUM_PER_HOME);
 assert.equal(g.claims,100*FLOODED_HOME_CLAIM_FRACTION*10000);
 assert.equal(g.claimHomes,5);assert.equal(g.coveredWeight,100);
 assert.ok(g.premiums>g.claims);
});
test('rebind in freeze cannot destroy an existing policy or create a fine',()=>{
 const g=game();act(g,'bind','wet');advance(g,30);g.parcels.wet.frozen=true;
 assert.equal(act(g,'bind','wet').ok,false);assert.equal(g.fines,0);assert.ok(inForce(g.parcels.wet,30));
 advance(g,45);assert.equal(g.claims,50000);assert.equal(g.coveredWeight,100);
});
test('new voided bind is fined but never pays claims',()=>{
 const g=game();g.parcels.wet.frozen=true;
 assert.equal(act(g,'bind','wet').voided,true);advance(g,45);
 assert.equal(g.fines,FINE_PER_STRIKE);assert.equal(g.claims,0);assert.equal(g.premiums,0);
 assert.equal(g.uninsuredFloodedHomes,100);assert.ok(!evalMedals(g).includes('ninth'));
});
test('late bind is visible and does not create coverage at flood',()=>{
 const g=game();advance(g,16);assert.equal(act(g,'bind','wet').timely,false);
 assert.equal(coverageStatus(g).tooLate,100);advance(g,45);assert.equal(g.coveredWeight,0);assert.equal(g.premiums,0);
});
test('deadline is inclusive and planning window covers observed novice action times',()=>{
 const g=game();advance(g,15);assert.equal(act(g,'bind','wet').timely,true);
 advance(g,45);assert.equal(g.coveredWeight,100);assert.equal(g.premiums,80000);assert.ok(FIRST_DECISION_MS>=42000);
 assert.deepEqual(SCENES.map(s=>s.floodDay-30+1),[11,31,16]);
});
test('mitigation never silently removes uninsured flood exposure',()=>{
 const g=game();act(g,'mitigate','wet');advance(g,45);
 assert.equal(g.fairPlan,1);assert.equal(g.uninsuredFloodedHomes,100);
 assert.equal(g.mitigatedUninsuredHomes,100);assert.equal(g.claims,0);
});
test('nonrenewal is scheduled, shield rejects active policies only',()=>{
 const g=game();act(g,'bind','wet');advance(g,30);assert.ok(act(g,'pickup','wet').ok);
 assert.equal(g.parcels.wet.nonrenewalDay,105);assert.ok(inForce(g.parcels.wet,45));
 advance(g,38);assert.equal(act(g,'pickup','dry').ok,false);assert.equal(g.fines,0);
 advance(g,45);assert.equal(g.coveredWeight,100);
 const h=game();act(h,'bind','wet');advance(h,38);assert.equal(act(h,'pickup','wet').fined,true);
 assert.equal(h.parcels.wet.nonrenewalDay,null);assert.equal(h.fines,FINE_PER_STRIKE);
});
test('same seed reproduces the book and weather; whole-area shares are explicit',()=>{
 const a=game(scene,10),b=game(scene,10);assert.deepEqual([...a.book],[...b.book]);assert.deepEqual(a.jitters,b.jitters);
 assert.equal(a.bookHomes,100);assert.equal(a.totalHomes,200);
});
