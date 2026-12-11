// Scadenze trasversali: contratto con le funzioni REALI di app.html (nessun secondo motore), regole pure e cruscotto nel browser.
// Dati sintetici. Uso: node --test tests/scadenze.test.cjs   (UMTE_ROOT=<cartella dei .js>, UMTE_APP_HTML=<percorso app.html patchato>)
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {chromium}=require('playwright');
const roots=[process.env.UMTE_ROOT,path.join(__dirname,'..'),path.join(__dirname,'..','umte-manager')].filter(Boolean);
const root=roots.find(d=>fs.existsSync(path.join(d,'scadenze-regole.js')));
if(!root)throw new Error('scadenze-regole.js non trovato');
const R=require(path.join(root,'scadenze-regole.js'));
const appPath=[process.env.UMTE_APP_HTML,path.join(root,'app.html'),path.join(__dirname,'..','app.html')].filter(Boolean).find(p=>fs.existsSync(p));
const app=appPath?fs.readFileSync(appPath,'utf8'):null;

function extractFn(src,name){
 const i=src.indexOf('function '+name+'(');if(i<0)throw new Error('funzione non trovata: '+name);
 let depth=0,j=src.indexOf('{',i);const start=i;
 for(;j<src.length;j++){const c=src[j];if(c==='{')depth++;else if(c==='}'){depth--;if(depth===0)return src.slice(start,j+1);}}
 throw new Error('parentesi non bilanciate: '+name);
}
const realSources=()=>['parseDate','validityActivePrefixes','validityRequirementState','validityRequirementStates','validityRecordState','personValidityState','personValidityFilter','safetyState'].map(n=>extractFn(app,n)).join('\n');
function realEngine(asOfToday){
 const ctx=vm.createContext({});
 vm.runInContext(`var warningDays=180;var todayLocal='${asOfToday}';${realSources()}`,ctx);
 return {validityState:(v,a)=>ctx.validityRecordState(v,a),safetyState:(r,a)=>ctx.safetyState(r,a),validityPrefixes:v=>ctx.validityActivePrefixes(v),
  validityLabel:v=>'Abil '+v.code,safetyLabel:t=>'Sic '+t,warningDays:()=>180,_ctx:ctx};
}
const val=(code,e)=>{const o={code};for(const k of ['role','fitness','exercise','maintenance']){o[k+'Outcome']='OK';o[k+'Expiry']=e[k]||'2030-01-01';}return o;};
const ASOF='2026-12-08';
test('la verifica CUM copre solo i dati mancanti già esaminati', {skip:!app},()=>{
 const engine=realEngine(ASOF)._ctx;
 const reviewed={validities:[],validityReview:{missingRequirements:[]}};
 assert.equal(engine.personValidityState(reviewed),'verified');
 assert.equal(engine.personValidityFilter(reviewed,'missing'),false);
 assert.equal(engine.personValidityFilter(reviewed,'verified'),true);
 const ability={...val('A',{}),maintenanceExpiry:''};
 const person={validities:[ability],validityReview:{missingRequirements:['A|maintenance']}};
 assert.equal(engine.personValidityState(person),'verified');
 assert.equal(engine.validityRecordState(ability),'missing');
 assert.equal(engine.personValidityState({...person,validities:[{...ability,roleOutcome:'KO'}]}),'expired');
 assert.equal(engine.personValidityState({...person,validities:[{...ability,roleExpiry:'2026-12-01'}]}),'expired');
 assert.equal(engine.personValidityState({...person,validities:[{...ability,roleExpiry:'2027-01-01'}]}),'expiring');
 assert.equal(engine.personValidityState({...person,validities:[ability,{...val('B',{}),roleExpiry:''}]}),'missing');
});
const dataset=()=>({peopleRecords:[
 {id:'111111',displayName:'Persona Uno',nucleus:'A',active:true,validities:[val('V1',{role:'2026-12-01'}),val('V2',{role:'2027-01-15'}),val('V5',{})]},
 {id:'222222',displayName:'Persona Due',nucleus:'B',active:true,validities:[{code:'V3',roleOutcome:'KO',fitnessOutcome:'OK',fitnessExpiry:'2030-01-01',exerciseOutcome:'OK',exerciseExpiry:'2030-01-01',maintenanceOutcome:'OK',maintenanceExpiry:'2030-01-01'},val('V4',{}),{code:'VM',roleOutcome:'OK'}]},
 {id:'333333',displayName:'Persona Tre',nucleus:'A',active:false,validities:[val('VX',{role:'2020-01-01'})]}],
 safetyRecords:[
  {id:'S1',personId:'111111',type:'t1',issued:'2020-01-01',expiry:'2026-12-20'},
  {id:'S2',personId:'222222',type:'t2',issued:'2020-01-01',noExpiry:true},
  {id:'S3',personId:'222222',type:'t3'},
  {id:'S4',personId:'999999',type:'t1',issued:'2020-01-01',expiry:'2020-02-01'},
  {id:'S5',personId:'222222',type:'t4',issued:'2020-01-01',expiry:'2026-06-30'}]});

