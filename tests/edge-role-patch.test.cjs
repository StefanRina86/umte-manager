const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

// Exercise the deployed Edge Function's actual role rules with synthetic records.
const source=fs.readFileSync(path.join(__dirname,'..','supabase','functions','umte-manager-api','index.ts'),'utf8');
const start=source.indexOf('const rules=(function');
const end=source.indexOf('const expectedOrigin=',start);
assert.ok(start>=0&&end>start,'role rules found in Edge Function');
const rules=source.slice(start,end).replace(/^export /gm,'')+'\nmodule.exports={visibleState,visibleBaseline,applyPatch,permissions};';
const sandbox={module:{exports:{}},structuredClone,crypto,Intl,Date};
vm.runInNewContext(rules,sandbox,{filename:'umte-manager-api/role-rules'});
const {visibleState,visibleBaseline,applyPatch,permissions}=sandbox.module.exports;

function fixture(){return {
 peopleRecords:[
  {id:'CT1',displayName:'CT prova',nucleus:'Arona',team:'1',active:true},
  {id:'OP1',displayName:'Operatore prova',nucleus:'Arona',team:'1',active:true},
  {id:'OP2',displayName:'Operatore collega',nucleus:'Arona',team:'1',active:true},
  {id:'OP3',displayName:'Altro nucleo',nucleus:'Gallarate',team:'2',active:true}
 ],activities:[
  {id:'A1',title:'Attività squadra',nucleus:'Arona',team:'Squadra 1',people:['OP1','OP2'],status:'ready',odls:[]},
  {id:'A2',title:'Altra attività',nucleus:'Gallarate',team:'Squadra 2',people:['OP3'],status:'ready',odls:[]}
 ],activityDiary:[],leaveRequests:[],competencies:[],operationalRequests:[],medicalAppointments:[],trainingEvents:[],trainingCompletions:[],courseCatalogOverrides:[],safetyRecords:[],auditLog:[]};}
const user=(role,id='T1',person_id='OP1')=>({role,user_id:id,person_id,name:'Profilo prova',email:'prova@example.invalid'});
test('le scadenze VI.ME. sono inviate soltanto al CUM',()=>{
 const data=fixture();
 data.medicalDeadlines=[{personId:'OP1',kind:'quota',due:'2027-01-19'}];
 for(const role of Object.keys(permissions)){
  const visible=visibleState(data,user(role));
  assert.equal(Object.hasOwn(visible,'medicalDeadlines'),role==='owner');
 }
});
test('il CT riceve sedi attive e ODL aperti del suo nucleo senza campi amministrativi',()=>{
 const data=fixture();
 const sites=[{code:'LO0001',nucleus:'Arona',label:'Sede A'},{code:'LO0002',nucleus:'Gallarate',label:'Sede B'},{code:'TR0003',nucleus:'Arona',active:false}];
 data.manualLocations=sites;
 data.odlCatalog=[
  {number:'1',nucleus:'Arona',technicalLocation:'LO0001',active:true,plannedCost:145},
  {number:'2',nucleus:'Gallarate',technicalLocation:'LO0002',active:true},
  {number:'3',nucleus:'Arona',technicalLocation:'LO0001',active:false}
 ];
 const chief=user('chief','C','CT1');
 const scoped=visibleState(data,chief);
 assert.equal(scoped.manualLocations.map(site=>site.code).join(','),'LO0001');
 assert.equal(scoped.odlCatalog.map(order=>order.number).join(','),'1');
 assert.equal(Object.hasOwn(scoped.odlCatalog[0],'plannedCost'),false);
 assert.equal(visibleBaseline({technicalLocations:sites},data,chief).technicalLocations.map(site=>site.code).join(','),'LO0001');
 assert.equal(visibleState(data,user('viewer')).odlCatalog.length,0);
 assert.equal(visibleState(data,user('owner')).odlCatalog.length,3);
 assert.equal(visibleState(data,user('chief','X','MISSING')).odlCatalog.length,0);
});
test('il flag IMAN conserva la certificazione precedente ed è modificabile dai profili di gestione',()=>{
 const data=fixture();
 const record={id:'C1',personId:'OP1',date:'2026-12-10',status:'imported',approvedAt:'2026-12-01',approvedBy:'Precedente'};
 data.competencies=[record];
 const payload={competencies:[{...record,imanRegistered:true}]};
 for(const role of ['owner','specialist','administrative']){
  const [saved]=applyPatch(data,structuredClone(payload),user(role)).competencies;
  assert.equal(saved.imanRegistered,true);
  assert.equal(saved.imanUpdatedBy,'Profilo prova');
  assert.ok(saved.imanUpdatedAt);
  assert.equal(saved.status,'imported');
  assert.equal(saved.approvedAt,record.approvedAt);
  assert.equal(saved.approvedBy,record.approvedBy);
 }
 for(const role of ['chief','preposto','viewer'])assert.throws(()=>applyPatch(data,payload,user(role)),/Aggiornamento IMAN non autorizzato/);
 const [edited]=applyPatch(data,{competencies:[{...record,imanRegistered:true,notes:'Correzione'}]},user('owner')).competencies;
 assert.equal(edited.status,'approved');
});
test('anagrafica rifiuta schede nulle e CID duplicati senza modificare i dati',()=>{
 const data=fixture(),u=user('owner');
 const original=JSON.stringify(data);
 assert.throws(()=>applyPatch(data,{peopleRecords:[...data.peopleRecords,null]},u),/Anagrafica personale non valida/);
 assert.throws(()=>applyPatch(data,{peopleRecords:[...data.peopleRecords,{...data.peopleRecords[0]}]},u),/Anagrafica personale non valida/);
 assert.equal(JSON.stringify(data),original);
});

