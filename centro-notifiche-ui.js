/* UMTE Manager - Centro notifiche: interfaccia (campanella nella barra superiore).
 * Solo lettura: elenca avvisi calcolati da UMTENotifiche sui dati già visibili al ruolo.
 * Testo inserito solo con textContent. Stato "letto" per singolo avviso, solo nel browser (localStorage, facoltativo).
 * Gli avvisi urgenti restano segnalati nel contatore finché la condizione esiste (non si "leggono" via).
 * Aggiornamento: ogni 60 s, al rientro nella scheda, all'apertura, e su richiesta con window.UMTENotificheRefresh()
 * o l'evento 'umte:data-changed' (da emettere dopo salvataggio/sincronizzazione). */
(()=>{
'use strict';
const rules=window.UMTENotifiche;
if(!window.UMTE_SHARED||!window.UMTE_SHARED.user||!rules||document.getElementById('umteNotifBtn'))return;
const romeToday=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
let storeKey='';
const syncIdentity=user=>{const next=user?.id?'umte-notifiche-lette:'+JSON.stringify([user.id,user.role,user.personId]):'';if(next!==storeKey){mem.clear();storeKey=next;}};
const hash=t=>{let x=2166136261;for(let i=0;i<t.length;i++){x^=t.charCodeAt(i);x=Math.imul(x,16777619);}return (x>>>0).toString(36);};
let timer=null,observer=null,closed=false;
const mem=new Set(); // copia in memoria: funziona anche se localStorage non è disponibile (navigazione privata, restrizioni)
const readSet=()=>{const out=new Set(mem);if(!storeKey)return out;try{const v=JSON.parse(localStorage.getItem(storeKey)||'[]');if(Array.isArray(v))v.forEach(x=>{if(typeof x==='string')out.add(x);});}catch{}return out;};
const saveSet=s=>{if(!storeKey)return;mem.clear();[...s].slice(-300).forEach(x=>mem.add(x));try{localStorage.setItem(storeKey,JSON.stringify([...s].slice(-300)));}catch{}};
const source=()=>{const a=window.UMTEAuthorizedState;if(a&&typeof a.get==='function'){const st=a.get();return st||null;}return null;};
const compute=()=>{try{const st=source();syncIdentity(st?.user);if(!st?.data||!st.user?.id)return [];const base=rules.build({data:st.data,user:st.user,today:romeToday(),
 canApprove:typeof window.UMTELeave?.can==='function'?!!window.UMTELeave.can('approve'):undefined});const c=window.UMTECruscottoScadenze,r=window.UMTEScadenze;const extra=c?.isAvailable()&&r? r.notifiche(c.compute(),{asOf:romeToday()}):[];return base.concat(extra).sort((a,b)=>({urgent:0,warn:1,info:2}[a.level]-{urgent:0,warn:1,info:2}[b.level])||String(a.date||'').localeCompare(String(b.date||''))||String(a.id).localeCompare(String(b.id)));}catch{return [];}};
const isNew=(it,read)=>it.level==='urgent'||!read.has(hash(it.id));

const style=document.createElement('style');
style.textContent=`
#umteNotifBtn{position:relative;min-width:44px;min-height:44px;border:1px solid var(--line,#cad9df);border-radius:12px;background:var(--white,#fff);color:var(--ink,#153a4b);font:inherit;font-size:19px;cursor:pointer;margin-left:auto}
#umteNotifBtn:focus-visible,#umteNotifPanel button:focus-visible{outline:3px solid var(--blue,#216786);outline-offset:2px}
#umteNotifBadge{position:absolute;top:-6px;right:-6px;min-width:20px;height:20px;padding:0 5px;border-radius:10px;background:var(--red,#b3261e);color:#fff;font-size:12px;font-weight:700;line-height:20px;text-align:center}
#umteNotifPanel{position:fixed;z-index:10000;top:calc(env(safe-area-inset-top,0px) + 62px);right:12px;width:min(380px,calc(100vw - 24px));max-height:min(70vh,560px);overflow:auto;background:var(--white,#fff);color:var(--ink,#153a4b);border:1px solid var(--line,#cad9df);border-radius:14px;box-shadow:var(--shadow,0 12px 32px rgba(0,0,0,.18));padding:8px}
#umteNotifPanel[hidden]{display:none!important} #umteNotifPanel:not([hidden]){display:block!important;visibility:visible!important;pointer-events:auto!important}
#umteNotifPanel h2{margin:6px 8px 8px;font-size:15px}
#umteNotifPanel ul{list-style:none;margin:0;padding:0}
#umteNotifPanel li button{display:block;width:100%;min-height:48px;text-align:left;background:transparent;border:0;border-left:4px solid var(--blue,#216786);border-radius:8px;padding:9px 10px;margin:2px 0;color:inherit;font:inherit;cursor:pointer}
#umteNotifPanel li[data-level="urgent"] button{border-left-color:var(--red,#b3261e)}
#umteNotifPanel li[data-level="warn"] button{border-left-color:var(--amber,#b17d22)}
#umteNotifPanel li[data-unread="true"] strong::before{content:"● ";font-size:.8em}
#umteNotifPanel li[data-unread="false"]{opacity:.7}
#umteNotifPanel small{display:block;opacity:.85}
#umteNotifPanel p{margin:10px 8px;opacity:.85}
#umteNotifReadAll{min-height:44px;border:1px solid var(--line,#cad9df);border-radius:10px;background:transparent;color:inherit;font:inherit;padding:0 12px;margin:6px 8px;cursor:pointer}
@media (max-width:600px){#umteNotifPanel{left:12px;right:12px;width:auto}}`;
document.head.append(style);

const btn=document.createElement('button');btn.id='umteNotifBtn';btn.type='button';
btn.setAttribute('aria-haspopup','dialog');btn.setAttribute('aria-expanded','false');btn.setAttribute('aria-controls','umteNotifPanel');
const bell=document.createElement('span');bell.setAttribute('aria-hidden','true');bell.textContent='🔔';
const badge=document.createElement('span');badge.id='umteNotifBadge';badge.hidden=true;
btn.append(bell,badge);
const panel=document.createElement('aside');panel.id='umteNotifPanel';panel.setAttribute('role','dialog');panel.setAttribute('aria-label','Notifiche');panel.hidden=true;

const levelLabel={urgent:'Urgente',warn:'Importante',info:'Informativa'};
function render(){
 if(closed)return;
 const items=compute(),read=readSet(),fresh=items.filter(i=>isNew(i,read)).length;
 const syncFailed=!!source()?.user?.id&&document.body.dataset.sharedSaveFailed==='1',syncReload=!!source()?.user?.id&&document.body.dataset.sharedSaveNeedsReload==='1';
 const count=fresh+Number(syncFailed||syncReload);badge.hidden=count===0;badge.textContent=count>9?'9+':String(count);
 btn.setAttribute('aria-label',count?`Notifiche: ${count} da leggere`:'Notifiche: nessuna novità');
 const wasFocus=panel.contains(document.activeElement);
 panel.replaceChildren();
 const h=document.createElement('h2');h.textContent='Notifiche';panel.append(h);const dismiss=document.createElement('button');dismiss.type='button';dismiss.textContent='Chiudi';dismiss.onclick=close;panel.append(dismiss);
 if(window.UMTECruscottoScadenze?.isAvailable()){const d=document.createElement('button');d.id='umteNotifScad';d.type='button';d.textContent='Apri cruscotto scadenze';d.onclick=()=>{close();window.UMTECruscottoScadenze.open();};panel.append(d);}
 if(syncFailed||syncReload){const p=document.createElement('p');p.setAttribute('role','status');p.textContent=syncFailed?'Modifiche non salvate. Conserva le modifiche dal messaggio di recupero.':'Aggiornamento dati necessario. Ricarica prima di effettuare nuove modifiche.';panel.append(p);const b=document.createElement('button');b.type='button';b.textContent='Mostra stato salvataggio';b.onclick=()=>{close();const t=document.getElementById('sharedSaveStatus');if(t){t.setAttribute('tabindex','-1');t.scrollIntoView({block:'center'});t.focus();}};panel.append(b);}
 if(!items.length&&(syncFailed||syncReload))return;
 if(!items.length){const p=document.createElement('p');p.textContent='Nessuna notifica per i prossimi giorni.';panel.append(p);return;}
 const ul=document.createElement('ul');
 for(const it of items){
  const li=document.createElement('li');li.dataset.level=it.level;li.dataset.unread=String(isNew(it,read));
  const b=document.createElement('button');b.type='button';
  const t=document.createElement('strong');t.textContent=it.title;
  const s=document.createElement('small');s.textContent=(levelLabel[it.level]||'')+(it.detail?' · '+it.detail:'');
  b.append(t,s);
  b.addEventListener('click',()=>{const r=readSet();r.add(hash(it.id));saveSet(r);close();render();
   const target=document.querySelector(`.nav-item[data-view="${CSS.escape(it.view||'')}"]`);if(target&&!target.hidden&&getComputedStyle(target).display!=='none'){target.click();requestAnimationFrame(()=>{if(window.UMTEOpenNotification?.(it))return;if(it.kind==='approvazioni'||it.kind==='ferie'){const p=document.getElementById('leavePanel');if(p&&!p.hidden){p.open=true;p.scrollIntoView({block:'start'});if(it.kind==='ferie'){const b=[...p.querySelectorAll('[data-open-leave]')].find(x=>String(x.dataset.openLeave)===String(it.recordId));b?.click();}}}});}});
  li.append(b);ul.append(li);
 }
 panel.append(ul);
 if(items.some(i=>i.level!=='urgent'&&!read.has(hash(i.id)))){
  const all=document.createElement('button');all.id='umteNotifReadAll';all.type='button';all.textContent='Segna tutte come lette';
  all.addEventListener('click',()=>{const r=readSet();compute().filter(i=>i.level!=='urgent').forEach(i=>r.add(hash(i.id)));saveSet(r);render();panel.querySelector('button')?.focus();});
  panel.append(all);
 }
 if(wasFocus&&!panel.contains(document.activeElement))panel.querySelector('button')?.focus();
}
function open(){render();panel.hidden=false;btn.setAttribute('aria-expanded','true');panel.querySelector('li button, button')?.focus();}
function close(){panel.hidden=true;btn.setAttribute('aria-expanded','false');}
btn.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();panel.hidden?open():close();});
const onKey=e=>{if(e.key==='Escape'&&!panel.hidden){close();btn.focus();}};document.addEventListener('keydown',onKey);
const onClick=e=>{if(!panel.hidden&&!panel.contains(e.target)&&!btn.contains(e.target))close();};document.addEventListener('click',onClick);
window.UMTENotificheRefresh=render;
window.UMTENotificheClear=()=>{closed=true;observer?.disconnect();clearInterval(timer);document.removeEventListener('keydown',onKey);document.removeEventListener('click',onClick);document.removeEventListener('umte:data-changed',render);document.removeEventListener('visibilitychange',onVisibility);mem.clear();panel.replaceChildren();panel.remove();btn.remove();style.remove();};
document.addEventListener('umte:data-changed',render);

function onVisibility(){if(!document.hidden)render();}
function mount(){
 const top=document.querySelector('header.topbar'),menu=document.getElementById('userMenu');
 if(closed||!top||btn.isConnected)return;
 if(menu)menu.insertAdjacentElement('beforebegin',btn);else top.append(btn);
 document.body.append(panel);render();
 observer=new MutationObserver(render);observer.observe(document.body,{attributes:true,attributeFilter:['data-shared-save-failed','data-shared-save-needs-reload']});
 timer=setInterval(render,60*1000);
 document.addEventListener('visibilitychange',onVisibility);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();