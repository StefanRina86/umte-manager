(()=>{'use strict';
const shared=window.UMTE_SHARED;if(!shared?.user?.id)return;
const identity=JSON.stringify([shared.user.id,shared.user.role,shared.user.personId]);const same=u=>!!u&&JSON.stringify([u.id,u.role,u.personId])===identity;
let snapshot={revision:Number(shared.revision),data:structuredClone(shared.data),user:structuredClone(shared.user)},seq=0,timer=null,closed=false,minRevision=Number(shared.revision);
const get=()=>!closed&&same(window.UMTE_SHARED?.user)?snapshot:null;
async function refresh(retry=true){if(!get())return null;const token=++seq;try{const r=await fetch('/api/state',{cache:'no-store'});if(!r.ok){if(token===seq&&get()&&(r.status===401||r.status===403))clear();return null;}const next=await r.json();if(!get()||token!==seq||!same(next.user)||!Number.isSafeInteger(next.revision)||!next.data||typeof next.data!=='object'||Array.isArray(next.data))return null;if(next.revision<Math.max(snapshot.revision,minRevision)){if(retry&&next.revision<minRevision){await new Promise(r=>setTimeout(r,300));if(get()&&token===seq)return refresh(false);}return null;}snapshot={revision:next.revision,data:structuredClone(next.data),user:structuredClone(next.user)};document.dispatchEvent(new CustomEvent('umte:data-changed'));return snapshot;}catch{return null;}}
function scheduleRefresh(revision){if(!get())return;if(Number.isSafeInteger(revision))minRevision=Math.max(minRevision,revision);++seq;clearTimeout(timer);timer=setTimeout(()=>{timer=null;void refresh();},400);}
function clear(){closed=true;++seq;clearTimeout(timer);snapshot=null;document.dispatchEvent(new CustomEvent('umte:data-changed'));}
window.UMTEAuthorizedState={get,refresh,scheduleRefresh,clear};
})();