test('app.html espone il motore in sola lettura che delega alle funzioni esistenti',{skip:!app},()=>{
 const m=app.match(/window\.UMTEScadenzeMotore=Object\.freeze\(\{[^\n]*\}\);/);
 assert.ok(m,'UMTEScadenzeMotore non trovato (applicare la patch 08)');
 for(const k of ['validityRecordState(v,asOf)','safetyState(r,asOf)','validityActivePrefixes(v)','warningDays'])assert.ok(m[0].includes(k),k);
 assert.equal(/function\s+(validityState2|expiryEngine|scadenzeCalcolo)/.test(app),false);
});

test('contratto: i risultati coincidono con le funzioni reali di app.html',{skip:!app},()=>{
 const engine=realEngine(ASOF),res=R.collect({data:dataset(),engine,asOf:ASOF});
 const by=Object.fromEntries(res.items.map(i=>[i.id,i]));
 assert.equal(by['abil|111111|V1'].state,'expired');assert.equal(by['abil|111111|V1'].date,'2026-12-01');assert.equal(by['abil|111111|V1'].bucket,'scadute');
 assert.equal(by['abil|111111|V2'].state,'expiring');assert.equal(by['abil|111111|V2'].daysLeft,38);assert.equal(by['abil|111111|V2'].bucket,'60');
 assert.equal(by['abil|222222|V3'].state,'expired');assert.equal(by['abil|222222|V3'].date,'');
 assert.equal(by['abil|111111|V5'],undefined,'valida: assente');assert.equal(by['abil|222222|V4'],undefined);assert.equal(by['abil|222222|VM'],undefined,'dati mancanti: non è una scadenza');
 assert.equal(res.items.some(i=>i.personId==='333333'),false,'persona non attiva esclusa');
 assert.equal(by['sic|S1'].state,'expiring');assert.equal(by['sic|S1'].bucket,'15');assert.equal(by['sic|S5'].state,'expired');
 assert.equal(by['sic|S2'],undefined);assert.equal(by['sic|S4'],undefined,'persona sconosciuta esclusa');assert.equal(res.incompleteSafety,1);
 // confronto diretto con ogni funzione reale su tutti i record
 for(const p of dataset().peopleRecords)for(const v of p.validities||[]){
  const st=engine._ctx.validityRecordState(v,ASOF),it=by['abil|'+p.id+'|'+v.code];
  if(p.active===false)continue;
  if(st==='expired'||st==='expiring')assert.equal(it&&it.state,st,v.code);else assert.equal(it,undefined,v.code);
 }
 assert.equal(res.items[0].state,'expired','scadute per prime');
});

test('riepilogo, filtri e fasce',()=>{
 const stub={validityState:(v,a)=>v.__s,safetyState:(r,a)=>r.__s,validityLabel:v=>v.code,safetyLabel:t=>t};
 const d={peopleRecords:[{id:'1',displayName:'Anna',nucleus:'A',validities:[{code:'X1',__s:'expiring',roleExpiry:'2026-12-10'},{code:'X2',__s:'expiring',roleExpiry:'2027-02-20'},{code:'X3',__s:'expired',roleExpiry:'2026-01-01'}]},
  {id:'2',displayName:'Bruno',nucleus:'B',validities:[{code:'X4',__s:'expiring',roleExpiry:'2027-06-01'}]}],safetyRecords:[{id:'s',personId:'2',type:'T',__s:'expiring',expiry:'2026-12-20'}]};
 const r=R.collect({data:d,engine:stub,asOf:ASOF});
 const s=R.summarize(r.items);
 assert.equal(s.count,5);assert.equal(s.total.scadute,1);assert.equal(s.total['7'],1);assert.equal(s.total['15'],1);assert.equal(s.total['90'],1);assert.equal(s.total.oltre,1);
 assert.equal(s.byNucleus.A.scadute,1);assert.equal(s.byCategory.sicurezza['15'],1);
 assert.equal(R.filter(r.items,{nucleus:'B'}).length,2);assert.equal(R.filter(r.items,{category:'sicurezza'}).length,1);
 assert.equal(R.filter(r.items,{query:'bruno'}).length,2);assert.equal(R.filter(r.items,{bucket:'oltre'}).length,1);
});

