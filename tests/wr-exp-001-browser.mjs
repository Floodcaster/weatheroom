// Run against a locally served production build with a synthetic ingestion key.
// All requests are intercepted; never contact the live site or Amplitude.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const local = process.env.WR_QA_BASE || 'http://127.0.0.1:4173';
const origin = 'https://weatheroom.app';
const api = 'https://api2.amplitude.com/2/httpapi';
const tinyPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=', 'base64');
const fixture = {type:'FeatureCollection',features:[{type:'Feature',properties:{zcta:'QA000',county:'QA',sfha:true,homes:100,flood_pct_a:100,sev:1000},geometry:{type:'Polygon',coordinates:[[[-121.8,36.85],[-121.7,36.85],[-121.7,36.95],[-121.8,36.95],[-121.8,36.85]]]}}]};
const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
async function setup(variant, target=origin) {
  const events=[], errors=[];
  const context=await browser.newContext({viewport:{width:1000,height:800},serviceWorkers:'block'});
  await context.route('**/*',async route=>{
    const u=new URL(route.request().url());
    if(u.href===api) {
      if(route.request().method()==='OPTIONS') return route.fulfill({status:204,headers:{'access-control-allow-origin':'*','access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'content-type'}});
      const body=route.request().postDataJSON();
      assert.equal(body.api_key,'WR_QA_FAKE_KEY');
      events.push(...body.events);
      return route.fulfill({status:200,headers:{'access-control-allow-origin':'*'},json:{code:200,events_ingested:1}});
    }
    if(u.origin===target) {
      if(u.pathname.endsWith('/scene-pajaro-v1.geojson')) return route.fulfill({json:fixture});
      if(u.pathname==='/packs/community.json') return route.fulfill({json:[]});
      const res=await fetch(local+u.pathname+u.search);
      return route.fulfill({status:res.status,contentType:res.headers.get('content-type')||'application/octet-stream',body:Buffer.from(await res.arrayBuffer())});
    }
    if(u.pathname.endsWith('/query')) return route.fulfill({headers:{'access-control-allow-origin':'*'},json:{features:[]}});
    if(route.request().resourceType()==='image'||/MapServer\/(tile|export)/i.test(u.pathname)) return route.fulfill({headers:{'access-control-allow-origin':'*'},contentType:'image/png',body:tinyPng});
    return route.abort();
  });
  if(variant) await context.addInitScript(v=>{
    // Populate a consenting synthetic browser fixture; this does not override production allocation.
    if(!localStorage.getItem('wr_exp_001_player_v1')){
      localStorage.setItem('wr_analytics_consent_v1','yes');
      localStorage.setItem('wr_exp_001_player_v1',JSON.stringify({id:'00000000-0000-4000-8000-00000000000'+('ABCD'.indexOf(v)+1),variant:v,assignedAt:Date.now(),exposedAt:null,exposureAck:false,completedRun:null}));
    }
  },variant);
  const page=await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(target+'/?s=pajaro',{waitUntil:'domcontentloaded'});
  await page.locator('[data-wr-arm]').waitFor({timeout:60000});
  return {context,page,events,errors};
}
async function expectEvent(events,type,timeout=15000) {
  const limit=Date.now()+timeout;
  while(!events.some(e=>e.event_type===type)&&Date.now()<limit) await new Promise(r=>setTimeout(r,100));
  assert.ok(events.some(e=>e.event_type===type),'missing '+type);
}
try {
  for(const v of ['A','B','C','D']){
    const {context,page,events,errors}=await setup(v);
    try {
      assert.equal(await page.locator('[data-wr-arm]').getAttribute('data-wr-arm'),v);
      assert.equal(await page.locator('[data-wr-mission]').count(),Number('BD'.includes(v)));
      assert.equal(await page.locator('[data-wr-guide-intro]').count(),Number('CD'.includes(v)));
      await expectEvent(events,'wr_experiment_exposed');
      await page.getByRole('button',{name:'START SHIFT',exact:true}).click();
      await expectEvent(events,'wr_run_started');
      assert.equal(await page.locator('[data-wr-guide="0"]').count(),Number('CD'.includes(v)));
      assert.equal(events[0].event_type,'wr_experiment_exposed');
      assert.ok(events.every(e=>e.event_properties.variant===v && e.event_properties.traffic_type==='human'));
      assert.ok(events.every(e=>!('email' in e.event_properties)&&!('zcta' in e.event_properties)&&!('user_id' in e)));
      // One full end-to-end gameplay run in D; other arms smoke-test their treatment and start.
      if(v==='D'){
        await page.waitForFunction(()=>window.__mm?.().loaded,{timeout:30000});
        await page.getByRole('button',{name:'SCAN',exact:true}).click();
        await page.mouse.click(500,400);
        await page.locator('[data-wr-guide="1"]').waitFor({timeout:10000});
        await page.getByRole('button',{name:'BIND',exact:true}).click();
        await page.mouse.click(500,400);
        await expectEvent(events,'wr_first_bind');
        await expectEvent(events,'wr_tutorial_completed');
        await page.locator('.report').waitFor({timeout:120000});
        await expectEvent(events,'wr_run_completed');
        const first=events.find(e=>e.event_type==='wr_run_started');
        const done=events.find(e=>e.event_type==='wr_run_completed');
        assert.equal(done.event_properties.run_id,first.event_properties.run_id);
        await page.getByRole('button',{name:'PLAY AGAIN',exact:true}).click();
        await page.getByRole('button',{name:'START SHIFT',exact:true}).click();
        await expectEvent(events,'wr_replay_started');
        assert.equal(events.find(e=>e.event_type==='wr_replay_started').event_properties.previous_run_id,first.event_properties.run_id);
      }
      assert.deepEqual(errors,[],'page errors');
      console.log('PASS arm '+v);
    } finally {await context.close();}
  }
  for(const target of [origin,local]){
    const {context,page,events,errors}=await setup(target===origin?null:'D',target);
    try{
      assert.equal(await page.locator('[data-wr-arm]').getAttribute('data-wr-arm'),'off');
      await page.getByRole('button',{name:'START SHIFT',exact:true}).click();
      await page.waitForTimeout(1500);
      assert.equal(events.length,0);
      assert.deepEqual(errors,[]);
      console.log('PASS '+(target===origin?'no consent':'preview'));
    }finally{await context.close();}
  }
}finally{await browser.close();}
