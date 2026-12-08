import test from 'node:test';
import assert from 'node:assert/strict';
import { factors, getAssignment, setConsent, readConsent, productionEnabled, qaArm,
  createTracker, amplitudeSender, STORAGE_KEY } from '../src/onboardingExperiment.js';

const memory = () => {
  const m = new Map();
  return { getItem: k => m.get(k) ?? null, setItem: (k,v) => m.set(k,v), removeItem: k => m.delete(k) };
};
const cryptoFor = (byte) => {
  let n = 0;
  return { randomUUID: () => '00000000-0000-4000-8000-' + String(++n).padStart(12,'0'),
    getRandomValues: a => { a[0] = byte; return a; } };
};
const game = () => ({ scene: { id: 'pajaro', floodDay: 45 }, seed: 123, share: 35, day: 4,
  premiums: 10, claims: 20, fines: 3, totalDemand: 10, coveredWeight: 4, boundCount: 1, penalties: [] });
test('2x2 factors and balanced mapping across byte range', () => {
  assert.deepEqual(['A','B','C','D'].map(factors), [
    {variant:'A',mission_intro:0,guided_first_decision:0},
    {variant:'B',mission_intro:1,guided_first_decision:0},
    {variant:'C',mission_intro:0,guided_first_decision:1},
    {variant:'D',mission_intro:1,guided_first_decision:1}]);
  const counts = {};
  for(let b=0;b<256;b++) {
    const s=memory(); setConsent(s,true);
    const p=getAssignment(s,cryptoFor(b)); counts[p.variant]=(counts[p.variant]||0)+1;
    assert.equal(getAssignment(s,cryptoFor(b+1)).variant,p.variant);
  }
  assert.deepEqual(counts,{A:64,B:64,C:64,D:64});
});
test('no consent, revocation, bad storage, and preview fail closed', () => {
  const s=memory(); assert.equal(getAssignment(s,cryptoFor(0)),null);
  assert.equal(s.getItem(STORAGE_KEY),null);
  setConsent(s,true); assert.ok(getAssignment(s,cryptoFor(0)));
  setConsent(s,false); assert.equal(readConsent(s),false); assert.equal(s.getItem(STORAGE_KEY),null);
  assert.equal(getAssignment(s,cryptoFor(0)),null);
  const denied={getItem(){throw Error('blocked')}};
  assert.equal(getAssignment(denied,cryptoFor(0)),null);
  const env={PROD:true,VITE_WR_EXPERIMENT_ENABLED:'true',VITE_WR_AMPLITUDE_API_KEY:'test',VITE_WR_BUILD_ID:'test'};
  assert.equal(productionEnabled(env,{origin:'https://weatheroom.app'}),true);
  assert.equal(productionEnabled(env,{origin:'https://preview.weatheroom.pages.dev'}),false);
  assert.equal(productionEnabled({...env,VITE_WR_AMPLITUDE_API_KEY:''},{origin:'https://weatheroom.app'}),false);
  assert.equal(qaArm({DEV:true},{hostname:'localhost',search:'?wr_qa_variant=D'}),'D');
  assert.equal(qaArm({DEV:false},{hostname:'localhost',search:'?wr_qa_variant=D'}),null);
});
test('exposure before start, one accepted bind, real report, replay and clipboard', async () => {
  const s=memory(), c=cryptoFor(3), sent=[]; setConsent(s,true);
  let clock=10000; const t=createTracker({storage:s,crypto:c,assignment:getAssignment(s,c),buildId:'test',
    send:async e=>{sent.push(e);return true},now:()=>++clock});
  t.expose(); t.expose(); t.start(game()); t.firstBind(game(),{ok:true,voided:true});
  t.firstBind(game(),{ok:true}); t.firstBind(game(),{ok:true}); t.complete(game()); t.complete(game());
  const shareRun=t.shareClick(); t.shareComplete(shareRun); t.abandon(); t.start(game()); await t.flush();
  assert.deepEqual(sent.map(e=>e.event_type),['wr_experiment_exposed','wr_run_started','wr_first_bind',
    'wr_tutorial_completed','wr_run_completed','wr_share_clicked','wr_share_completed','wr_run_started','wr_replay_started']);
  assert.equal(new Set(sent.map(e=>e.insert_id)).size,sent.length);
  assert.equal(sent.find(e=>e.event_type==='wr_run_completed').event_properties.net_result,-13);
  assert.equal(sent.at(-1).event_properties.previous_run_id,sent[1].event_properties.run_id);
  assert.ok(sent.every(e=>e.event_properties.variant==='D' && !('user_id' in e)));
  assert.ok(sent.every(e=>!('email' in e.event_properties) && !('zcta' in e.event_properties)));
  const t2=createTracker({storage:s,crypto:c,assignment:getAssignment(s,c),buildId:'test',send:async e=>{sent.push(e);return true}});
  t2.expose(); await t2.flush(); assert.equal(sent.filter(e=>e.event_type==='wr_experiment_exposed').length,1);
});
test('failed exposure is retried with the same insert id; revocation stops sends', async () => {
  const s=memory(),c=cryptoFor(0),sent=[];setConsent(s,true);
  const t=createTracker({storage:s,crypto:c,assignment:getAssignment(s,c),buildId:'test',
    send:async e=>{sent.push(e);return sent.length>1}});
  t.expose(); await t.flush(); t.start(game()); await t.flush();
  assert.equal(sent[0].insert_id,sent[1].insert_id);
  assert.equal(sent[2].event_type,'wr_run_started');
  setConsent(s,false);t.firstBind(game(),{ok:true});t.complete(game());await t.flush();
  assert.equal(sent.length,3);
});
test('abandoned run does not produce outcomes; transport requires an ingestion receipt', async () => {
  const s=memory(),c=cryptoFor(1),sent=[];setConsent(s,true);
  const t=createTracker({storage:s,crypto:c,assignment:getAssignment(s,c),buildId:'test',send:async e=>{sent.push(e);return true}});
  t.expose();t.start(game());t.abandon();t.complete(game());t.shareClick();await t.flush();
  assert.deepEqual(sent.map(e=>e.event_type),['wr_experiment_exposed','wr_run_started']);
  const send=amplitudeSender('fake',async (url,opts)=>{
    assert.equal(url,'https://api2.amplitude.com/2/httpapi');assert.equal(opts.referrerPolicy,'no-referrer');
    assert.equal(JSON.parse(opts.body).api_key,'fake');return {ok:true,json:async()=>({code:200,events_ingested:1})};
  });
  assert.equal(await send(sent[0]),true);
  assert.equal(await amplitudeSender('fake',async()=>({ok:false}))(sent[0]),false);
});

test('stale tracker cannot send after consent revocation and re-enrollment', async () => {
  const s=memory(), c=cryptoFor(0), sent=[]; setConsent(s,true);
  const t=createTracker({storage:s,crypto:c,assignment:getAssignment(s,c),buildId:'test',
    send:async e=>{sent.push(e);return true}});
  t.expose(); await t.flush();
  setConsent(s,false); setConsent(s,true); getAssignment(s,c);
  t.start(game()); await t.flush();
  assert.deepEqual(sent.map(e=>e.event_type),['wr_experiment_exposed']);
});
test('late clipboard receipt cannot be attributed to a new completed run', async () => {
  const s=memory(), c=cryptoFor(0), sent=[]; setConsent(s,true);
  const t=createTracker({storage:s,crypto:c,assignment:getAssignment(s,c),buildId:'test',
    send:async e=>{sent.push(e);return true}});
  t.expose(); t.start(game()); t.complete(game()); const old=t.shareClick();
  t.abandon(); t.start(game()); t.complete(game()); t.shareComplete(old);
  await t.flush();
  assert.equal(sent.filter(e=>e.event_type==='wr_share_completed').length,0);
});