test('input non validi, record nulli e date inesistenti non causano errori',()=>{
 const stub={validityState:()=>{throw new Error('x');},safetyState:()=>'expired',validityLabel:v=>v.code,safetyLabel:t=>t};
 assert.deepEqual(R.collect().items,[]);assert.deepEqual(R.collect({data:{},engine:stub,asOf:'2026-02-31'}).items,[]);
 const r=R.collect({data:{peopleRecords:[null,{id:'1',validities:[null,{code:'a'}]}],safetyRecords:[null,{id:'q',personId:'1',type:'t',expiry:'2026-02-31'}]},engine:stub,asOf:ASOF});
 assert.equal(r.items.length,1);assert.equal(r.items[0].date,'');assert.equal(r.items[0].daysLeft,null);
});

test('notifiche aggregate: livelli, testo, nomi limitati, id stabili',()=>{
 const stub={validityState:(v)=>v.__s,safetyState:()=>'incomplete',validityLabel:v=>v.code,safetyLabel:t=>t};
 const mk=(i,s,e)=>({id:String(i),displayName:'P'+i,nucleus:'A',validities:[{code:'c'+i,__s:s,roleExpiry:e}]});
 const d={peopleRecords:[mk(1,'expired','2026-01-01'),mk(2,'expired','2026-01-02'),mk(3,'expired','2026-01-03'),mk(4,'expired','2026-01-04'),mk(5,'expiring','2026-12-20'),mk(6,'expiring','2027-04-01')],safetyRecords:[{id:'a',personId:'1',type:'t'}]};
 const n=R.notifiche(R.collect({data:d,engine:stub,asOf:ASOF}),{asOf:ASOF});
 const by=Object.fromEntries(n.map(i=>[i.level+':'+i.category,i]));
 assert.equal(by['urgent:abilitazione'].title,'4 abilitazioni scadute o KO');assert.equal(by['urgent:abilitazione'].detail,'P1, P2, P3 e altri 1');
 assert.match(by['warn:abilitazione'].title,/^1 abilitazione in scadenza entro 30 giorni$/);assert.match(by['info:abilitazione'].title,/oltre 30 giorni/);
 assert.equal(by['warn:sicurezza'].title,'1 registrazione di sicurezza da completare');
 const again=R.notifiche(R.collect({data:d,engine:stub,asOf:ASOF}),{asOf:ASOF});assert.deepEqual(n.map(i=>i.id),again.map(i=>i.id));
 assert.equal(new Set(n.map(i=>i.id)).size,n.length);
});

test('CSV: separatore, virgolette e protezione da formule',()=>{
 const items=[{id:'a',category:'abilitazione',personName:'=HYPERLINK("http://x")',nucleus:'A;B',label:'Voce "x"',state:'expired',date:'2026-12-01',daysLeft:-7,bucket:'scadute'},
  {id:'b',category:'sicurezza',personName:'+cmd',nucleus:'A',label:'@x',state:'expiring',date:'',daysLeft:null,bucket:'oltre'}];
 const csv=R.toCsv(items).split('\r\n');
 assert.equal(csv[0],'Categoria;Persona;Nucleo;Voce;Stato;Scadenza;Giorni residui;Fascia');
 assert.ok(csv[1].includes('"\'=HYPERLINK(""http://x"")"'),csv[1]);assert.ok(csv[1].includes('"A;B"'));assert.ok(csv[2].includes(";'+cmd;")&&csv[2].includes(";'@x;"));
});

// ---- Browser: cruscotto e campanella con le funzioni reali di app.html ----
const rome=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const add=(d,n)=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10);};
const f=n=>path.join(root,n);
async function page(browser,{permissions,role='owner',safety=true,width=390}){
 const p=await browser.newPage({viewport:{width,height:800}});const errors=[];p.on('pageerror',e=>errors.push(String(e)));
 await p.setContent('<header class="topbar"><button id="userMenu">U</button></header><button data-view="competencies" id="goComp">Competenze</button>');
 const t=rome();
 const data={peopleRecords:[
  {id:'111111',displayName:'Persona <img src=x onerror="window.__xss=1">',nucleus:'A',active:true,validities:[val('V1',{role:add(t,-5)}),val('V2',{role:add(t,20)})]},
  {id:'222222',displayName:'=cmd|calc',nucleus:'B',active:true,validities:[val('V3',{role:add(t,120)})]}],
  safetyRecords:safety?[{id:'S1',personId:'111111',type:'t1',issued:'2020-01-01',expiry:add(t,5)}]:[]};
 await p.evaluate(({data,permissions,role})=>{window.__clicked=0;document.getElementById('goComp').addEventListener('click',()=>window.__clicked++);
  window.UMTE_SHARED={user:{id:'u-1',role,personId:'111111',permissions},data,revision:1};},{data,permissions,role});
 await p.addScriptTag({content:`let warningDays=180;const todayLocal='${t}';${realSources()};window.UMTEScadenzeMotore=Object.freeze({validityState:(v,a)=>validityRecordState(v,a),safetyState:(r,a)=>safetyState(r,a),validityPrefixes:v=>validityActivePrefixes(v),validityLabel:v=>v.code,safetyLabel:t=>'Sic '+t,warningDays:()=>warningDays});`});
 for(const n of ['centro-notifiche-regole.js','scadenze-regole.js','stato-autorizzato.js','cruscotto-scadenze-ui.js','centro-notifiche-ui.js'])await p.addScriptTag({path:f(n)});
 return {p,errors};
}
const withBrowser=async fn=>{const b=await chromium.launch({headless:true});try{await fn(b);}finally{await b.close();}};