for(const role of Object.keys(permissions))test('stato visibile e limiti '+role,()=>{
 const data=fixture(),u=user(role),visible=visibleState(data,u);
 assert.equal(Array.isArray(visible.activities),true);
 assert.equal(visible.activities.length,['preposto','viewer'].includes(role)?1:2);
 assert.equal(visible.operationalRequests.length,0);
 assert.throws(()=>applyPatch(data,{__forbidden_test__:true},u),/non autorizzata/);
});
test('preposto compila rapportino assegnato e non quello di altro nucleo',()=>{
 const data=fixture(),u=user('preposto');
 const entry={id:'D1',activityId:'A1',date:'2026-11-22',actualPeopleIds:['OP1','OP2'],materialsUsed:[],materialsRemoved:[]};
 const next=applyPatch(data,{activityDiary:[entry]},u);
 assert.equal(next.activityDiary.length,1);
 assert.equal(next.activityDiary[0].createdByUserId,u.user_id);
 assert.throws(()=>applyPatch(data,{activityDiary:[{...entry,activityId:'A2',id:'D2'}]},u),/non assegnata/);
});
for(const role of ['preposto','chief'])test(role+' aggiorna lo stato della propria attività senza rimuovere altre squadre',()=>{
 const data=fixture(),u=user(role,'T2',role==='chief'?'CT1':'OP1');
 const next=applyPatch(data,{activities:[{...data.activities[0],status:'done'}]},u);
 assert.equal(next.activities.length,2);
 assert.equal(next.activities.find(a=>a.id==='A2').status,'ready');
 if(role==='preposto')assert.throws(()=>applyPatch(data,{activities:[{...data.activities[0],title:'Alterata'}]},u),/Solo esito/);
 else assert.equal(applyPatch(data,{activities:[{...data.activities[0],title:'Alterata'}]},u).activities.find(a=>a.id==='A1').title,'Alterata');
});
test('amministrativo non può approvare ferie e specialista sì',()=>{
 const data=fixture(),r={id:'F1',personId:'OP1',from:'2026-12-01',to:'2026-12-02',status:'approved',approvedBy:'T3'};
 assert.throws(()=>applyPatch(data,{leaveRequests:[r]},user('administrative')),/riservata/);
 assert.equal(applyPatch(data,{leaveRequests:[r]},user('specialist')).leaveRequests.length,1);
});
test('viewer invia solo segnalazioni proprie e non può alterarle',()=>{
 const data=fixture(),u=user('viewer'),r={id:'R1',personId:'OP1',title:'Prova',status:'resolved',createdByUserId:'OTHER'};
 const next=applyPatch(data,{operationalRequests:[r]},u);
 assert.equal(next.operationalRequests[0].createdByUserId,u.user_id);
 assert.equal(next.operationalRequests[0].status,'new');
 assert.throws(()=>applyPatch(next,{operationalRequests:[{...next.operationalRequests[0],title:'Alterata'}]},u),/non sono modificabili/);
});
test('capo tecnico non può sovrascrivere pubblicazioni e cataloghi fuori squadra',()=>{
 const data=fixture(),u=user('chief','T2','CT1');
 data.activityPublications={'2026-11-16':{revision:2,by:'Responsabile'}};
 data.activityCatalog=[{key:'manutenzione|altro|gallarate',title:'Altro nucleo'}];
 data.odlCatalog=[{id:'ODL-1',name:'Altro nucleo'}];
 assert.equal(Object.keys(visibleState(data,u).activityPublications).length,0);
 assert.equal(Object.hasOwn(visibleState(data,u),'activityCatalog'),false);
 assert.throws(()=>applyPatch(data,{activityPublications:{'2026-11-16':{revision:1}}},u),/Revisione programma non valida/);
 assert.throws(()=>applyPatch(data,{activityCatalog:[]},u),/riservata/);
 assert.equal(data.activityPublications['2026-11-16'].revision,2);
});
test('capo tecnico crea, modifica ed elimina attività della propria squadra',()=>{
 const data=fixture(),u=user('chief','T2','CT1'),own=data.activities[0];
 const created={...own,id:'A3',title:'Nuova attività',date:'2026-11-17'};
 const next=applyPatch(data,{activities:[own,created]},u);
 assert.equal(next.activities.length,3);
 assert.equal(next.activities.find(a=>a.id==='A2').title,'Altra attività');
 const changed=applyPatch(next,{activities:[{...own,title:'Attività modificata'},created]},u);
 assert.equal(changed.activities.find(a=>a.id==='A1').title,'Attività modificata');
 const removed=applyPatch(changed,{activities:[changed.activities.find(a=>a.id==='A1')]},u);
 assert.equal(removed.activities.length,2);
 assert.equal(removed.activities.find(a=>a.id==='A2').title,'Altra attività');
});
test('capo tecnico non può creare o spostare attività fuori squadra',()=>{
 const data=fixture(),u=user('chief','T2','CT1'),own=data.activities[0],other=data.activities[1];
 assert.throws(()=>applyPatch(data,{activities:[own,{...other,id:'A3'}]},u),/fuori dal proprio nucleo/);
 assert.throws(()=>applyPatch(data,{activities:[{...own,nucleus:'Gallarate'}]},u),/fuori dal proprio nucleo/);
 assert.throws(()=>applyPatch(data,{activities:[{...own,people:['OP1','OP3']}]},u),/Supporto concordato/);
 assert.throws(()=>applyPatch(data,{activities:[{...own,roleAssignments:{preposto:'OP3'}}]},u),/Supporto concordato/);
 assert.throws(()=>applyPatch(data,{activities:[{...other,title:'Alterata'}]},u),/sola lettura/);
});
test('capo tecnico pubblica solo la propria settimana e conserva le pubblicazioni generali',()=>{
 const data=fixture(),u=user('chief','T2','CT1'),week='2026-11-16',key=week+'|Arona|1';
 data.activities[0].date='2026-11-16';data.activities[1].date='2026-11-16';
 data.activityPublications={[week]:{revision:4,by:'Responsabile'},'2026-11-09|Gallarate|2':{revision:2,by:'Altro CT'}};
 const activities=[{...data.activities[0],status:'published'}];
 const patch={activities,activityPublications:{[key]:{at:'2026-11-22T12:00:00Z',by:'Falso',revision:1}}};
 const next=applyPatch(data,patch,u);
 assert.equal(next.activities.find(a=>a.id==='A1').status,'published');
 assert.equal(next.activities.find(a=>a.id==='A2').status,'ready');
 assert.equal(next.activityPublications[week].revision,4);
 assert.equal(next.activityPublications['2026-11-09|Gallarate|2'].revision,2);
 assert.equal(next.activityPublications[key].by,u.name);
 assert.equal(visibleState(next,u).activityPublications[key].revision,1);
 assert.equal(Object.keys(visibleState(next,u).activityPublications).length,1);
 assert.throws(()=>applyPatch(data,{activities},u),/Pubblicazione della squadra richiesta/);
 assert.throws(()=>applyPatch(next,{activityPublications:{[key]:{revision:3}}},u),/Revisione programma non valida/);
 assert.throws(()=>applyPatch(data,{activityPublications:{'2026-11-16|Gallarate|2':{revision:1}}},u),/Revisione programma non valida/);
});
test('capo tecnico non elimina attività con un rapportino',()=>{
 const data=fixture(),u=user('chief','T2','CT1');data.activityDiary=[{id:'D1',activityId:'A1',createdByUserId:'OTHER'}];
 assert.throws(()=>applyPatch(data,{activities:[]},u),/rapportino protetta/);
});


