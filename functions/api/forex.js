const TTL=60;
const LAST_GOOD_TTL=2592000;
const CURRENCIES=["USD","EUR","GBP","JPY","AUD","CAD","SGD","HKD"];

const SOURCES={
 BDO:"https://www.bdo.com.ph/forex?wmode=full",
 BPI:"https://www.bpi.com.ph/personal/bank/forex/rates",
 RCBC:"https://www.rcbc.com/"
};
const BDO_RENDERED_FEED="https://raw.githubusercontent.com/mazenmix/windows-cleaner/mx-fuel-watch-web/data/bdo-forex.json";

// Last published snapshots are used only when the live parser cannot read
// a provider's current dynamic page. They are always labeled LAST VERIFIED.
const LAST_PUBLISHED={
 BDO:{
  updated:"September 23, 2026",
  rates:{
   USD:[62.2500,62.7500],EUR:[70.5500,72.2600],GBP:[81.8100,84.2000],JPY:[0.3869,0.4003],
   AUD:[43.4200,44.9500],CAD:[43.3300,44.8300],SGD:[47.8021,49.4540],HKD:[7.8549,8.0401]
  }
 }
};

function json(data,status=200,maxAge=TTL){
 return new Response(JSON.stringify(data),{status,headers:{
  "content-type":"application/json; charset=utf-8",
  "cache-control":"public, max-age="+maxAge+", s-maxage="+maxAge,
  "access-control-allow-origin":"*"
 }});
}

async function fetchText(url,timeout=7000){
 const c=new AbortController(),t=setTimeout(()=>c.abort(),timeout);
 try{
  const headers={
   "user-agent":"Mozilla/5.0 (compatible; MXForexWatch/2.0)",
   "accept":"text/plain,text/markdown,text/html,*/*",
   "cache-control":"no-cache, no-store",
   "pragma":"no-cache"
  };
  const r=await fetch(url,{
   headers,
   signal:c.signal,
   cf:{cacheTtl:0,cacheEverything:false}
  });
  if(!r.ok)throw new Error("HTTP "+r.status);
  return await r.text();
 }finally{clearTimeout(t)}
}

function withFreshParam(url){
 const u=new URL(url);
 u.searchParams.set("mx_fresh",String(Date.now()));
 return u.toString();
}

async function readableCandidates(url){
 const target=withFreshParam(url);
 const urls=["https://r.jina.ai/"+target,target];
 const results=await Promise.allSettled(urls.map(u=>fetchText(u,7000)));
 const out=results
  .filter(r=>r.status==="fulfilled"&&r.value&&r.value.length>300)
  .map(r=>r.value);
 if(!out.length)throw new Error("Source unavailable");
 return out;
}

function clean(s){
 return String(s||"").replace(/\u00a0/g," ").replace(/\s+/g," ").trim();
}

function num(v){
 const n=Number(String(v||"").replace(/[,₱PHP\s]/gi,""));
 return Number.isFinite(n)&&n>0&&n<100000?n:null;
}

function pair(buy,sell){
 const b=num(buy),s=num(sell);
 return b&&s&&s>=b?[b,s]:null;
}

function parseRates(text){
 const out={};
 const src=String(text||"");
 for(const code of CURRENCIES){
  const patterns=[
   new RegExp("\\("+code+"\\)[^|\\n]{0,100}\\|\\s*([0-9.,]+)\\s*\\|\\s*([0-9.,]+)","i"),
   new RegExp("(?:^|\\n)\\s*"+code+"(?:\\s*\\([^\\n|]*\\))?[^|\\n]{0,80}\\|\\s*([0-9.,]+)\\s*\\|\\s*([0-9.,]+)","im"),
   new RegExp(code+"[^\\n]{0,100}?buy(?:ing)?[^0-9]{0,24}([0-9.,]+)[^\\n]{0,100}?sell(?:ing)?[^0-9]{0,24}([0-9.,]+)","i"),
   new RegExp(code+"[^0-9\\n]{0,80}([0-9]+(?:\\.[0-9]+)?)[^0-9\\n]{1,40}([0-9]+(?:\\.[0-9]+)?)","i")
  ];
  for(const re of patterns){
   const m=src.match(re);
   if(!m)continue;
   const p=pair(m[1],m[2]);
   if(p){out[code]=p;break}
  }
 }
 return out;
}

