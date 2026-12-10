'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.env.MX_PLAYWRIGHT||'playwright');
const origin=process.env.MX_TEST_ORIGIN||'http://127.0.0.1:8765';
async function assertMobileControls(page,root,buttons,content){
 const layout=await page.locator(root).evaluate((el,{buttons,content})=>{
  const bounds=el.getBoundingClientRect();
  const controls=[...el.querySelectorAll(buttons)].map(n=>n.getBoundingClientRect());
  const text=[...el.querySelectorAll(content)].map(n=>n.getBoundingClientRect());
  const overlap=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
  return {count:controls.length,aligned:Math.abs(controls[0].top-controls[1].top)<1,
   contained:controls.every(b=>b.left>=bounds.left&&b.right<=bounds.right&&b.top>=bounds.top&&b.bottom<=bounds.bottom),
   clear:controls.every(b=>text.every(t=>!overlap(b,t))),
   touch:controls.every(b=>b.width>=44&&b.height>=44),overflow:document.documentElement.scrollWidth>innerWidth};
 },{buttons,content});
 assert.deepEqual(layout,{count:2,aligned:true,contained:true,clear:true,touch:true,overflow:false},root+' mobile controls overlap content or leave their card');
}

(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.MX_CHROMIUM?{executablePath:process.env.MX_CHROMIUM,args:['--no-sandbox']}:{})});
 const ts=Date.now()-60000;
 const stories=Array.from({length:12},(_,i)=>({headline:'Actor announces new film number '+(i+1),url:'https://mb.com.ph/article/'+i+'/entertainment/celebrities/film',source:'Manila Bulletin',category:'Celebrity',market:'PH',ts:ts-i*60000,published_at:new Date(ts-i*60000).toISOString(),summary:'The latest from the film industry.',image:origin+'/assets/mx-logo-news.webp'}));
 const news=stories.slice(0,3).map((x,i)=>({...x,headline:'Philippines national news headline '+(i+1),category:'Nation'}));
 news[1]={...news[1],image:'',headline:'Philippines national news headline 2: Trump says US will extend trade truce with China as negotiations continue'};
 stories[0].headline='Actor announces a new international film with a surprise cast reunion and a special premiere this season';
 const dirty={...stories[0],headline:'How much should rice farmers plant?',url:'https://mb.com.ph/article/123/opinion/rice-farmers'};
 try{
  for(const width of [320,390,500,760,1280]){
   const ctx=await browser.newContext({viewport:{width,height:900}});
   await ctx.addInitScript(({dirty})=>{
    localStorage.setItem('mxCelebrityV1',JSON.stringify({saved:Date.now(),items:[dirty],featured:[dirty]}));
    localStorage.setItem('mxCelebrityBuzzLatestPHV2',JSON.stringify({saved:Date.now(),items:[dirty]}));
    localStorage.setItem('mxNewsCacheV1',JSON.stringify({saved:Date.now(),data:{items:[],recent_by_category:{Celebrity:[dirty]},category_items:{Celebrity:[dirty]}}}));
   },{dirty});
   await ctx.route('**/api/**',async r=>{
    const path=new URL(r.request().url()).pathname;
    let data={ok:true,items:[],online:5,total:10,today:2,cyclone:{state:'clear',active:false},threat:{state:'clear'},flood:{state:'clear'}};
    if(path==='/api/news')data={ok:true,items:news,top_today:news,recent:news,category_items:{Nation:news},top_today_by_category:{Nation:news},recent_by_category:{Nation:news},checked_at:new Date().toISOString()};
    if(path==='/api/celebrities')data={ok:true,items:stories,featured:stories.slice(0,10),source_count:1,checked_at:new Date().toISOString()};
    await r.fulfill({contentType:'application/json',body:JSON.stringify(data)});
   });
   const page=await ctx.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.stack||e.message));
   await page.goto(origin+'/news.html',{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>document.querySelector('#heroTitle')?.textContent.includes('national news'));
   for(const name of ['Weather','Crime','Business','Transport','Politics','Sports','Health'])assert.equal(await page.locator('#categories [data-cat="'+name+'"]').count(),0,name+' category remains');
   assert.equal(await page.locator('.links a:has-text("Weather Now")').count(),1);
   const styles=await page.locator('.brand .logo').evaluate(el=>{const s=getComputedStyle(el),i=getComputedStyle(el.querySelector('img'));return [s.backgroundColor,s.borderTopWidth,s.boxShadow,i.mixBlendMode]});
   assert.deepEqual(styles,['rgba(0, 0, 0, 0)','0px','none','normal']);
   const logoMask=await page.locator('.brand .logo').evaluate(el=>{const p=getComputedStyle(el,'::before');return {mode:p.maskMode,source:p.maskImage,imageOpacity:getComputedStyle(el.querySelector('img')).opacity}});
   assert.equal(logoMask.mode,'luminance');assert.ok(logoMask.source.includes('mx-logo-news.webp'));assert.equal(logoMask.imageOpacity,'0');
   if(width<=760)await assertMobileControls(page,'#hero','.hero-nav','#heroContent .badges,#heroTitle,#heroSummary,#heroContent .meta,#heroCounter');
   const before=await page.locator('#heroTitle').innerText();
   await page.evaluate(()=>{window.mxDetachedNewsImage=document.querySelector('#heroBg img')});
   await page.locator('#heroNext').click();
   await page.evaluate(()=>{const img=window.mxDetachedNewsImage;if(img){img.remove();img.dispatchEvent(new Event('load'));}});
   assert.notEqual(await page.locator('#heroTitle').innerText(),before);
   if(width<=760)await assertMobileControls(page,'#hero','.hero-nav','#heroContent .badges,#heroTitle,#heroSummary,#heroContent .meta,#heroCounter');
   await page.locator('#heroPrev').focus();await page.keyboard.press('Enter');
   assert.equal(await page.locator('#heroTitle').innerText(),before);
   await page.screenshot({path:'/tmp/mxfuel-news-'+width+'.png',fullPage:false});
   await page.locator('[data-cat="Celebrity"]').click();
   await page.waitForSelector('.celeb-slide-arrow.next');
   if(width<=760)await assertMobileControls(page,'.celeb-slider','.celeb-slide-arrow','.celeb-copy .celeb-tag,.celeb-copy h2,.celeb-copy p,.celeb-caption,.celeb-slide-counter');
   assert.ok(!(await page.locator('#mxCelebrityStage').innerText()).includes('rice farmers'));
   const first=await page.locator('.celeb-slide-link h2').innerText();
   await page.locator('.celeb-slide-arrow.next').click();
   assert.notEqual(await page.locator('.celeb-slide-link h2').innerText(),first);
   await page.locator('.celeb-slide-arrow.prev').focus();await page.keyboard.press('Enter');
   assert.equal(await page.locator('.celeb-slide-link h2').innerText(),first);
   const box=await page.locator('.celeb-slide-arrow.next').boundingBox();assert.ok(box.width>=44&&box.height>=(width<=760?44:48));
   const control=await page.locator('.celeb-slide-arrow.next').evaluate(el=>{const s=getComputedStyle(el),p=getComputedStyle(el,'::before');return {radius:s.borderTopLeftRadius,display:s.display,top:p.top,bottom:p.bottom,left:p.left,right:p.right,border:p.borderTopWidth,icon:p.backgroundImage};});
   assert.equal(control.radius,width<=760?'12px':'14px');assert.equal(control.display,'block');assert.equal(control.top,'0px');assert.equal(control.bottom,'0px');assert.equal(control.left,'0px');assert.equal(control.right,'0px');assert.equal(control.border,'0px');assert.ok(control.icon.includes('svg'));
   await page.locator('.celeb-slide-arrow.prev').evaluate(el=>el.blur());await page.mouse.move(0,0);await page.waitForTimeout(300);
   await page.screenshot({path:'/tmp/mxfuel-celebrity-'+width+'.png',fullPage:false});
   await page.locator('[data-cat="All"]').click();assert.ok(await page.locator('main.main').isVisible());
   assert.deepEqual(errors,[]);console.log('PASS categories, identity, both sliders, keyboard and old cache',width);
   await ctx.close();
  }
  const ctx=await browser.newContext();
  await ctx.addInitScript(dirty=>{for(const key of ['mxCelebrityV1','mxCelebrityBuzzLatestPHV2'])localStorage.setItem(key,JSON.stringify({saved:Date.now(),items:[dirty],featured:[dirty]}));localStorage.setItem('mxNewsCacheV1',JSON.stringify({saved:Date.now(),data:{recent_by_category:{Celebrity:[dirty]}}}));},dirty);
  await ctx.route('**/api/**',r=>r.fulfill({status:503,contentType:'application/json',body:'{"ok":false}'}));
  const page=await ctx.newPage();await page.goto(origin+'/news.html',{waitUntil:'domcontentloaded'});await page.locator('[data-cat="Celebrity"]').click();
  await page.waitForTimeout(250);assert.ok(!(await page.locator('#mxCelebrityStage').innerText()).includes('rice farmers'));
  console.log('PASS offline does not resurrect unrelated cached headlines');await ctx.close();
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
