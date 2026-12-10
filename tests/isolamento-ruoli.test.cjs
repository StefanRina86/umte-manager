// Isolamento dei dati per ruolo, nucleo e utente: esegue le regole REALI della Edge Function (visibleState, applyPatch) con dati sintetici.
// Uso: node --test tests/isolamento-ruoli.test.cjs
//   UMTE_EDGE_TS=<index.ts da provare>  UMTE_EDGE_BASE=<index.ts originale, per il test di equivalenza>
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const defaultTs=path.join(__dirname,'..','supabase','functions','umte-manager-api','index.ts');
function load(file){
 const source=fs.readFileSync(file,'utf8');
 const start=source.indexOf('const sid='),end=source.indexOf('const expectedOrigin=',start);
 assert.ok(start>=0&&end>start,'regole di ruolo non trovate in '+file);
 const code=source.slice(start,end).replace(/^export /gm,'')+'\nmodule.exports={visibleState,visibleBaseline,applyPatch,permissions,teamScopedRoles};';
 const sandbox={module:{exports:{}},structuredClone,crypto,Intl,Date};
 vm.runInNewContext(code,sandbox,{filename:'role-rules'});
 const m=sandbox.module.exports,J=x=>JSON.parse(JSON.stringify(x));   // riporta i risultati nel realm del test (prototipi coerenti)
 return {...m,visibleState:(...a)=>J(m.visibleState(...a)),visibleBaseline:(...a)=>J(m.visibleBaseline(...a)),permissions:J(m.permissions)};
}
const E=load(process.env.UMTE_EDGE_TS||defaultTs);
const {visibleState,visibleBaseline,permissions}=E;
const ROLES=['owner','specialist','administrative','chief','preposto','viewer'];
const SCOPED=['chief','preposto','viewer'];

const fixture=()=>({
 peopleRecords:[
  {id:'CT1',displayName:'CT Arona',nucleus:'Arona',team:'1',qualification:'CT',active:true,validities:[{code:'V',roleOutcome:'OK'}],skills:['s'],cid:'CID-CT1',email:'ct1@example.invalid'},
  {id:'OP1',displayName:'Operatore Uno',nucleus:'Arona',team:'1',qualification:'OP',active:true,validities:[{code:'V',roleOutcome:'OK'}],skills:['s'],email:'op1@example.invalid'},
  {id:'OP2',displayName:'Operatore Due',nucleus:'Arona',team:'1',qualification:'OP',active:true,validities:[{code:'V',roleOutcome:'OK'}],skills:['s']},
  {id:'OP3',displayName:'Operatore Tre',nucleus:'Gallarate',team:'2',qualification:'OP',active:true,validities:[{code:'V',roleOutcome:'KO'}],skills:['s'],email:'op3@example.invalid'},
  {id:'CT2',displayName:'CT Gallarate',nucleus:'Gallarate',team:'2',qualification:'CT',active:true,validities:[],skills:[]}],
 activities:[{id:'A1',title:'Arona',nucleus:'Arona',team:'Squadra 1',people:['OP1','OP2'],status:'ready',odls:[],notes:'n1'},
  {id:'A2',title:'Gallarate',nucleus:'Gallarate',team:'Squadra 2',people:['OP3'],status:'ready',odls:[],notes:'n2'}],
 activityDiary:[{id:'D1',activityId:'A1',createdByUserId:'U-OP1'},{id:'D2',activityId:'A2',createdByUserId:'U-OP3'}],
 leaveRequests:[{id:'L1',personId:'OP1',status:'submitted'},{id:'L2',personId:'OP2',status:'submitted'},{id:'L3',personId:'OP3',status:'submitted'}],
 medicalAppointments:[{id:'M1',personId:'OP1',date:'2026-12-09',start:'08:00',end:'09:00',location:'SEDE1',reason:'MOTIVO1'},
  {id:'M2',personId:'OP2',date:'2026-12-09',start:'09:00',end:'10:00',location:'SEDE2',reason:'MOTIVO2'},
  {id:'M3',personId:'OP3',date:'2026-12-09',start:'10:00',end:'11:00',location:'SEDE3',reason:'MOTIVO3'}],
 trainingEvents:[{id:'E1',title:'Corso',date:'2026-12-10',personIds:['OP1','OP2','OP3']}],
 trainingCompletions:[{id:'TC1',personId:'OP3'}],courseCatalogOverrides:[{id:'CC'}],
 safetyRecords:[{id:'S1',personId:'OP1',type:'t'},{id:'S3',personId:'OP3',type:'t'}],
 auditLog:[{id:'L',detail:'DETTAGLIO-AUDIT'}],
 operationalRequests:[{id:'R1',createdByUserId:'U-OP1'},{id:'R2',createdByUserId:'U-OP3'}],
 maintenanceHistory:[{id:'MH'}],energyMaintenanceHistory:[{id:'EM'}],presenceImportHistory:[{id:'PI'}],
 competencies:[{id:'C1',personId:'OP1'},{id:'C3',personId:'OP3'}],variations:[{id:'V1',personId:'OP1'},{id:'V3',personId:'OP3'}],
 ruleConfig:{warningDays:180},odlCatalog:[{number:'ODL-1'}],locationCatalog:{a:1},activityPublications:{},shiftRules:[{id:'r'}]});
