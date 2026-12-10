'use strict';
const fs=require('node:fs');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const mirror=JSON.parse(fs.readFileSync('data/gaswatch-mirror-lpg.json','utf8'));
const brands=['Regasco','Solane','Petron Gasul','SL Gas','Phoenix LPG','Total Gas'];
const html=fs.readFileSync('index.html','utf8');
assert.ok(html.includes('/assets/lpg-gaswatch-sync.js'),'GasWatch updater must update LPG cards');
assert.ok(!html.includes('src="/assets/lpg-live-sync.js'),'Old updater must not compete');
assert.ok(!html.includes('src="/assets/lpg-source-status.js'),'Source badge updater must not compete');
assert.deepEqual(mirror.brands.map(x=>x.name),brands);
assert.deepEqual(mirror.brands.map(x=>x.price),[1229,1266,1291,1319,1334,1636]);
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.GASWATCH_CHROME?{executablePath:process.env.GASWATCH_CHROME}:{})});
 try{
  for(const width of [390,1280]){
   const ctx=await browser.newContext({viewport:{width,height:850}});
   let revision=0;
   await ctx.route('**/api/lpg-live?*',route=>{
    const rows=structuredClone(mirror.brands).map(row=>({...row,current:true,last_verified_at:new Date().toISOString(),source:'Verified test source'}));
    if(revision){rows[0].price=1600;rows[2].price=1477}
    return route.fulfill({status:200,contentType:'application/json',
     body:JSON.stringify({ok:true,tank_kg:11,brands:rows})});
   });
   const page=await ctx.newPage();
   await page.goto('http://127.0.0.1:8765/',{waitUntil:'domcontentloaded',timeout:25000});
   await page.waitForFunction(()=>{
    const cards=[...document.querySelectorAll('#mxLpgRows .lpg-card')];
    const row=cards.find(x=>x.querySelector('.mx-lpg-copy strong')?.textContent?.includes('Regasco'));
    return row?.querySelector('.lpg-price')?.textContent.replace(/[^0-9]/g,'')==='1229';
   },null,{timeout:15000});
   const prices=await page.locator('#mxLpgRows .lpg-card').evaluateAll(cards=>cards.map(c=>({
     name:c.querySelector('.mx-lpg-copy strong')?.textContent?.trim(),
     price:Number(c.querySelector('.lpg-price')?.textContent?.replace(/[^0-9]/g,'')),
     current:c.dataset.current==='true'})));
   for(const row of mirror.brands){
    assert.equal(prices.find(p=>p.name===row.name)?.price,row.price,'Initial GasWatch card '+row.name);
   }
   assert.equal(await page.locator('#mxLpgBest').getAttribute('data-available'),'true');
   assert.match(await page.locator('#mxLpgBestMeta').innerText(),/^Regasco/);
   assert.equal(await page.locator('#mxLpgStatus').count(),0,'No checked/source badge');
   assert.equal(await page.locator('#mxLpgRows .mx-lpg-freshness').count(),0,'No reference/official badges');
   revision=1;
   await page.evaluate(()=>window.dispatchEvent(new Event('online')));
   await page.waitForFunction(()=>{
    const cards=[...document.querySelectorAll('#mxLpgRows .lpg-card')];
    const val=name=>Number(cards.find(c=>c.querySelector('.mx-lpg-copy strong')?.textContent?.trim()===name)
       ?.querySelector('.lpg-price')?.textContent?.replace(/[^0-9]/g,''));
    return val('Regasco')===1600&&val('Petron Gasul')===1477;
   },null,{timeout:14000});
   assert.match(await page.locator('#mxLpgBestMeta').innerText(),/^Solane/,'Lowest-price summary must change with updated rows');
   console.log('PASS',width,'all six current LPG rows; reconnect refresh updates numbers and lowest-price summary');
   await ctx.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
