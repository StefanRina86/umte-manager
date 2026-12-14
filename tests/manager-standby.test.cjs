const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const root=path.join(__dirname,'..');
const bootstrap=fs.readFileSync(path.join(root,'cloud-bootstrap.js'),'utf8');
const presence=require('../presenze-import-regole.js');

test('la reperibilita dei Quadri resta separata dal codice turno',()=>{
  for(const shift of ['G','RGLS','RISE']){
    const record=presence.baseRecord({personId:'Q1',date:'2026-12-13',actual:shift},shift,{shift,standby:true});
    assert.equal(record.effective,shift);
    assert.equal(record.standby,true);
    assert.equal(record.changed,false);
  }
});

test('il controllo e il badge REP sono disponibili solo per i tre Quadri indicati',()=>{
  assert.match(bootstrap,/id="variationStandby"/);
  assert.match(bootstrap,/\['stefano','rinaldi'\],\['luca','sacco'\],\['roberto','zaza'\]/);
  assert.match(bootstrap,/standby-day/);
  assert.match(bootstrap,/>REP<\/span>/);
  assert.match(bootstrap,/selected!==normalizedShiftCode\(base\?\.actual\|\|planned\)\|\|standby/);
});

test('una nuova importazione presenze conserva la reperibilita pianificata',()=>{
  const state={presenceImportVersion:'old',peopleRecords:[],variations:[{personId:'Q1',date:'2026-12-13',shift:'RISE',standby:true}],theoreticalRules:[],rotationJumps:[],safetyRecords:[],trainingEvents:[],medicalAppointments:[],leaveRequests:[],presenceImportHistory:[],auditLog:[],shiftRules:[]};
  const source={loadShifts:()=>[{personId:'Q1',date:'2026-12-13',planned:'RISE',actual:'RISE'}]};
  const meta={version:'new',from:'2026-12-01',to:'2026-12-31',peopleUpdates:[],records:1,sourceFile:'test.xlsx'};
  assert.equal(presence.apply(state,source,meta,'2026-12-14T08:00:00Z'),true);
  assert.equal(state.variations.length,1);
  assert.equal(state.variations[0].standby,true);
});
