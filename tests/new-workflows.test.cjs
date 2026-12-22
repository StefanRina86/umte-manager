const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const {chromium}=require('playwright');
const root=path.join(__dirname,'..');
const script=name=>path.join(root,name);
async function page(html,state,role='owner',personId='OP1'){
 const browser=await chromium.launch({headless:true,executablePath:process.env.UMTE_TEST_CHROMIUM});
 const p=await browser.newPage({viewport:{width:390,height:860}});
 p.setDefaultTimeout(6000);
 await p.setContent(html);
 await p.evaluate(({state,role,personId})=>{
  const people=state.peopleRecords||[];
  window.UMTE_SHARED={user:{name:'Utente test',id:'TEST-USER',role,personId,
   permissions:['schedulePeopleEvents','variation','competenceCreate','diaryEdit']},data:state};
  window.__count=0;
  window.UMTELeave={state,can:()=>true,user:()=>window.UMTE_SHARED.user,people:()=>people,
    record:(pid,date)=>({planned:pid==='OP1'?'RGLS':'M',effective:pid==='OP1'?'MF':'C'}),
    persist:()=>window.__count++,renderAll:()=>{},toast:()=>{}};
 },{state,role,personId});
 return {browser,p};
}
const people=[
 {id:'OP1',displayName:'Operatore Uno',name:'Uno',surname:'Operatore',nucleus:'Arona',team:'1',active:true},
 {id:'OP2',displayName:'Operatore Due',name:'Due',surname:'Operatore',nucleus:'Arona',team:'1',active:true},
 {id:'OP3',displayName:'Operatore Tre',name:'Tre',surname:'Operatore',nucleus:'Gallarate',team:'2',active:true}
];
test('Selettore corsi esclude congedo, CR e malattia e conserva disponibilita RGLS',async()=>{
 const html='<div id="courseDialog"><input id="courseStartDate" type="date" value="2026-11-27"><input id="courseEndDate" type="date" value="2026-11-27"><input id="courseNucleus"><input id="coursePersonSearch"><div id="coursePeoplePicker"><label><input type="checkbox" value="OP1">Uno</label><label><input type="checkbox" value="OP2">Due</label><label><input type="checkbox" value="OP3">Tre</label><label><input type="checkbox" value="OP4">Quattro</label></div></div>';
 const state={peopleRecords:people,leaveRequests:[{personId:'OP2',from:'2026-11-27',to:'2026-11-27',status:'approved'}],
  variations:[{personId:'OP3',date:'2026-11-27',shift:'CR'},{personId:'OP4',date:'2026-11-27',shift:'MM'}],trainingEvents:[],medicalAppointments:[]};
 const {browser,p}=await page(html,state);
 try{
  await p.addScriptTag({path:script('course-availability-ui.js')});
  await p.waitForFunction(()=>document.querySelectorAll('#coursePeoplePicker input:disabled').length===3);
  assert.equal(await p.locator('input[value="OP1"]').isDisabled(),false);
  assert.equal(await p.locator('input[value="OP2"]').isDisabled(),true);
  assert.equal(await p.locator('input[value="OP3"]').isDisabled(),true);
  assert.equal(await p.locator('input[value="OP4"]').isDisabled(),true);
  assert.match(await p.locator('#coursePeoplePicker').innerText(),/Non disponibile/);
 }finally{await browser.close();}
});
test('MF da corso su RGLS non precompila straordinario e orari',async()=>{
 const html='<form id="competenceForm"><select id="competencePerson"><option value="OP1">Uno</option></select><input id="competenceDate" value="2026-11-27"><input id="overtimeStart"><input id="overtimeEnd"><input id="overtimeReason"><label><input type="checkbox" data-allowance="overtime">Straordinario</label></form>';
 const {browser,p}=await page(html,{peopleRecords:people,variations:[],trainingEvents:[{startDate:'2026-11-27',endDate:'2026-11-27',start:'08:00',end:'16:36',personIds:['OP1']}],activities:[]});
 try{
  await p.addScriptTag({path:script('rgls-overtime-ui.js')});
  const calc=await p.evaluate(()=>window.UMTERGLSOvertime.calculate('08:00','16:36'));
  assert.deepEqual({gross:calc.grossMinutes,pause:calc.breakMinutes,net:calc.netMinutes}, {gross:516,pause:60,net:456});
  await p.locator('#competenceForm').evaluate(e=>e.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
  assert.equal(await p.locator('[data-allowance="overtime"]').isChecked(),false);
  for(const id of ['overtimeStart','overtimeEnd','overtimeReason'])assert.equal(await p.locator('#'+id).inputValue(),'');
  await p.evaluate(()=>{window.UMTELeave.record=()=>({planned:'RGLS',effective:'M'});window.UMTELeave.state.trainingEvents=[];window.UMTELeave.state.variations=[{personId:'OP1',date:'2026-11-27',shift:'M',actualStart:'08:00',actualEnd:'16:36'}];});
  await p.locator('#competenceForm').evaluate(e=>e.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
  assert.equal(await p.locator('[data-allowance="overtime"]').isChecked(),true);
  assert.equal(await p.locator('#overtimeStart').inputValue(),'08:00');
  assert.equal(await p.locator('#overtimeEnd').inputValue(),'16:36');
  assert.match(await p.locator('#overtimeReason').inputValue(),/7h36/);
 }finally{await browser.close();}
});
test('RGLS notturno 22:00-05:36 senza pausa pranzo',async()=>{
 const {browser,p}=await page('<div></div>',{peopleRecords:people,variations:[],activities:[]});
 try{
  await p.addScriptTag({path:script('rgls-overtime-ui.js')});
  const c=await p.evaluate(()=>window.UMTERGLSOvertime.calculate('22:00','05:36'));
  assert.equal(c.grossMinutes,456);
  assert.equal(c.breakMinutes,0);
  assert.equal(c.netMinutes,456);
 }finally{await browser.close();}
});
test('Cambio turno da RGLS a presenza M registra straordinario completo senza doppio inserimento',async()=>{
 const html='<form id="variationForm"><select id="variationPerson"><option value="OP1">Uno</option></select><input id="variationDate" value="2026-11-27"><select id="variationShift"><option value="M">M</option></select><input id="variationActualStart" value="08:00"><input id="variationActualEnd" value="16:36"></form>';
 const {browser,p}=await page(html,{peopleRecords:people,variations:[],competencies:[],trainingEvents:[]});
 try{
  await p.evaluate(()=>{
   document.getElementById('variationForm').addEventListener('submit',e=>{
    e.preventDefault();
    window.UMTELeave.state.variations=[{personId:'OP1',date:'2026-11-27',shift:'M',actualStart:'08:00',actualEnd:'16:36'}];
    window.UMTELeave.persist();
   });
  });
  await p.addScriptTag({path:script('rgls-overtime-ui.js')});
  await p.locator('#variationForm').evaluate(e=>e.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
  await p.waitForFunction(()=>window.UMTELeave.state.competencies?.length===1);
  const d=await p.evaluate(()=>({competencies:window.UMTELeave.state.competencies,saveCount:window.__count}));
  assert.equal(d.competencies[0].allowances.overtime,true);
  assert.equal(d.competencies[0].overtimeNetMinutes,456);
  assert.equal(d.competencies[0].overtimeBreakMinutes,60);
  assert.match(d.competencies[0].overtimeReason,/7h36/);
  assert.equal(d.saveCount,2);
 }finally{await browser.close();}
});
test('Amministrativo registra congedo C autorizzato nella giornata scelta',async()=>{
 const html='<section id="shifts"><div class="page-heading">Turni e presenze</div></section>';
 const {browser,p}=await page(html,{peopleRecords:people,variations:[],medicalAppointments:[],trainingEvents:[]},'administrative','OP1');
 try{
  await p.addScriptTag({path:script('congedo-operativo-ui.js')});
  await p.getByRole('button',{name:'Registra congedo (C)'}).click();
  const modal=p.locator('#umteDirectLeaveDialog');
  await modal.locator('select').selectOption('OP2');
  await modal.locator('input[type=date]').fill('2026-11-27');
  await modal.locator('input[type=text]').fill('Autorizzazione prova');
  p.on('dialog',dialog=>dialog.accept());
  await modal.getByRole('button',{name:'Registra C'}).click();
  const data=await p.evaluate(()=>({variations:window.UMTELeave.state.variations,saves:window.__count}));
  assert.equal(data.variations.length,1);
  assert.equal(data.variations[0].shift,'C');
  assert.equal(data.variations[0].personId,'OP2');
  assert.equal(data.saves,1);
 }finally{await browser.close();}
});
test('Preposto crea riferimento non programmato per TE-D del proprio nucleo',async()=>{
 const html='<section id="reports"><div class="page-heading">Rapportini</div></section><div id="activityBoard"></div>';
 const {browser,p}=await page(html,{peopleRecords:people,activities:[],activityDiary:[]},'preposto','OP1');
 try{
  await p.evaluate(()=>{window.__opened=[];document.querySelector('#activityBoard').addEventListener('click',e=>{if(e.target.dataset.openDiary)window.__opened.push(e.target.dataset.openDiary)})});
  await p.addScriptTag({path:script('rapportino-non-programmato-ui.js')});
  await p.getByRole('button',{name:'Nuovo TE-D senza attività'}).click();
  const modal=p.locator('dialog');
  await modal.locator('input[type=date]').fill('2026-11-23');
  await modal.locator('input[type=text]').nth(0).fill('Intervento non previsto');
  await modal.locator('input[type=text]').nth(1).fill('Arona');
  await modal.getByRole('button',{name:'Crea e apri TE-D'}).click();
  const data=await p.evaluate(()=>({activities:window.UMTELeave.state.activities,saves:window.__count,opened:window.__opened}));
  assert.equal(data.activities.length,1);
  assert.equal(data.activities[0].unplanned,true);
  assert.equal(data.activities[0].people.includes('OP1'),true);
  assert.equal(data.saves,1);
  assert.deepEqual(data.opened,[data.activities[0].id]);
 }finally{await browser.close();}
});
test('Programmazione collega sede, ODL aperti e anomalie TE-D per codice esatto',async()=>{
 const app=fs.readFileSync(script('app.html'),'utf8');
 const dialog=app.match(/<dialog id="activityDialog"[^>]*>[\s\S]*?<\/dialog>/)[0];
 const {browser,p}=await page(dialog,{});
 try{
  const section=(start,end)=>app.slice(app.indexOf(start),app.indexOf(end,app.indexOf(start)));
  const functions=[
   section('  function activitySelectedValues(','  function activityRoleData('),
   section('  function activityOdlRows(','  function normalizeTeam('),
   section('  function firstLevelCode(','  function activityShift('),
   section('  function normalizedSite(','  function rememberActivityCatalog('),
   section("  el('activityOdlChoice').addEventListener","  el('activityWeekPicker').addEventListener")
  ].join('\n');
  await p.addScriptTag({content:`
   const el=id=>document.getElementById(id),escapeHtml=value=>String(value);
   const toast=()=>{},updateActivityEvaluation=()=>{};
   const parseDate=value=>new Date(value+'T12:00:00Z'),fmtFull=new Intl.DateTimeFormat('it');
   const source={technicalLocations:[
    {code:'LO0001',label:'Località A',nucleus:'Arona'},
    {code:'TR0002',label:'Località A - B',nucleus:'Arona'},
    {code:'LO0003',label:'Località B',nucleus:'Gallarate'}
   ]};
   const state={manualLocations:[],odlCatalog:[
    {number:'11',technicalLocation:'LO0001',title:'Aperto'},
    {number:'12',technicalLocation:'LO0001',active:false},
    {number:'21',technicalLocation:'TR0002',title:'Altra sede'}
   ],activities:[
    {id:'A1',nucleus:'Arona',location:'Località A',title:'Visita origine'},
    {id:'A2',nucleus:'Arona',technicalLocation:'TR0002',location:'Località A',title:'Visita tratta'},
    {id:'A3',nucleus:'Arona',technicalLocation:'LO0001',location:'Località A',title:'Visita conclusa'}
   ],activityDiary:[
    {id:'D1',activityId:'A1',date:'2026-12-01',anomalies:'Anomalia località'},
    {id:'D2',activityId:'A2',date:'2026-12-01',anomalies:'Anomalia tratta'},
    {id:'D3',activityId:'A3',date:'2026-12-01',anomalies:'Chiusa',anomalyStatus:'closed'}
   ]};
   ${functions}
   el('activityHomeNucleus').add(new Option('Arona','Arona'));
   setActivityTechnicalLocations();
   el('activityTechnicalLocation').onchange=()=>{renderOdlSuggestions();renderActivityAnomalyCandidates([]);};
   el('activityDialog').showModal();
  `});
  const site=p.locator('#activityTechnicalLocation'),choice=p.locator('#activityOdlChoice');
  await p.evaluate(()=>{window.UMTE_ESSENTIAL=true;window.UMTEEssential={activeViews:['activities']};});
  await p.addScriptTag({path:script('essenziale-ui.js')});
  assert.equal(await choice.isVisible(),true,'gli ODL sono visibili anche in modalità essenziale');
  assert.deepEqual(await site.locator('option').allTextContents(),['Seleziona sede tecnica','LO0001 · Località A','TR0002 · Località A - B']);
  await site.selectOption('LO0001');
  assert.deepEqual(await choice.locator('option').allTextContents(),['Seleziona ODL','11 · Aperto']);
  const anomalies=p.locator('#activityAnomalyCandidates');
  assert.match(await anomalies.innerText(),/Anomalia località/);
  assert.doesNotMatch(await anomalies.innerText(),/Anomalia tratta|Chiusa/);
  await choice.selectOption('11');
  await p.locator('#pickActivityOdl').click();
  assert.equal(await p.locator('[data-odl="number"]').inputValue(),'11');
  assert.equal(await choice.isDisabled(),true);
  await site.selectOption('TR0002');
  assert.deepEqual(await choice.locator('option').allTextContents(),['Seleziona ODL','21 · Altra sede']);
  assert.match(await anomalies.innerText(),/Anomalia tratta/);
  assert.doesNotMatch(await anomalies.innerText(),/Anomalia località/);
 }finally{await browser.close();}
});
test('Mansione superiore si registra nel modulo Competenze e conserva l’esportazione',async()=>{
 const app=fs.readFileSync(script('app.html'),'utf8');
 const dialog=app.match(/<dialog id="competenceDialog"[^>]*>[\s\S]*?<\/dialog>/)[0];
 const html='<section id="competencies"><div class="page-heading"><div class="heading-actions"><button id="downloadOvertime">Scarica straordinari</button></div></div><div class="toolbar"></div></section>'+dialog;
 const state={peopleRecords:people,variations:[{personId:'OP2',date:'2026-11-27',shift:'C'}],leaveRequests:[],competencies:[]};
 const {browser,p}=await page(html,state);
 try{
  const readReplacement=app.slice(app.indexOf('  function populateSuperiorReplacement('),app.indexOf('  function openCompetenceEditor('));
  const submit=app.split('\n').find(line=>line.startsWith("  el('competenceForm').addEventListener('submit'"));
  await p.addScriptTag({content:`
    const el=id=>document.getElementById(id),api=window.UMTELeave,state=api.state,currentUser=api.user();
    const source={people:api.people()},personMap=new Map(source.people.map(person=>[person.id,person]));
    const comparePersonnelRows=(a,b)=>a.displayName.localeCompare(b.displayName);
    const normalizedShiftCode=value=>String(value||'').toUpperCase();
    const can=()=>true,persist=()=>api.persist(),renderAll=()=>{},toast=()=>{};
    const closeModals=()=>el('competenceDialog').close();
    const updateCompetenceSelection=()=>({superior:document.querySelector('[data-allowance="superior"]').checked});
    function upsertDailyCompetence(person,date,key,payload){
      const record={personId:person.id,date,allowances:payload.allowances,manualContribution:payload};
      state.competencies.push(record);return record;
    }
    ${readReplacement}
    ${submit}
    el('competencePerson').add(new Option('Operatore Uno','OP1'));
    el('competenceDate').value='2026-11-27';
    populateSuperiorReplacement();
    el('competenceDialog').showModal();
    el('superiorDetails').hidden=false;
  `});
  await p.locator('[data-allowance="superior"]').check();
  await p.locator('#superiorReplacementPerson').selectOption('OP2');
  await p.locator('#superiorActingRole').fill('Capo Tecnico');
  await p.locator('#superiorReplacementRole').fill('Capo Tecnico');
  await p.locator('#superiorMotive').selectOption('FERIE');
  await p.locator('#saveCompetence').click();
  const saved=await p.evaluate(()=>({records:window.UMTELeave.state.competencies,saves:window.__count}));
  assert.equal(saved.saves,1);
  assert.equal(saved.records[0].manualContribution.allowances.superior,true);
  assert.equal(saved.records[0].superiorReplacement.replacementCid,'OP2');
  assert.match(saved.records[0].manualContribution.superiorDetails,/Operatore Due/);
  await p.addScriptTag({path:script('mansioni-superiori-ui.js')});
  assert.equal(await p.getByRole('button',{name:'Mansioni superiori',exact:true}).count(),0);
  assert.equal(await p.getByRole('button',{name:'Scarica mansioni superiori',exact:true}).count(),1);
 }finally{await browser.close();}
});

test('Festivi del mese parte chiuso e mantiene i selezionati alla riapertura',async()=>{
 const {browser,p}=await page('<section id="shiftMonthlyPanel"><input id="monthPicker" value="2027-01"></section>',{peopleRecords:people,variations:[]});
 try{
  await p.addScriptTag({path:script('holiday-fe-planner.js')});
  const summary=p.locator('#umte-holiday-planner > summary'),box=p.locator('.umte-holiday-people input').first();
  assert.equal(await summary.isVisible(),true);
  assert.equal(await box.isVisible(),false);
  await summary.click();
  await box.check();
  await summary.click();
  assert.equal(await box.isVisible(),false);
  await summary.click();
  assert.equal(await box.isChecked(),true);
 }finally{await browser.close();}
});

test('Corso amministrativo: giornata singola e seconda edizione su più giorni in una sola conferma',async()=>{
 const app=fs.readFileSync(script('app.html'),'utf8'),boot=fs.readFileSync(script('cloud-bootstrap.js'),'utf8');
 const html=app.slice(app.indexOf('<form id="courseForm"'),app.indexOf('</form>',app.indexOf('<form id="courseForm"'))+7);
 const {browser,p}=await page(html,{peopleRecords:people,activities:[],variations:[]},'administrative');
 try{
  const install=boot.slice(boot.indexOf('function installCourseEditions()'),boot.indexOf('const courseSubmitStart='));
  const line=start=>app.split('\n').find(x=>x.trim().startsWith(start));
  const controls=line("el('courseNucleus').addEventListener");
  await p.addScriptTag({content:[
   "const el=id=>document.getElementById(id),source={people:window.UMTELeave.state.peopleRecords},personMap=new Map(source.people.map(p=>[p.id,p])),escapeHtml=String,comparePersonnelRows=()=>0,minutes=t=>+t.slice(0,2)*60 + +t.slice(3);",
   "let courseSelection=new Set(),courseTurnChoices={},state={trainingEvents:[]},currentUser={name:'Test'}; window.saves=0;window.confirm=()=>true;",
   "const can=()=>true,existingEventById=()=>null,personnelEventKey=(id,d)=>id+'|'+d,applyEventVariations=()=>{},adminAudit=()=>{},persist=()=>{window.saved=state.trainingEvents;window.saves++},closeModals=()=>{},renderAll=()=>{},toast=()=>{};",
   "const inclusiveDates=(a,b)=>{const dates=[];for(let x=Date.parse(a);x<=Date.parse(b);x+=86400000)dates.push(new Date(x).toISOString().slice(0,10));return dates};",
   "function updateCoursePreview(){updateCourseDuration();const d=courseDraft();return {days:d.personIds.flatMap(personId=>inclusiveDates(d.startDate,d.endDate).map(date=>({date,personId}))),proposals:[],warnings:[]}}",
   line('function courseDraft()'),line('function renderCoursePeoplePicker()'),line('function updateCourseDuration()'),controls,install,
   "el('courseTitle').value='Prova';renderCoursePeoplePicker();const editions=installCourseEditions();editions.reset(null);"
  ].join('\n')});
  assert.equal(await p.locator('#courseEndDate').isVisible(),false);
  await p.fill('#courseStartDate','2027-01-11');
  await p.locator('#coursePeoplePicker input[value=OP1]').check();
  await p.click('#addEdition');
  await p.click('#manyDayCourse');
  await p.fill('#courseStartDate','2027-01-11');
  await p.fill('#courseEndDate','2027-01-13');
  await p.locator('#coursePeoplePicker input[value=OP1]').check();
  await p.click('#courseForm button[type=submit]');
  assert.match(await p.textContent('#editionError'),/edizione 1/);
  assert.equal(await p.evaluate(()=>window.saves),0);
  await p.fill('#courseStartDate','2027-01-12');
  await p.locator('#coursePeoplePicker input[value=OP1]').uncheck();
  await p.locator('#coursePeoplePicker input[value=OP2]').check();
  await p.locator('#editionList button').first().click();
  assert.equal(await p.locator('#coursePeoplePicker input[value=OP1]').isChecked(),true);
  await p.click('#courseForm button[type=submit]');
  const [count,rows]=await p.evaluate(()=>[window.saves,window.saved]);
  assert.equal(count,1);
  assert.equal(rows.length,2);
  assert.notEqual(rows[0].id,rows[1].id);
  assert.deepEqual(rows.map(x=>[x.title,x.startDate,x.endDate,x.personIds]),[['Prova','2027-01-11','2027-01-11',['OP1']],['Prova','2027-01-12','2027-01-13',['OP2']]]);
 }finally{await browser.close();}
});