test('Capo Tecnico vede da oggi la visita di domani assegnata al suo CID, non quella di altri',()=>{
 const data=fixture();
 data.medicalAppointments=[
  {id:'MED-ROSATI',personId:'OP1',date:'2026-11-24',start:'08:00',end:'13:00',visibilityFrom:'2026-11-23',location:'Riservato',reason:'Dati sanitari'},
  {id:'MED-ALTRO',personId:'OP2',date:'2026-11-24',start:'09:00',end:'11:00',location:'Riservato'}
 ];
 const chief=visibleState(data,user('chief'));
 assert.equal(chief.medicalAppointments.length,1);
 assert.equal(chief.medicalAppointments[0].id,'MED-ROSATI');
 assert.equal(chief.medicalAppointments[0].personId,'OP1');
 assert.equal(chief.medicalAppointments[0].date,'2026-11-24');
 assert.equal(chief.medicalAppointments[0].location,undefined);
 assert.equal(chief.medicalAppointments[0].reason,undefined);
 assert.equal(chief.medicalAppointments[0].visibilityFrom,'2026-11-23');
 assert.equal(visibleState(data,user('preposto')).medicalAppointments.length,1);
 assert.equal(visibleState(data,user('viewer','U2','OP2')).medicalAppointments[0].id,'MED-ALTRO');
 assert.equal(visibleState(data,user('administrative')).medicalAppointments.length,2);
});
test('Corso visibile a chi partecipa senza elenco di altri colleghi',()=>{
 const data=fixture();
 data.trainingEvents=[
  {id:'EV1',type:'course',title:'Formazione',startDate:'2026-11-24',endDate:'2026-11-24',personIds:['OP1','OP2']},
  {id:'EV2',type:'course',title:'Altro nucleo',startDate:'2026-11-24',endDate:'2026-11-24',personIds:['OP3']}
 ];
 const visible=visibleState(data,user('chief'));
 assert.equal(visible.trainingEvents.length,1);
 assert.equal(visible.trainingEvents[0].id,'EV1');
 assert.deepEqual(Array.from(visible.trainingEvents[0].personIds),['OP1']);
 assert.equal(visibleState(data,user('administrative')).trainingEvents.length,2);
});


