// Test del centro notifiche: regole pure (node) e interfaccia (Playwright/Chromium, 390 e 1440 px).
// Uso: node --test tests/centro-notifiche.test.cjs   (UMTE_ROOT=<cartella con i .js> se diversa)
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const cand=[process.env.UMTE_ROOT,path.join(__dirname,'..'),path.join(__dirname,'..','umte-manager')].filter(Boolean);
const root=cand.find(d=>fs.existsSync(path.join(d,'centro-notifiche-regole.js')));
if(!root)throw new Error('centro-notifiche-regole.js non trovato');
const rules=require(path.join(root,'centro-notifiche-regole.js'));
const today='2026-12-07';
const base={user:{personId:'111111',permissions:[]},today};

test('visita: solo del titolare, dal giorno prima, senza sede né motivo',()=>{
 const data={medicalAppointments:[
  {id:'a',personId:'111111',date:'2026-12-08',start:'08:00',end:'13:00',location:'SEDE-PRIVATA',reason:'MOTIVO'},
  {id:'b',personId:'222222',date:'2026-12-08',start:'09:00',end:'10:00'},
  {id:'c',personId:'111111',date:'2026-12-10',start:'09:00',end:'10:00'},
  {id:'d',personId:'111111',date:'2026-12-08',visibilityFrom:'2026-12-09',start:'09:00',end:'10:00'}]};
 const r=rules.build({...base,data});
 assert.equal(r.length,1);assert.equal(r[0].kind,'visita');assert.equal(r[0].level,'warn');
 assert.doesNotMatch(JSON.stringify(r),/SEDE-PRIVATA|MOTIVO/);assert.match(r[0].detail,/08\/12\/2026 · 08:00–13:00/);
});
test('visita di oggi è urgente e viene prima degli altri avvisi',()=>{
 const data={medicalAppointments:[{id:'a',personId:'111111',date:today,start:'08:00',end:'09:00'}],
  trainingEvents:[{id:'t',title:'Corso X',personIds:['111111'],startDate:'2026-12-09',endDate:'2026-12-09'}]};
 const r=rules.build({...base,data});assert.deepEqual(r.map(i=>i.kind),['visita','corso']);assert.equal(r[0].level,'urgent');
});
test('corsi: iscritto, in corso o entro 14 giorni; altri esclusi',()=>{
 const data={trainingEvents:[
  {id:'1',title:'In corso',personIds:['111111'],startDate:'2026-12-05',endDate:'2026-12-09'},
  {id:'2',title:'Lontano',personIds:['111111'],startDate:'2027-02-01',endDate:'2027-02-01'},
  {id:'3',title:'Altrui',personIds:['999999'],startDate:'2026-12-08',endDate:'2026-12-08'},
  {id:'4',title:'Passato',personIds:['111111'],startDate:'2026-11-01',endDate:'2026-11-02'}]};
 const r=rules.build({...base,data});assert.deepEqual(r.map(i=>i.title),['Corso: In corso']);
});
test('attività: prossimi due giorni, non bozze, non formazione, solo se assegnato',()=>{
 const data={activities:[
  {id:'1',title:'Ispezione',date:'2026-12-08',start:'08:30',end:'17:06',people:['111111'],status:'published'},
  {id:'2',title:'Bozza',date:'2026-12-08',people:['111111'],status:'draft'},
  {id:'3',title:'Formazione · X',type:'Formazione',date:'2026-12-08',people:['111111'],status:'published'},
  {id:'4',title:'Altrui',date:'2026-12-08',people:['222222']},
  {id:'5',title:'Tra una settimana',date:'2026-12-14',people:['111111'],status:'published'}]};
 assert.deepEqual(rules.build({...base,data}).map(i=>i.title),['Ispezione']);
});
test('ferie: esito proprio recente; approvazioni solo con permesso',()=>{
 const data={leaveRequests:[
  {id:'1',personId:'111111',status:'approved',approvedAt:'2026-12-06T09:00:00Z',from:'2026-12-20',to:'2026-12-27'},
  {id:'2',personId:'111111',status:'rejected',updatedAt:'2026-11-01T09:00:00Z'},
  {id:'3',personId:'333333',status:'approved',approvedAt:'2026-12-06T09:00:00Z'},
  {id:'4',personId:'333333',status:'submitted'},{id:'5',personId:'444444',status:'submitted'}]};
 const noRole=rules.build({...base,data});
 assert.deepEqual(noRole.map(i=>i.kind),['ferie']);
 const boss=rules.build({...base,data,canApprove:true});
 assert.ok(boss.some(i=>i.kind==='approvazioni'&&/2 richieste/.test(i.title)));
});
test('date di calendario inesistenti e record nulli sono ignorati',()=>{
 const data={medicalAppointments:[null,{id:'x',personId:'111111',date:'2026-02-31',start:'08:00',end:'09:00'},{id:'y',personId:'111111',date:'2026-12-31x'}],
  trainingEvents:[null,{id:'t',personIds:null,startDate:'2026-12-08',endDate:'2026-12-08'}],activities:[null,undefined,'x',5],leaveRequests:[null,{status:'submitted'}]};
 assert.deepEqual(rules.build({...base,data}),[]);
 assert.equal(rules._internal.isDate('2026-02-29'),false);assert.equal(rules._internal.isDate('2028-02-29'),true);
 const ok=rules.build({...base,data,canApprove:true});assert.equal(ok.length,1);assert.equal(ok[0].kind,'approvazioni');
});
test('identificativi stabili: stesso input, stessi id, nessun duplicato',()=>{
 const data={activities:[{id:'1',title:'A',date:'2026-12-08',people:['111111'],status:'published'},{id:'1',title:'A',date:'2026-12-08',people:['111111'],status:'published'}]};
 const a=rules.build({...base,data}),b=rules.build({...base,data});
 assert.equal(a.length,1);assert.deepEqual(a.map(i=>i.id),b.map(i=>i.id));
});
test('input non validi non generano errori né avvisi',()=>{
 assert.deepEqual(rules.build(),[]);assert.deepEqual(rules.build({user:{personId:'1'},today:'oggi'}),[]);
 const data={medicalAppointments:[{id:'x',personId:'111111',date:'31/12/2026'}],trainingEvents:[null].filter(Boolean),activities:'no'};
 assert.deepEqual(rules.build({...base,data}),[]);
});

