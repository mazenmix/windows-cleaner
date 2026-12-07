(() => {
'use strict';
let promptEvent=null, installedThisSession=false, installedRelated=false, btn;
const standalone=()=>navigator.standalone===true||['standalone','fullscreen','minimal-ui','window-controls-overlay'].some(mode=>matchMedia('(display-mode: '+mode+')').matches);
const refresh=()=>{if(btn)btn.hidden=standalone()||installedThisSession||installedRelated;};
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();promptEvent=event;installedThisSession=false;installedRelated=false;refresh();});
window.addEventListener('appinstalled',()=>{promptEvent=null;installedThisSession=true;refresh();});
for(const mode of ['standalone','fullscreen','minimal-ui','window-controls-overlay']){const mq=matchMedia('(display-mode: '+mode+')');if(mq.addEventListener)mq.addEventListener('change',refresh);else if(mq.addListener)mq.addListener(refresh);}
const checkInstalled=async()=>{refresh();if(typeof navigator.getInstalledRelatedApps==='function'){try{const apps=await navigator.getInstalledRelatedApps();installedRelated=apps.some(app=>app.platform==='webapp'&&(app.id===location.origin+'/'||app.url===location.origin+'/site.webmanifest'));refresh();}catch{}}};
window.addEventListener('pageshow',checkInstalled);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkInstalled();});
function help(){
const ios=/iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const mac=/Mac/i.test(navigator.platform);
const instruction=ios?'Open Abangan Ninyo in Safari, tap Share, then Add to Home Screen and Add.':mac&&/Safari/i.test(navigator.userAgent)&&!/Chrome|Chromium|Edg/i.test(navigator.userAgent)?'In Safari, choose File → Add to Dock, then Add.':'Open your browser menu and choose Install app, Install Abangan Ninyo, or Add to Home screen if available.';
const dialog=document.createElement('dialog');dialog.className='mx-install-help';const heading=document.createElement('strong');heading.textContent='Install Abangan Ninyo';const p=document.createElement('p');p.textContent=instruction;const close=document.createElement('button');close.type='button';close.textContent='Close';close.addEventListener('click',()=>dialog.close());dialog.append(heading,p,close);dialog.addEventListener('close',()=>dialog.remove(),{once:true});document.body.append(dialog);if(typeof dialog.showModal==='function')dialog.showModal();else{dialog.remove();alert(instruction);}
}
function mount(){const visitors=document.getElementById('visitorStats');if(!visitors||document.getElementById('mxInstallNow'))return;btn=document.createElement('button');btn.type='button';btn.id='mxInstallNow';btn.className='mx-install-now';btn.textContent='Install now';btn.setAttribute('aria-label','Install Abangan Ninyo');btn.hidden=true;const estimated=visitors.querySelector('.visitor-estimated');visitors.insertBefore(btn,estimated||null);refresh();checkInstalled();btn.addEventListener('click',async()=>{if(standalone()||installedThisSession||installedRelated){refresh();return;}if(!promptEvent){help();return;}const event=promptEvent;promptEvent=null;try{await event.prompt();const choice=await event.userChoice;if(choice&&choice.outcome==='accepted'){installedThisSession=true;refresh();}}catch{help();}});}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
if('serviceWorker' in navigator)navigator.serviceWorker.register('/service-worker.js',{scope:'/'}).catch(()=>{});
})();