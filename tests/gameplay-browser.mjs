// Isolated QA: loopback build and fixtures only, no live telemetry or services.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const local = process.env.WR_QA_BASE || 'http://127.0.0.1:4173';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
const fixture={type:'FeatureCollection',features:[{type:'Feature',properties:{zcta:'QA000',county:'QA',sfha:true,homes:100,flood_pct_a:100,sev:10000},geometry:{type:'Polygon',coordinates:[[[-121.8,36.85],[-121.7,36.85],[-121.7,36.95],[-121.8,36.95],[-121.8,36.85]]]}}]};
const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
 const context=await browser.newContext({viewport:{width:412,height:915},isMobile:true,hasTouch:true,serviceWorkers:'block'});
 await context.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.origin===local){
   if(u.pathname.endsWith('/scene-pajaro-v1.geojson'))return route.fulfill({json:fixture});
   if(u.pathname==='/packs/community.json')return route.fulfill({json:[]});
   if(u.pathname.startsWith('/api/'))return route.fulfill({status:503});
   return route.continue();
  }
  if(u.pathname.endsWith('/query'))return route.fulfill({headers:{'access-control-allow-origin':'*'},json:{features:[]}});
  if(route.request().resourceType()==='image'||/MapServer\/(tile|export)/i.test(u.pathname))return route.fulfill({headers:{'access-control-allow-origin':'*'},contentType:'image/png',body:png});
  return route.abort();
 });
 const page=await context.newPage();
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(local+'/?s=pajaro',{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:'START SHIFT',exact:true}).click({timeout:60000});
 await page.waitForFunction(()=>window.__mm?.().loaded,undefined,{timeout:20000});
 // A novice can deliberate before scanning without burning the 30-day wait.
 await page.waitForTimeout(26000);
 assert.match(await page.locator('.day').innerText(),/DAY 0\//);
 await page.getByRole('button',{name:'SCAN',exact:true}).click();
 const map=await page.locator('.map').boundingBox();assert.ok(map&&map.height>100);
 await page.touchscreen.tap(map.x+map.width/2,map.y+map.height/2);
 await page.locator('.scan').waitFor({timeout:10000});
 const visible=await page.getByRole('button',{name:'BIND',exact:true}).evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));});
 assert.equal(visible,true,'scan panel must not cover the tool belt');
 await page.getByRole('button',{name:'BIND THIS AREA',exact:true}).click();
 assert.match(await page.locator('.coverage-status').innerText(),/Pending 100%/);
 await page.locator('.report').waitFor({timeout:120000});
 const report=await page.locator('.report').innerText();
 assert.match(report,/100% of/);
 assert.match(report,/80,000/);assert.match(report,/50,000/);
 assert.match(report,/Game-balance assumptions/);
 assert.deepEqual(errors,[]);
 console.log('PASS mobile first decision, coverage, report, and layout');
}finally{await browser.close();}