function updatedLabel(text){
 const s=String(text||"");
 const patterns=[
  /Indicative Foreign Exchange Rate as of\s+([^\n]+)/i,
  /Updated as of\s+([^\n]+)/i,
  /As of\s+([0-9]{1,2}\/[0-9]{1,2}\/20\d{2}(?:\s+\d{1,2}:\d{2}\s*(?:AM|PM)?)?)/i,
  /As of\s+(\d{1,2}:\d{2}\s*(?:AM|PM),\s*[A-Z][a-z]+\s+\d{1,2},\s+20\d{2})/i,
  /As of\s+([A-Z][a-z]+\s+\d{1,2},\s+20\d{2}(?:[^\n]*)?)/i
 ];
 for(const re of patterns){
  const m=s.match(re);
  if(m)return clean(m[1]).slice(0,100);
 }
 return "Latest published rate";
}

function provider(name,type,source_url,rates,updated,status,source_note,fetched_at){
 return {
  name,
  type,
  source_url,
  rates:rates||{},
  updated:updated||"",
  status,
  source_note:source_note||"",
  fetched_at:fetched_at||""
 };
}

async function loadPublished(name,url,type="bank"){
 const candidates=await readableCandidates(url);
 let best=null;
 for(const t of candidates){
  const rates=parseRates(t);
  const count=Object.keys(rates).length;
  if(count>=2 && (!best || count>best.count))best={t,rates,count};
 }
 if(!best)throw new Error(name+" rates not parsed");
 return provider(
  name,
  type,
  url,
  best.rates,
  updatedLabel(best.t),
  "live",
  "Official published online rates",
  new Date().toISOString()
 );
}

