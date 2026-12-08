// Test: dopo un salvataggio la campanella usa SOLO lo stato restituito dal server (cloud-runtime.js reale + moduli reali).
// Dati sintetici. Uso: node --test tests/stato-autorizzato.test.cjs   (UMTE_ROOT=<cartella con i .js> se diversa)
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const cand=[process.env.UMTE_ROOT,path.join(__dirname,'..'),path.join(__dirname,'..','umte-manager')].filter(Boolean);
const root=cand.find(d=>fs.existsSync(path.join(d,'stato-autorizzato.js')));
if(!root)throw new Error('stato-autorizzato.js non trovato');
const f=n=>path.join(root,n);
const runtime=fs.existsSync(f('cloud-runtime.js'))?f('cloud-runtime.js'):path.join(root,'..','cloud-runtime.js');

async function env(page,{role='owner',userId='u-111',personId='111111',saveMode='ok',retried=false,initial,server}){
 await page.route('https://synthetic.invalid/**',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="it"><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><header class="topbar"><button id="userMenu">U</button></header></body></html>'}));
 await page.goto('https://synthetic.invalid/');
 await page.evaluate(({role,userId,personId,saveMode,retried,initial,server})=>{
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const fix=o=>JSON.parse(JSON.stringify(o).replaceAll('__TODAY__',today));
  window.UMTE_SHARED={user:{id:userId,role,personId,permissions:[]},data:fix(initial),revision:1};
  window.__server=fix(server);window.__saves=[];window.__gets=0;window.__events=0;window.__getMode='ok';window.__saveMode=saveMode;window.__retried=retried;
  document.addEventListener('umte:data-changed',()=>window.__events++);
  window.UMTEConflict={saveWithSafeRetry:async({revision,patch,save})=>{
   const v=await save({revision,patch});
   if(!v.ok)throw Error(v.error);
   return {result:{revision:revision+1},retried:window.__retried};
  }};
  window.fetch=async(url,options={})=>{
   if(options.method==='POST'){
    window.__saves.push(JSON.parse(options.body));
    if(window.__saveMode==='network')throw new TypeError('Failed to fetch');
    if(window.__saveMode==='reject')return {ok:false,status:403,json:async()=>({error:'Rifiutato dal server'})};
    return {ok:true,status:200,json:async()=>({revision:2})};
   }
   window.__gets++;
   if(window.__getMode==='fail')return {ok:false,status:500,json:async()=>({error:'x'})};
   if(window.__getMode==='throw')throw new TypeError('Failed to fetch');
   if(window.__getMode==='slow'){await new Promise(r=>setTimeout(r,window.__getDelay||300));}
   return {ok:true,status:200,json:async()=>JSON.parse(JSON.stringify(window.__server))};
  };
 },{role,userId,personId,saveMode,retried,initial,server});
 await page.addScriptTag({path:runtime});
 await page.addScriptTag({path:f('centro-notifiche-regole.js')});
 await page.addScriptTag({path:f('stato-autorizzato.js')});
 await page.addScriptTag({path:f('centro-notifiche-ui.js')});
}
const edit=(page,key,value)=>page.evaluate(({key,value})=>{
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const d=JSON.parse(localStorage.getItem('umte-manager-v01'));d[key]=JSON.parse(JSON.stringify(value).replaceAll('__TODAY__',today));
 localStorage.setItem('umte-manager-v01',JSON.stringify(d));
},{key,value});
const open=async page=>{await page.click('#umteNotifBtn');await page.locator('#umteNotifPanel').waitFor({state:'visible'});return page.locator('#umteNotifPanel').innerText();};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const LOCAL=[{id:'L1',title:'LOCALE-NON-AUTORIZZATA',date:'__TODAY__',people:['111111'],status:'published'}];
const SERVER_ACT=[{id:'S1',title:'Attività dal server',date:'__TODAY__',people:['111111'],status:'published'}];
const mk=(over={})=>({initial:{activities:[],medicalAppointments:[],leaveRequests:[],trainingEvents:[]},
 server:{revision:2,user:{id:'u-111',role:'owner',personId:'111111'},data:{activities:SERVER_ACT,medicalAppointments:[],leaveRequests:[],trainingEvents:[]}},...over});
async function run(opts,fn){
 const browser=await chromium.launch({headless:true});
 try{const page=await browser.newPage({viewport:{width:390,height:800}});const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await env(page,opts);await fn(page);assert.deepEqual(errors,[]);}finally{await browser.close();}
}

test('salvataggio riuscito: rilettura dal server, evento emesso, campanella aggiornata solo con dati del server',()=>run(mk(),async page=>{
 await edit(page,'activities',LOCAL);
 await page.waitForFunction(()=>window.__events>=1,null,{timeout:4000});
 assert.equal(await page.evaluate(()=>window.__gets),1);
 const text=await open(page);
 assert.match(text,/Attività dal server/);assert.doesNotMatch(text,/LOCALE-NON-AUTORIZZATA/);
 assert.equal(await page.evaluate(()=>window.UMTEAuthorizedState.get().revision),2);
 assert.equal(await page.evaluate(()=>document.getElementById('sharedSaveStatus').textContent),'Salvato nell’archivio condiviso');
}));

test('conflitto di revisione con ripetizione: nessuna eccezione, stato dal server, richiesta di ricaricare',()=>run(mk({retried:true}),async page=>{
 await edit(page,'activities',LOCAL);
 await page.waitForFunction(()=>window.__events>=1,null,{timeout:4000});
 assert.equal(await page.evaluate(()=>document.body.dataset.sharedSaveNeedsReload),'1');
 assert.match(await open(page),/Attività dal server/);
}));

for(const mode of ['network','reject'])
 test('salvataggio non riuscito ('+mode+'): nessuna rilettura, nessun evento, stato invariato',()=>run(mk({saveMode:mode}),async page=>{
  await edit(page,'activities',LOCAL);await wait(1200);
  assert.equal(await page.evaluate(()=>window.__gets),0);assert.equal(await page.evaluate(()=>window.__events),0);
  assert.equal(await page.evaluate(()=>window.UMTEAuthorizedState.get().revision),1);
  const text=await open(page);assert.doesNotMatch(text,/LOCALE-NON-AUTORIZZATA|Attività dal server/);
 }));

for(const mode of ['fail','throw'])
 test('rilettura non riuscita ('+mode+'): il salvataggio resta riuscito e i successivi funzionano',()=>run(mk(),async page=>{
  await page.evaluate(m=>{window.__getMode=m;},mode);
  await edit(page,'activities',LOCAL);await wait(1200);
  assert.equal(await page.evaluate(()=>window.__events),0);
  assert.equal(await page.evaluate(()=>document.getElementById('sharedSaveStatus').textContent),'Salvato nell’archivio condiviso');
  assert.equal(await page.evaluate(()=>window.UMTEAuthorizedState.get().revision),1,'ultimo stato autorizzato noto');
  await edit(page,'activities',[...LOCAL,{id:'L2',title:'x',date:'__TODAY__',people:['111111'],status:'published'}]);await wait(300);
  assert.equal(await page.evaluate(()=>window.__saves.length),2,'salvataggio non bloccato');
 }));

test('utente con permessi limitati: solo la propria visita, senza dati di altri né sede',()=>run(mk({role:'preposto',
 initial:{activities:[],medicalAppointments:[],leaveRequests:[],trainingEvents:[]},
 server:{revision:2,user:{id:'u-111',role:'preposto',personId:'111111'},
  data:{activities:[],leaveRequests:[],trainingEvents:[],medicalAppointments:[{id:'m1',personId:'111111',date:'__TODAY__',start:'08:00',end:'09:00'}]}}}),async page=>{
 await page.evaluate(()=>{ // copia locale "troppo ricca" (cache di un profilo più ampio): non deve mai arrivare alla campanella
  const d=JSON.parse(localStorage.getItem('umte-manager-v01'));
  d.medicalAppointments=[{id:'m2',personId:'222222',date:new Date().toISOString().slice(0,10),start:'10:00',end:'11:00',location:'SEDE-ALTRUI'}];
  localStorage.setItem('umte-manager-v01',JSON.stringify(d));});
 await page.evaluate(()=>window.UMTEAuthorizedState.scheduleRefresh());
 await page.waitForFunction(()=>window.__events>=1,null,{timeout:4000});
 const text=await open(page);
 assert.match(text,/Visita sanitaria/);assert.doesNotMatch(text,/SEDE-ALTRUI|10:00/);
 assert.equal(await page.evaluate(()=>JSON.stringify(window.UMTEAuthorizedState.get().data).includes('SEDE-ALTRUI')),false);
}));

test('visualizzatore: nessuna scrittura, nessuna rilettura',()=>run(mk({role:'viewer'}),async page=>{
 await edit(page,'competencies',[{id:'C1'}]);await wait(1000);
 assert.equal(await page.evaluate(()=>window.__saves.length),0);assert.equal(await page.evaluate(()=>window.__gets),0);
}));

test('cambio utente: risposta di un altro utente ignorata; revisione più vecchia ignorata',()=>run(mk({
 server:{revision:2,user:{id:'u-ALTRO',role:'owner',personId:'999999'},data:{activities:SERVER_ACT}}}),async page=>{
 await edit(page,'activities',LOCAL);await wait(1200);
 assert.equal(await page.evaluate(()=>window.__events),0);
 assert.equal(await page.evaluate(()=>window.UMTEAuthorizedState.get().revision),1);
 await page.evaluate(()=>{window.__server.user.id='u-111';window.__server.revision=0;});   // stesso utente ma revisione più vecchia
 await page.evaluate(()=>window.UMTEAuthorizedState.refresh());
 assert.equal(await page.evaluate(()=>window.__events),0);
 await page.evaluate(()=>{window.UMTE_SHARED.user={id:'u-ALTRO',role:'owner'};});       // cambio utente a runtime
 assert.equal(await page.evaluate(()=>window.UMTEAuthorizedState.get()),null);
 assert.doesNotMatch(await open(page),/Attività dal server|LOCALE-NON-AUTORIZZATA/);
}));

test('logout: stato cancellato, nessuna rilettura successiva, campanella rimossa',()=>run(mk(),async page=>{
 await page.evaluate(()=>{window.UMTEAuthorizedState.clear();window.UMTENotificheClear();});
 assert.equal(await page.evaluate(()=>window.UMTEAuthorizedState.get()),null);
 await edit(page,'activities',LOCAL);await wait(1000);
 assert.equal(await page.evaluate(()=>window.__gets),0);
 assert.equal(await page.locator('#umteNotifBtn').count(),0);
}));

test('due salvataggi ravvicinati con risposte fuori ordine: vince la più recente',()=>run(mk(),async page=>{
 await page.evaluate(()=>{window.__getMode='slow';});
 await page.evaluate(async()=>{ // prima richiesta lenta con revisione 3, seconda veloce con revisione 4
  window.__server.revision=3;const a=window.UMTEAuthorizedState.refresh();window.__getDelay=10;
  const snap=window.__server;window.__server={...snap,revision:4,data:{...snap.data,activities:[{id:'S9',title:'Più recente',date:snap.data.activities[0].date,people:['111111'],status:'published'}]}};
  const b=window.UMTEAuthorizedState.refresh();await Promise.all([a,b]);});
 const st=await page.evaluate(()=>window.UMTEAuthorizedState.get());
 assert.equal(st.revision,4);
}));

test('notifiche: aggiornamento immediato (entro 2 s) dopo il salvataggio, senza riaprire la pagina',()=>run(mk(),async page=>{
 const t0=Date.now();await edit(page,'activities',LOCAL);
 await page.locator('#umteNotifBadge').waitFor({state:'visible',timeout:2500});
 assert.ok(Date.now()-t0<2500);
 assert.match(await open(page),/Attività dal server/);
}));