test('CT consulta turni e competenze di altri nuclei ma può modificare solo i propri',()=>{
 const data=fixture(),chief=user('chief','T2','CT1');
 data.peopleRecords.push({id:'OP4',displayName:'Altro operatore Arona',nucleus:'Arona',team:'3',active:true});
 data.variations=[{id:'V1',personId:'OP1',date:'2026-11-24',shift:'M'},{id:'V2',personId:'OP3',date:'2026-11-24',shift:'P'}];
 data.competencies=[{id:'K1',personId:'OP2',date:'2026-11-24',allowances:{line:true}},{id:'K2',personId:'OP3',date:'2026-11-24',allowances:{line:true}}];
 const view=visibleState(data,chief);
 assert.equal(view.activities.length,2);
 assert.equal(view.peopleRecords.length,5);
 assert.equal(view.variations.length,2,'Turni di tutti i nuclei visibili');
 assert.equal(view.competencies.length,2,'Competenze degli altri nuclei visibili, sola lettura');
 const own=view.variations.find(v=>v.id==='V1'),other=view.variations.find(v=>v.id==='V2');
 const v=applyPatch(data,{variations:[{...own,shift:'N'},other,{id:'V3',personId:'OP4',date:'2026-11-25',shift:'M'}]},chief);
 assert.equal(v.variations.length,3,'Nessun duplicato da nucleo diverso');
 assert.equal(v.variations.find(r=>r.id==='V2').shift,'P');
 assert.equal(v.variations.find(r=>r.id==='V3').shift,'M');
 assert.throws(()=>applyPatch(data,{variations:[own,{...other,shift:'M'}]},chief),/sola lettura/);
 assert.throws(()=>applyPatch(data,{variations:[own]},chief),/Eliminazione di turno non consentita/);
 assert.throws(()=>applyPatch(data,{variations:[own,other,{id:'VX',personId:'OP3',date:'2026-11-25',shift:'M'}]},chief),/sola lettura/);
 const c=applyPatch(data,{competencies:[...view.competencies,{id:'K3',personId:'OP4',date:'2026-11-25',status:'draft',allowances:{overtime:true}}]},chief);
 assert.equal(c.competencies.find(r=>r.id==='K2').personId,'OP3');
 assert.throws(()=>applyPatch(data,{competencies:[{...view.competencies[0]},{...view.competencies[1],allowances:{line:false}}]},chief),/fuori dalla giurisdizione/);
 assert.throws(()=>applyPatch(data,{competencies:[...view.competencies,{id:'KX',personId:'OP3',date:'2026-11-25'}]},chief),/fuori dalla giurisdizione/);
});
test('Corso non iscrive lavoratore in congedo o malattia, ma ammette il riposo teorico RGLS',()=>{
 const data=fixture(),owner=user('owner');
 const course={id:'C1',startDate:'2026-11-27',endDate:'2026-11-27',start:'08:00',end:'16:36',personIds:['OP1']};
 data.leaveRequests=[{id:'L1',personId:'OP1',from:'2026-11-27',to:'2026-11-27',status:'approved'}];
 assert.throws(()=>applyPatch(data,{trainingEvents:[course]},owner),/congedo confermato/);
 data.leaveRequests=[];
 data.variations=[{id:'V1',personId:'OP1',date:'2026-11-27',shift:'MM'}];
 assert.throws(()=>applyPatch(data,{trainingEvents:[course]},owner),/assenza prevista/);
 data.variations=[{id:'V1',personId:'OP1',date:'2026-11-27',shift:'CR'}];
 assert.throws(()=>applyPatch(data,{trainingEvents:[course]},owner),/assenza prevista/);
 data.variations=[{id:'V1',personId:'OP1',date:'2026-11-27',shift:'RGLS'}];
 assert.equal(applyPatch(data,{trainingEvents:[course]},owner).trainingEvents.length,1);
});