for(const width of [390,1440])
 test('cruscotto '+width+'px: apertura dalla campanella, fasce, filtri, CSV, testo sicuro, nessuno scroll orizzontale',{skip:!app},()=>withBrowser(async b=>{
  const {p,errors}=await page(b,{permissions:['viewCompetencies'],width});
  await p.locator('#umteNotifBadge').waitFor({state:'visible'});
  await p.click('#umteNotifBtn');
  const panelText=await p.locator('#umteNotifPanel').innerText();
  assert.match(panelText,/1 abilitazione scaduta o KO/);assert.match(panelText,/qualifica di sicurezza in scadenza entro 30 giorni/);
  await p.click('#umteNotifScad');
  const dlg=p.locator('#umteScad');await dlg.waitFor({state:'visible'});
  assert.equal(await p.locator('#umteScad img').count(),0);assert.equal(await p.evaluate(()=>window.__xss),undefined);
  assert.match(await dlg.innerText(),/Persona <img src=x/);
  assert.equal((await p.locator('#umteScad [data-b="scadute"] b').innerText()).trim(),'1');
  assert.equal(await p.locator('#umteScad tbody tr').count(),4);
  await p.click('#umteScad [data-b="scadute"]');assert.equal(await p.locator('#umteScad tbody tr').count(),1);
  await p.click('#umteScad [data-b="scadute"]');
  await p.selectOption('#umteScad select[aria-label="Categoria"]','sicurezza');assert.equal(await p.locator('#umteScad tbody tr').count(),1);
  await p.selectOption('#umteScad select[aria-label="Categoria"]','');
  await p.fill('#umteScad input[type="search"]','cmd');assert.equal(await p.locator('#umteScad tbody tr').count(),1);
  await p.fill('#umteScad input[type="search"]','');
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'nessuno scroll orizzontale della pagina');
  const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#umteScadExport')]);
  const csv=fs.readFileSync(await dl.path(),'utf8');
  assert.ok(csv.startsWith('\ufeffCategoria;Persona;'));assert.ok(csv.includes(";'=cmd|calc;"),'formula neutralizzata');
  assert.match(dl.suggestedFilename(),/^scadenze-\d{4}-\d{2}-\d{2}\.csv$/);
  await p.keyboard.press('Escape');assert.equal(await dlg.isHidden(),true);
  assert.deepEqual(errors,[]);
 }));

test('ruolo senza permesso competenze: nessun cruscotto e nessun avviso di scadenza',{skip:!app},()=>withBrowser(async b=>{
 const {p,errors}=await page(b,{permissions:['viewShifts'],role:'preposto'});
 await p.click('#umteNotifBtn');
 assert.equal(await p.locator('#umteNotifScad').count(),0);
 assert.doesNotMatch(await p.locator('#umteNotifPanel').innerText(),/abilitazion|sicurezza/i);
 assert.equal(await p.evaluate(()=>window.UMTECruscottoScadenze.open()),false);assert.deepEqual(errors,[]);
}));

test('capo tecnico: i dati senza registrazioni di sicurezza (come filtrati dal server) mostrano solo abilitazioni',{skip:!app},()=>withBrowser(async b=>{
 const {p,errors}=await page(b,{permissions:['viewCompetencies'],role:'chief',safety:false});
 await p.click('#umteNotifBtn');await p.click('#umteNotifScad');
 assert.equal(await p.locator('#umteScad tbody tr').count(),3);
 assert.equal(await p.locator('#umteScad tbody td:has-text("Sicurezza")').count(),0);assert.deepEqual(errors,[]);
}));

test('dopo logout/clear lo stato è assente: il cruscotto non mostra dati',{skip:!app},()=>withBrowser(async b=>{
 const {p,errors}=await page(b,{permissions:['viewCompetencies']});
 await p.evaluate(()=>window.UMTECruscottoScadenze.open());
 await p.evaluate(()=>{window.UMTEAuthorizedState.clear();document.dispatchEvent(new CustomEvent('umte:data-changed'));});
 assert.equal(await p.evaluate(()=>window.UMTECruscottoScadenze.open()),false);
 assert.equal(await p.locator('#umteScadOverlay').isVisible(),false);
 assert.equal(await p.locator('#umteScad tbody').count(),0);assert.deepEqual(errors,[]);
}));