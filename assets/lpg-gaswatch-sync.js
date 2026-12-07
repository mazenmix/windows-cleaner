(()=>{'use strict';
const grid=document.getElementById('mxLpgRows'),best=document.getElementById('mxLpgBest'),bestPrice=document.getElementById('mxLpgBestPrice'),bestMeta=document.getElementById('mxLpgBestMeta'),summary=document.getElementById('sumLpg'),summaryBrand=document.getElementById('sumLpgBrand'),status=document.getElementById('mxLpgStatus');
if(!grid||!best||!bestPrice||!bestMeta||!summary||!summaryBrand||!status)return;
const names=['Regasco','Solane','Petron Gasul','SL Gas','Phoenix LPG','Total Gas'],colors=['#65d9ad','#ff7884','#78bfff','#65d3c8','#ffbd77','#bca7ff'];
const fmt=v=>'₱'+new Intl.NumberFormat('en-PH',{maximumFractionDigits:2}).format(v);
const date=v=>{const d=new Date(v||'');return Number.isFinite(d.getTime())?new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Manila',month:'short',day:'numeric',year:'numeric'}).format(d):null};
let data=null,lowest=null,loading=false,checked=0,error=false,key='';
function set(n,v){if(n.textContent!==v)n.textContent=v}
function sync(){set(summary,lowest?fmt(lowest.price):'—');set(summaryBrand,lowest?lowest.name:'No recent source quote')}
function render(){const now=Date.now();const rows=(data?.brands||[]).filter(r=>names.includes(r.name)).map(r=>{const age=now-Date.parse(r.last_verified_at||'');const recent=Number.isFinite(age)&&age>=0&&age<=48*3600000;return {...r,current:!error&&r.current&&recent,quality:r.price===null?'unavailable':!error&&r.current&&recent?'current':recent?'recent-reference':'old-reference'}});
 rows.sort((a,b)=>Number(b.current)-Number(a.current)||(a.price??Infinity)-(b.price??Infinity));
 lowest=rows.find(r=>r.current&&r.price!==null)||null;sync();
 set(bestPrice,lowest?fmt(lowest.price):'—');set(bestMeta,lowest?lowest.name+' · '+(date(lowest.last_verified_at)||'Date unavailable'):'No recent source reading');best.dataset.available=String(!!lowest);
 set(status,error?'Source temporarily unavailable · saved readings are references':data?'Source checked '+(date(data.source_updated_at)||'date unavailable')+' · '+rows.filter(r=>r.current).length+' of '+names.length+' current source readings':'Checking LPG sources…');
 const next=JSON.stringify(rows);if(next===key)return;key=next;const frag=document.createDocumentFragment();
 for(const r of rows){const article=document.createElement('article');article.className='lpg-card mx-lpg-row';article.dataset.current=String(r.current);article.dataset.price=r.price===null?'':String(r.price);
 const nameWrap=document.createElement('div');nameWrap.className='mx-lpg-name';const dot=document.createElement('span');dot.className='mx-lpg-dot';dot.style.background=colors[names.indexOf(r.name)];const copy=document.createElement('div');copy.className='mx-lpg-copy';const title=document.createElement('strong');title.textContent=r.name;const meta=document.createElement('small');meta.className=r.current?'mx-lpg-current':'mx-lpg-reference';
 const stamp=date(r.last_verified_at);meta.textContent=r.current?(r.source||'Official source')+' · '+(stamp||'Date unavailable'):r.quality==='recent-reference'?'Last checked '+stamp+' · reference':r.quality==='unavailable'?'Price unavailable':stamp?'Old reference · '+stamp:'Old reference · date unknown';
 copy.append(title,meta);nameWrap.append(dot,copy);const p=document.createElement('div');p.className='lpg-price';p.textContent=r.price===null?'—':fmt(r.price);article.append(nameWrap,p);frag.append(article)}
 if(!rows.length){const empty=document.createElement('div');empty.className='mx-lpg-empty';empty.textContent=error?'LPG prices temporarily unavailable.':'Checking LPG prices…';frag.append(empty)}grid.replaceChildren(frag)}
 async function refresh(force=false){if(loading||(!force&&Date.now()-checked<300000))return;loading=true;try{const r=await fetch('/api/lpg-live?ts='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('source');const j=await r.json();if(!j.ok||!Array.isArray(j.brands)||j.tank_kg!==11)throw Error('invalid source');data=j;error=false}catch(e){error=true}finally{checked=Date.now();loading=false;render()}}
 new MutationObserver(sync).observe(summary,{childList:true,subtree:true,characterData:true});new MutationObserver(sync).observe(summaryBrand,{childList:true,subtree:true,characterData:true});
 sync();refresh(true);setInterval(()=>{if(!document.hidden)refresh()},300000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});window.addEventListener('online',()=>refresh(true));
})();