test('corso MF e riposi spostati al weekend non generano né alterano competenze',()=>{
 const data=fixture(),owner=user('owner');
 const event={id:'C-REST',title:'Corso prova',startDate:'2026-11-27',endDate:'2026-11-30',start:'08:00',end:'16:36',
  personIds:['OP1'],weekendRests:true,dayShifts:['MF','RGLS','RISE','MF'].map((shiftCode,i)=>({
   personId:'OP1',date:'2026-11-'+(27+i),before:'RGLS',theoretical:'RGLS',shiftCode,weekendRest:i===1||i===2
  }))};
 data.competencies.push({id:'manual',personId:'OP1',date:'2026-11-30',allowances:{travel:true}});
 const before=JSON.stringify(data.competencies);
 const next=applyPatch(data,{trainingEvents:[event]},owner);
 assert.equal(next.trainingEvents[0].dayShifts.length,4);
 assert.equal(JSON.stringify(next.competencies),before);
 const edit=applyPatch(next,{trainingEvents:[{...event,title:'Corso modificato'}]},owner);
 assert.equal(JSON.stringify(edit.competencies),before);
});

test('turno lavorato M mantenuto su RGLS conserva il conteggio netto con pausa',()=>{
 const data=fixture(),owner=user('owner');
 const event={id:'C-RGLS-1',title:'Corso prova',startDate:'2026-11-27',endDate:'2026-11-27',start:'08:00',end:'16:36',
  personIds:['OP1'],dayShifts:[{personId:'OP1',date:'2026-11-27',before:'RGLS',theoretical:'RGLS',shiftCode:'M',keepShift:true}]};
 const next=applyPatch(data,{trainingEvents:[event]},owner);
 const record=next.competencies.find(x=>x.personId==='OP1'&&x.date==='2026-11-27');
 assert.ok(record,'Competenza straordinario generata');
 assert.equal(record.allowances.overtime,true);
 assert.equal(record.overtimeGrossMinutes,516);
 assert.equal(record.overtimeBreakMinutes,60);
 assert.equal(record.overtimeNetMinutes,456);
 assert.match(record.overtimeReason,/7h36/);
 assert.equal(record.overtimeStart,'08:00');
 assert.equal(record.overtimeEnd,'16:36');
 assert.equal(applyPatch(next,{trainingEvents:[event]},owner).competencies.filter(x=>x.personId==='OP1').length,1);
});
test('preposto apre TE-D non programmato solo nella propria squadra senza cancellare altre attività',()=>{
 const data=fixture(),u=user('preposto');
 const unplanned={id:'UNPL-TEST1',title:'Intervento reale non pianificato',date:'2026-11-23',start:'09:00',end:'12:00',
  nucleus:'Arona',team:'Squadra 1',location:'Stazione Arona',source:'TE-D non programmato',
  unplanned:true,people:['OP1','OP2'],roles:[],roleAssignments:{},odls:[],status:'ready'};
 const visible=visibleState(data,u).activities;
 const next=applyPatch(data,{activities:[...visible,unplanned]},u);
 assert.equal(next.activities.length,3);
 assert.equal(next.activities.find(x=>x.id==='A2').nucleus,'Gallarate');
 assert.equal(next.activities.find(x=>x.id==='UNPL-TEST1').unplanned,true);
 const entry={id:'D-UNPL1',activityId:'UNPL-TEST1',date:'2026-11-23',actualPeopleIds:['OP1','OP2'],materialsUsed:[],materialsRemoved:[]};
 assert.equal(applyPatch(next,{activityDiary:[entry]},u).activityDiary.length,1);
 assert.throws(()=>applyPatch(data,{activities:[...visible,{...unplanned,id:'UNPL-TEST2',people:['OP1','OP3']}]},u),/non autorizzata/);
 assert.throws(()=>applyPatch(data,{activities:[...visible,{...unplanned,id:'UNPL-TEST3',nucleus:'Gallarate'}]},u),/non autorizzata/);
});