const user=(role,personId,uid)=>({role,user_id:uid||('U-'+personId),person_id:personId,name:'Prova',email:'prova@example.invalid'});
const ids=a=>(a||[]).map(x=>x.id);

test('ruoli con ambito di squadra: nessun dato riservato di gestione',()=>{
 for(const role of SCOPED){
  const v=visibleState(fixture(),user(role,role==='chief'?'CT1':'OP1'));
  for(const k of ['safetyRecords','auditLog','trainingCompletions','courseCatalogOverrides','presenceImportHistory','shiftRules','odlCatalog','energyMaintenanceHistory'])assert.deepEqual(v[k]||[],[],role+' '+k);
  assert.equal(v.maintenanceHistory,undefined,role);assert.deepEqual(v.ruleConfig||{},{},role);assert.deepEqual(v.locationCatalog||{},{},role);
 }
});

test('dati sanitari: solo i propri per i ruoli di squadra; senza permesso, mai sede e motivo',()=>{
 for(const role of ROLES){
  const v=visibleState(fixture(),user(role,'OP1'));
  const full=(permissions[role]||[]).includes('schedulePeopleEvents');
  if(SCOPED.includes(role))assert.deepEqual(ids(v.medicalAppointments),['M1'],role);
  if(!full)for(const a of v.medicalAppointments)assert.equal('location' in a||'reason' in a,false,role+' '+a.id);
  assert.match(JSON.stringify(visibleState(fixture(),user(role,'OP1')).medicalAppointments.filter(a=>a.id==='M1')),/M1/);
 }
 assert.ok(JSON.stringify(visibleState(fixture(),user('owner','OP1')).medicalAppointments).includes('MOTIVO3'),'il responsabile vede tutto');
});

test('ferie: solo le proprie per i ruoli di squadra',()=>{
 for(const role of SCOPED)assert.deepEqual(ids(visibleState(fixture(),user(role,'OP1')).leaveRequests),['L1'],role);
 assert.deepEqual(ids(visibleState(fixture(),user('chief','CT1')).leaveRequests),[],'il CT non vede le ferie di altri');
});

test('corsi: vede solo se partecipa e mai l\'elenco degli altri partecipanti',()=>{
 for(const role of SCOPED){
  const v=visibleState(fixture(),user(role,'OP1'));assert.deepEqual(v.trainingEvents.map(e=>e.personIds),[['OP1']],role);
  assert.deepEqual(visibleState(fixture(),user(role,'CT2')).trainingEvents,[],role+' non iscritto');
 }
});