function bpiText(v){return String(v||"").replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi," ").replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi," ").replace(/<[^>]*>/g," ").replace(/&(?:nbsp|#160|#xA0);/gi," ").replace(/&amp;/gi,"&").replace(/\s+/g," ").trim()}

function bpiDate(text){
 const m=bpiText(text).match(/\bas of\s+(\d{1,2}):(\d{2})\s*(AM|PM)\s*,?\s*([A-Z][a-z]+)\s+(\d{1,2}),?\s+(20\d{2})/i);
 if(!m)return null;
 const months=["january","february","march","april","may","june","july","august","september","october","november","december"];
 const month=months.indexOf(m[4].toLowerCase());
 const h=Number(m[1]),min=Number(m[2]),day=Number(m[5]),year=Number(m[6]);
 if(month<0||h<1||h>12||min>59||day<1||day>31)return null;
 const local=Date.UTC(year,month,day,h%12+(m[3].toUpperCase()==="PM"?12:0),min);
 if(new Date(local).getUTCMonth()!==month)return null;
 return {label:m[0].replace(/^as of\s+/i,""),ms:local-8*3600000};
}

function bpiRates(text){
 const rates={};
 const codes=["USD","EUR","GBP","JPY","AUD","CAD","SGD","HKD"];
 const rows=[];
 for(const m of String(text).matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){
  rows.push([...m[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(x=>bpiText(x[1])));
 }
 for(const line of String(text).split(/\r?\n/)){
  if(line.includes("|"))rows.push(line.trim().replace(/^\||\|$/g,"").split("|").map(x=>bpiText(x).replace(/\*\*/g,"")));
 }
 for(const row of rows){
  if(row.length!==3)continue;
  const code=row[0].match(/^\s*\(?([A-Z]{3})\)?(?:\s|$)/)?.[1];
  if(!codes.includes(code)||!/^\d[\d,]*(?:\.\d+)?$/.test(row[1])||!/^\d[\d,]*(?:\.\d+)?$/.test(row[2]))continue;
  const b=Number(row[1].replace(/,/g,"")),a=Number(row[2].replace(/,/g,""));
  if(b>0&&a>=b&&a/b<1.3&&a<100000)rates[code]=[b,a];
 }
 return rates;
}

function bpiFresh(date,now=Date.now()){
 return !!date&&date.ms<=now+15*60000&&now-date.ms<=4*86400000;
}

async function loadBPI(){
 const url=SOURCES.BPI;
 const endpoints=[url,"https://r.jina.ai/"+url,withFreshParam(url)];
 const candidates=await Promise.allSettled(endpoints.map(async endpoint=>{
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8500);
  try{
   const headers={
    "user-agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "accept":"text/html,text/plain,application/xhtml+xml,*/*",
    "accept-language":"en-PH,en;q=0.9",
    "cache-control":"no-cache, no-store",
    "pragma":"no-cache"
   };
   if(endpoint.startsWith("https://r.jina.ai/")){headers["X-No-Cache"]="true";headers["X-Return-Format"]="markdown";}
   const r=await fetch(endpoint,{headers,signal:controller.signal,cf:{cacheTtl:0,cacheEverything:false}});
   if(!r.ok)throw Error("BPI HTTP "+r.status);
   const text=await r.text(),date=bpiDate(text),rates=bpiRates(text);
   if(!bpiFresh(date)||!rates.USD||Object.keys(rates).length<5)throw Error("BPI rate table incomplete or stale");
   return {date,rates};
  }finally{clearTimeout(timer)}
 }));
 const valid=candidates.filter(r=>r.status==="fulfilled").map(r=>r.value).sort((a,b)=>b.date.ms-a.date.ms||Object.keys(b.rates).length-Object.keys(a.rates).length);
 if(!valid.length)throw Error("No fresh verified BPI table: "+candidates.map(r=>r.status==="rejected"?String(r.reason):"ok").join(" | "));
 const best=valid[0];
 return provider("BPI","bank",url,best.rates,best.date.label,"live","Official BPI published indicative rates (Philippine time).",new Date().toISOString());
}

async function loadBDORenderedFeed(){
 const url=BDO_RENDERED_FEED+"?ts="+Date.now();
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),5000);
 let r;
 try{
  r=await fetch(url,{
   headers:{"accept":"application/json","cache-control":"no-cache, no-store"},
   signal:ctrl.signal,
   cf:{cacheTtl:0,cacheEverything:false}
  });
 }finally{clearTimeout(timer)}
 if(!r.ok)throw new Error("BDO rendered feed HTTP "+r.status);
 const j=await r.json();
 if(!j||j.provider!=="BDO"||!j.rates||Object.keys(j.rates).length<5)throw new Error("BDO rendered feed invalid");
 const rates={};
 for(const code of CURRENCIES){
  const v=j.rates[code];
  if(Array.isArray(v)){
   const p=pair(v[0],v[1]);
   if(p)rates[code]=p;
  }
 }
 if(!rates.USD||Object.keys(rates).length<5)throw new Error("BDO rendered feed incomplete");
 return provider(
  "BDO",
  "bank",
  SOURCES.BDO,
  rates,
  j.updated||"Latest published BDO rate",
  "live",
  "Rendered directly from the official BDO forex page by the MX Fuel browser scraper.",
  j.fetched_at||new Date().toISOString()
 );
}

async function loadBDO(){
 // BDO is JavaScript-rendered. Use the browser-rendered official feed first
 // so the API never waits on a slow/non-rendered server fetch.
 try{return await loadBDORenderedFeed()}
 catch(first){
  try{return await loadPublished("BDO",SOURCES.BDO)}
  catch(second){throw new Error("BDO rendered feed + direct source failed: "+first+" | "+second)}
 }
}

function parseRCBCRates(text){
 const out={};
 const src=String(text||"");
 const wanted=["USD","EUR","JPY","HKD","SGD"];
 for(const code of wanted){
  const patterns=[
   new RegExp("(?:^|\\n)\\s*"+code+"\\s*\\|\\s*([0-9]+(?:\\.[0-9]+)?)\\s*\\|\\s*([0-9]+(?:\\.[0-9]+)?)","im"),
   new RegExp("(?:^|>)\\s*"+code+"\\s*(?:<[^>]+>\\s*)+([0-9]+(?:\\.[0-9]+)?)(?:\\s*<[^>]+>)+\\s*([0-9]+(?:\\.[0-9]+)?)","i")
  ];
  for(const re of patterns){
   const m=src.match(re);
   if(!m)continue;
   const p=pair(m[1],m[2]);
   if(p){out[code]=p;break}
  }
 }
 return out;
}

async function loadRCBC(){
 const candidates=await readableCandidates(SOURCES.RCBC);
 let best=null;
 for(const t of candidates){
  const rates=parseRCBCRates(t);
  const count=Object.keys(rates).length;
  if(count>=3 && (!best||count>best.count))best={t,rates,count};
 }
 if(!best)throw new Error("RCBC official FX table not parsed");
 return provider(
  "RCBC",
  "bank",
  SOURCES.RCBC,
  best.rates,
  updatedLabel(best.t),
  "live",
  "Official RCBC Foreign Exchange Rates table only",
  new Date().toISOString()
 );
}

async function loadAll(previous){
 const jobs=[
  ["BDO",SOURCES.BDO],
  ["BPI",SOURCES.BPI],
  ["RCBC",SOURCES.RCBC]
 ];
 const results=await Promise.allSettled([
  loadBDO(),
  loadBPI(),
  loadRCBC()
 ]);
 const providers=[];

 for(let i=0;i<results.length;i++){
  const [name,url]=jobs[i];
  const r=results[i];
  if(r.status==="fulfilled"){
   providers.push(r.value);
   continue;
  }

  const old=(previous||[]).find(x=>x.name===name&&Object.keys(x.rates||{}).length);
  if(name==="BPI"){
   const date=old&&bpiDate("As of "+old.updated);
   providers.push(provider(name,"bank",url,{},date?date.label:"","unavailable","BPI source could not be verified; old quotes are excluded from comparisons."));
  }else if(old){
   providers.push({
    ...old,
    status:"last_verified",
    source_url:url,
    source_note:"Official source temporarily unavailable — showing the last rate previously fetched from that official source."
   });
  }else if(LAST_PUBLISHED[name]){
   const snap=LAST_PUBLISHED[name];
   providers.push(provider(
    name,
    "bank",
    url,
    snap.rates,
    snap.updated,
    "last_verified",
    "Live source is temporarily unreadable — showing the latest published snapshot currently verified for this provider."
   ));
  }else{
   providers.push(provider(
    name,
    "bank",
    url,
    {},
    "",
    "unavailable",
    "Official online rate table could not be verified."
   ));
  }
 }

 return providers;
}

export async function onRequestGet(context){
 const u=new URL(context.request.url);
 const force=u.searchParams.get("force")==="1";
 const cache=caches.default;

 // V2 keys deliberately invalidate the old cache that contained seeded rates.
 const freshKey=new Request(u.origin+"/api/forex-cache-v4");
 const lkgKey=new Request(u.origin+"/api/forex-last-good-v4");

 if(!force){
  const hit=await cache.match(freshKey);
  if(hit)return hit;
 }

 let previous=[];
 try{
  let old=await cache.match(lkgKey);
  // Also recover the legacy last-good cache so rates that were already
  // displayed from provider sources do not disappear after a deployment.
  if(!old)old=await cache.match(new Request(u.origin+"/api/forex-last-good-v1"));
  if(old){
   const j=await old.clone().json();
   if(Array.isArray(j.providers))previous=j.providers;
  }
 }catch{}

 try{
  const providers=await loadAll(previous);
  const usable=providers.some(p=>Object.keys(p.rates||{}).length);
  if(!usable)throw new Error("No verified forex data available");

  const checkedAt=new Date().toISOString();
  const liveCount=providers.filter(p=>p.status==="live").length;
  const data={
   ok:true,
   currencies:CURRENCIES,
   checked_at:checkedAt,
   live_count:liveCount,
   providers,
   note:"Official live sources are preferred. If a source is temporarily unavailable, the last verified published rate is retained and labeled accordingly."
  };

  const out=json(data);
  const keep=json(data,200,LAST_GOOD_TTL);
  context.waitUntil(Promise.all([
   cache.put(freshKey,out.clone()),
   cache.put(lkgKey,keep.clone())
  ]));
  return out;

 }catch(e){
  if(previous.length){
   return json({
    ok:true,
    currencies:CURRENCIES,
    providers:previous.map(x=>x.name==="BPI"?{...x,rates:{},status:"unavailable",source_note:"BPI source unavailable; old quotes excluded."}:{...x,status:"last_verified"}),
    checked_at:new Date().toISOString(),
    live_count:0,
    note:"Official sources were checked but are temporarily unavailable — last genuinely fetched rates are retained.",
    error:String(e)
   },200,30);
  }

  return json({
   ok:false,
   currencies:CURRENCIES,
   providers:[],
   checked_at:new Date().toISOString(),
   live_count:0,
   note:"No live or previously verified rate is currently available.",
   error:String(e)
  },502,30);
 }
}