test('baseline gestionale OPC 2026 con verifica 2027 visibile senza sovrascrivere le scadenze ufficiali',()=>{
 const data=fixture();data.opcExerciseBaseline={year:2026,fromYear:2027,planningExpiry:'31/12/2027',formalValidityUnchanged:true,items:[
  {personId:'OP1',code:'MI.OPC.OP - OPERATORE DI CANTIERE',planningStatus:'OK - baseline gestionale',evidenceStatus:'non verificata'},
  {personId:'OP3',code:'MI.OPC.QP.OP/GUIDA MDO',planningStatus:'OK - baseline gestionale',evidenceStatus:'non verificata'}]};
 data.peopleRecords[1].validities=[{code:'MI.OPC.OP - OPERATORE DI CANTIERE',roleExpiry:'2026-12-31',roleOutcome:'DA_VERIFICARE'}];
 const chief=visibleState(data,user('chief','T2','CT1'));
 assert.equal(chief.opcExerciseBaseline.items.length,2);
 assert.equal(chief.opcExerciseBaseline.planningExpiry,'31/12/2027');
 const operator=visibleState(data,user('preposto'));
 assert.equal(operator.opcExerciseBaseline.items.length,1);
 assert.equal(operator.opcExerciseBaseline.items[0].personId,'OP1');
 assert.equal(operator.peopleRecords[0].validities,undefined);
 assert.equal(data.peopleRecords[1].validities[0].roleExpiry,'2026-12-31');
 assert.equal(data.peopleRecords[1].validities[0].roleOutcome,'DA_VERIFICARE');
});


