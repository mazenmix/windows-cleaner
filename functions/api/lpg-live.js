/* Official LPG snapshot. Source freshness is tracked separately for each brand. */
const NAMES=['Regasco','Solane','Petron Gasul','SL Gas','Phoenix LPG','Total Gas'];
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
export async function onRequestGet({request}){
 try{
 const response=await fetch(new URL('/data/gaswatch-lpg.json?ts='+Date.now(),request.url),{headers:{'cache-control':'no-cache'},cf:{cacheTtl:0,cacheEverything:false}});
 if(!response.ok)throw Error('Snapshot unavailable');
 const doc=await response.json();
 if(Number(doc.tank_kg)!==11||!Array.isArray(doc.lpg))throw Error('Invalid snapshot');
 const now=Date.now(),recent=ms=>Number.isFinite(ms)&&ms<=now&&now-ms<=48*3600000;
 const brands=NAMES.map(name=>{
 const raw=doc.lpg.find(x=>x.name===name)?.price;
 const amount=typeof raw==='number'&&Number.isFinite(raw)&&raw>=300&&raw<=10000?raw:null;
 const date=doc.last_verified_at_by_brand?.[name]||null;
 const last=Date.parse(date||'');
 const source=typeof doc.verified?.[name]==='string'?doc.verified[name]:null;
 const current=amount!==null&&!!source&&recent(last)&&recent(Date.parse(doc.checked_at||''));
 const alt=doc.published_fallbacks?.[name],altDate=Date.parse(alt?.published_at||'');
 const usable=!current&&typeof alt?.price==='number'&&Number.isFinite(alt.price)&&alt.price>=300&&alt.price<=10000&&Number.isFinite(altDate)&&altDate<=now;
 if(usable)return {name,price:alt.price,last_verified_at:alt.published_at,source:alt.source,source_url:alt.source_url,current:false,quality:'published-reference'};
 return {name,price:amount,last_verified_at:date,source:source||null,current,quality:amount===null?'unavailable':current?'current':recent(last)?'recent-reference':'old-reference'};
 });
 return reply({ok:true,provider:doc.provider,source_url:doc.source_url,tank_kg:11,source_updated_at:doc.checked_at||null,prices_are_estimates:true,brands,source_warnings:Array.isArray(doc.warnings)?doc.warnings:[]});
 }catch(e){return reply({ok:false,error:'Official LPG snapshot unavailable'},503)}
}