test('anagrafica: validità e competenze di altri nuclei non esposte; contatti non esposti ai ruoli di squadra',()=>{
 const c=visibleState(fixture(),user('chief','CT1')),by=id=>c.peopleRecords.find(p=>p.id===id);
 assert.ok(by('OP1').validities,'CT vede le validità della propria squadra');
 assert.equal(by('OP3').validities,undefined,'non quelle di altri nuclei');assert.equal(by('OP3').skills,undefined);
 for(const role of SCOPED)for(const p of visibleState(fixture(),user(role,role==='chief'?'CT1':'OP1')).peopleRecords){
  assert.equal('email' in p||'cid' in p,false,role+' '+p.id);
 }
 const op=visibleState(fixture(),user('preposto','OP1'));
 assert.deepEqual(ids(op.peopleRecords).sort(),['CT1','OP1','OP2'],'il preposto vede solo la squadra');
 assert.equal(op.peopleRecords.some(p=>p.validities),false,'il preposto non vede validità');
});

test('attività e rapportini: il preposto vede solo le proprie; richieste operative solo le proprie',()=>{
 const p=visibleState(fixture(),user('preposto','OP1'));
 assert.deepEqual(ids(p.activities),['A1']);assert.deepEqual(ids(p.activityDiary),['D1']);
 for(const role of ROLES.filter(r=>r!=='owner'))assert.deepEqual(ids(visibleState(fixture(),user(role,'OP1')).operationalRequests),['R1'],role);
 assert.deepEqual(ids(visibleState(fixture(),user('owner','OP1')).operationalRequests),['R1','R2']);
});

test('riservatezza tra utenti dello stesso nucleo: OP1 non riceve dati propri di OP2',()=>{
 const v=visibleState(fixture(),user('preposto','OP1'));
 const text=JSON.stringify(v);
 for(const secret of ['SEDE2','MOTIVO2','MOTIVO3','SEDE3','DETTAGLIO-AUDIT','CID-CT1','op3@example.invalid','op1@example.invalid'])assert.equal(text.includes(secret),false,secret);
});

test('baseline per i ruoli di squadra: nessuna sicurezza né formazione',()=>{
 const baseline={meta:{},people:[{id:'OP1',cid:'x'},{id:'OP3'}],shiftPeople:[['OP1'],['OP3']],shifts:[[0,'M'],[1,'M']],safetyRecords:[{id:'s'}],trainingRecords:[{id:'t'}],secret:'x'};
 for(const role of SCOPED){const b=visibleBaseline(baseline,fixture(),user(role,role==='chief'?'CT1':'OP1'));
  assert.deepEqual(b.safetyRecords,[]);assert.deepEqual(b.trainingRecords,[]);assert.equal('secret' in b,false);}
});

test('i ruoli senza ambito di squadra restano completi (nessuna perdita di funzione)',()=>{
 for(const role of ['owner','specialist','administrative']){const v=visibleState(fixture(),user(role,'OP1'));
  assert.deepEqual(ids(v.peopleRecords).sort(),['CT1','CT2','OP1','OP2','OP3'],role);assert.equal(v.activities.length,2,role);assert.equal(v.safetyRecords.length,2,role);}
});

test('ruolo sconosciuto: nessun dato (valore predefinito restrittivo)',()=>{
 const v=visibleState(fixture(),user('ruolo-inventato','OP1'));
 assert.deepEqual(v.safetyRecords||[],[]);assert.deepEqual(v.auditLog||[],[]);assert.deepEqual(ids(v.medicalAppointments),['M1']);
 assert.equal(JSON.stringify(v).includes('MOTIVO3'),false);
});

test('equivalenza: per i sei ruoli validi l\'output coincide con la versione originale',{skip:!process.env.UMTE_EDGE_BASE},()=>{
 const base=load(process.env.UMTE_EDGE_BASE);
 for(const role of ROLES)for(const pid of ['CT1','OP1','OP3'])
  assert.deepEqual(visibleState(fixture(),user(role,pid)),base.visibleState(fixture(),user(role,pid)),role+' '+pid);
 const baseline={meta:{},people:[{id:'OP1'}],shiftPeople:[['OP1']],shifts:[[0,'M']],safetyRecords:[{id:'s'}],trainingRecords:[{id:'t'}]};
 for(const role of ROLES)assert.deepEqual(visibleBaseline(baseline,fixture(),user(role,'OP1')),base.visibleBaseline(baseline,fixture(),user(role,'OP1')),'baseline '+role);
});