test('Specialista, amministrativo e CT certificano la propria competenza senza approvazione CUM',()=>{
 for(const role of ['specialist','administrative','chief']){
  const data=fixture(),u=user(role,'U-CERT',role==='chief'?'CT1':'OP1');
  data.competencies=[];
  const record={id:'C-CERT-'+role,personId:'OP1',personName:'Test',nucleus:'Arona',date:'2026-11-18',status:'updated',allowances:{call:true},callTime:'08:30',callStart:'09:00',callEnd:'10:00',createdBy:u.name};
  const out=applyPatch(data,{competencies:[record]},u);
  const saved=out.competencies.find(r=>r.id===record.id);
  assert.equal(saved.status,'approved');
  assert.ok(saved.approvedAt);
  assert.equal(saved.certifiedByRole,role);
  assert.ok(saved.approvedBy);
 }
});
test('CT assegna supporto esterno soltanto con referente concordato nelle note',()=>{
 const data=fixture(),u=user('chief','T2','CT1'),own=data.activities[0],other=data.activities[1];
 assert.throws(()=>applyPatch(data,{activities:[{...own,people:['OP1','OP3']},other]},u),/Supporto concordato/);
 const changed={...own,people:['OP1','OP3'],notes:'Supporto concordato con referente del nucleo Gallarate'};
 const out=applyPatch(data,{activities:[changed,other]},u);
 assert.ok(out.activities.find(a=>a.id===own.id).people.includes('OP3'));
 assert.equal(out.activities.find(a=>a.id===other.id).title,other.title);
});

test('amministrativo salva, modifica e rimuove un corso multi-nucleo senza privilegi ordinari di programmazione',()=>{
 const Client=require('../formazione-regole-energia.js');
 const data=fixture(),admin=user('administrative'),event={id:'COURSE-TEST',type:'course',title:'Prova',personIds:['OP1','OP3'],startDate:'2027-01-15',endDate:'2027-01-18',start:'08:30',end:'17:06',weekendRests:true};const draft=structuredClone(data);Client.syncActivities(draft,event,data.peopleRecords,'now','test');const patch={activities:draft.activities,trainingEvents:[event],variations:event.personIds.map(personId=>({personId,date:event.startDate,shift:'MF',sourceEventId:event.id,sourceEventType:'course'}))};const next=applyPatch(data,patch,admin);
 assert.equal(next.trainingEvents.length,1);
 assert.equal(next.variations.length,2);
 assert.equal(next.activities.length,data.activities.length+4);
 assert.equal(next.activities.some(a=>['2027-01-16','2027-01-17'].includes(a.date)),false);
 const edited={...event,title:'Titolo aggiornato',personIds:['OP1']};
 const local=structuredClone(next);
 Client.syncActivities(local,edited,data.peopleRecords,'now','test');
 const result=applyPatch(next,{trainingEvents:[edited],activities:local.activities},admin);
 assert.equal(result.activities.length,4);
 assert.equal(result.activities.at(-1).reference,edited.title);
 const removed=applyPatch(result,{trainingEvents:[],activities:data.activities},admin);
 assert.equal(removed.activities.length,2);
 const protectedState=structuredClone(result);
 protectedState.activityDiary=[{id:'D',activityId:result.activities.at(-1).id}];
 assert.throws(()=>applyPatch(protectedState,{trainingEvents:[],activities:data.activities},admin),/rapportino/);
 const unrelated=structuredClone(patch);
 unrelated.activities[0].title='Non consentito';
 assert.throws(()=>applyPatch(data,unrelated,admin),/solo lo stato/);
 const wrong=structuredClone(patch);
 wrong.activities.at(-1).people=['OP2'];
 assert.throws(()=>applyPatch(data,wrong,admin),/non coerente/);
 assert.throws(()=>applyPatch(data,{activities:draft.activities},admin),/Creazione attività/);
 const diary=structuredClone(data.activities);diary[0].status='done';
 assert.equal(applyPatch(data,{activities:diary},admin).activities[0].status,'done');
});