const {chromium}=require('playwright');
async function setup(browser,width,data){
 const page=await browser.newPage({viewport:{width,height:800}});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.setContent('<header class="topbar"><button id="userMenu">Utente</button></header><button data-view="shifts" id="goShifts">Turni</button><button data-view="activities" id="goAct">Attività</button>');
 await page.evaluate(d=>{
  window.__clicked=0;for(const id of ['goShifts','goAct'])document.getElementById(id).addEventListener('click',()=>window.__clicked++);
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  window.UMTE_SHARED={user:{id:'u-111',personId:'111111',permissions:[]},data:JSON.parse(JSON.stringify(d).replaceAll('__TODAY__',today))};
 },data);
 await page.addScriptTag({path:path.join(root,'centro-notifiche-regole.js')});
 await page.evaluate(()=>{window.UMTEAuthorizedState={get:()=>window.UMTE_SHARED};});
 await page.addScriptTag({path:path.join(root,'centro-notifiche-ui.js')});
 return {page,errors};
}
const XSS='<img src=x onerror="window.__xss=1">';
for(const width of [390,1440]){
 test('UI '+width+'px: testo non interpretato come HTML, lettura individuale, nessuno scroll orizzontale',async()=>{
  const browser=await chromium.launch({headless:true});
  try{
   const {page,errors}=await setup(browser,width,{activities:[
    {id:'x',title:XSS,date:'__TODAY__',start:'08:00',end:'09:00',people:['111111'],status:'published'},
    {id:'y',title:'Seconda',date:'__TODAY__',people:['111111'],status:'published'}]});
   const badge=page.locator('#umteNotifBadge');await badge.waitFor({state:'visible'});
   assert.equal((await badge.innerText()).trim(),'2');
   await page.click('#umteNotifBtn');
   const panel=page.locator('#umteNotifPanel');await panel.waitFor({state:'visible'});
   assert.match(await panel.innerText(),/<img src=x/);
   assert.equal(await page.locator('#umteNotifPanel img').count(),0);
   assert.equal(await page.evaluate(()=>window.__xss),undefined);
   assert.equal((await badge.innerText()).trim(),'2','aprire il pannello non segna come letto');
   const box=await panel.boundingBox();assert.ok(box.x>=0&&box.x+box.width<=width+0.5,'pannello dentro lo schermo');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'nessuno scroll orizzontale');
   await page.locator('#umteNotifPanel li button').first().click();
   assert.equal(await page.evaluate(()=>window.__clicked),1);
   assert.equal(await panel.isHidden(),true);
   assert.equal((await badge.innerText()).trim(),'1','solo l\'avviso cliccato risulta letto');
   assert.deepEqual(errors,[]);
  }finally{await browser.close();}
 });
}
test('UI: "Segna tutte come lette" non nasconde gli avvisi urgenti',async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const {page,errors}=await setup(browser,390,{medicalAppointments:[{id:'v',personId:'111111',date:'__TODAY__',start:'08:00',end:'09:00'}],
   activities:[{id:'a',title:'Attività',date:'__TODAY__',people:['111111'],status:'published'}]});
  const badge=page.locator('#umteNotifBadge');await badge.waitFor({state:'visible'});
  assert.equal((await badge.innerText()).trim(),'2');
  await page.click('#umteNotifBtn');await page.click('#umteNotifReadAll');
  assert.equal((await badge.innerText()).trim(),'1','resta solo l\'urgente (visita di oggi)');
  assert.equal(await page.locator('#umteNotifReadAll').count(),0);
  await page.evaluate(()=>{window.UMTE_SHARED.data.medicalAppointments=[];window.UMTENotificheRefresh();});
  assert.equal(await badge.isHidden(),true,'risolta la condizione, l\'urgente scompare');
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});
test('UI: identità autorizzata e letture isolate al cambio utente',async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const {page,errors}=await setup(browser,390,{activities:[
   {id:'same',title:'Solo A',date:'__TODAY__',people:['111111'],status:'published'},
   {id:'same',title:'Solo B',date:'__TODAY__',people:['222222'],status:'published'}]});
  await page.evaluate(()=>{window.__snapshot=structuredClone(window.UMTE_SHARED);window.UMTEAuthorizedState.get=()=>window.__snapshot;window.UMTE_SHARED.user={id:'u-222',personId:'222222'};window.UMTENotificheRefresh();});
  await page.click('#umteNotifBtn');
  assert.match(await page.locator('#umteNotifPanel').innerText(),/Solo A/);
  assert.doesNotMatch(await page.locator('#umteNotifPanel').innerText(),/Solo B/);
  await page.click('#umteNotifReadAll');
  assert.equal(await page.locator('#umteNotifBadge').isHidden(),true);
  await page.evaluate(()=>{window.__snapshot.user={id:'u-222',personId:'222222'};window.UMTENotificheRefresh();});
  assert.match(await page.locator('#umteNotifPanel').innerText(),/Solo B/);
  assert.doesNotMatch(await page.locator('#umteNotifPanel').innerText(),/Solo A/);
  assert.equal(await page.locator('#umteNotifBadge').innerText(),'1');
  await page.evaluate(()=>{window.__snapshot=null;window.UMTENotificheRefresh();});
  assert.doesNotMatch(await page.locator('#umteNotifPanel').innerText(),/Solo A|Solo B/);
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});
