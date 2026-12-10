const {test}=require('node:test');const assert=require('node:assert/strict');const {build}=require('../centro-notifiche-regole.js');
const data={activities:[{id:'a',title:'Prova',people:['1']},{id:'b',people:['2']}],activityDiary:[{id:'r',activityId:'a',date:'2026-12-08',anomalies:'Difetto sintetico'},{id:'s',activityId:'b',date:'2026-12-08',anomalies:'Difetto sintetico'},{id:'t',activityId:'a',date:'2026-12-08',anomalies:'Nessuna anomalia rilevata'},{id:'u',activityId:'a',date:'2026-12-08',anomalies:'Difetto',anomalyStatus:'managed'}]};
const get=(role,permissions)=>build({data,user:{role,personId:'1',permissions},today:'2026-12-09'}).filter(x=>x.kind==='anomalia');
test('owner sees open anomalies only',()=>assert.equal(get('owner',['viewReports','diaryEdit']).length,2));
test('chief sees assigned activity anomalies only',()=>assert.equal(get('chief',['viewReports','diaryEdit']).length,1));
test('no report permission or viewer means no anomaly notification',()=>{assert.equal(get('owner',[]).length,0);assert.equal(get('viewer',['viewReports','diaryEdit']).length,0);});
