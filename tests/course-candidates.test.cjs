const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const N=require('../normativa-programmi.js'),Q=require('../abilitazioni-catalogo.js');
const ctx={};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','course-candidates.js'),'utf8'),ctx);
const E=ctx.UMTECourseCandidates,date='2026-12-14',valid=v=>v.status||'valid';
const p=(records=[],skills=[],extra={})=>({active:true,displayName:'Synthetic',validities:records,skills,...extra});
const v=(code,fields={})=>({code,...fields});
const check=(person,code)=>E.evaluate(person,code,date,Q,valid).state;
test('every configured course matches the existing normative catalog',()=>{assert.equal(Object.keys(E.rules).length,N.programs.length);for(const n of N.programs)assert.ok(E.rules[n.code],n.code);});
test('Scorta requires OPC and excludes acquired qualification; legacy labels map to exact codes',()=>{
 const course='MI.OPC.QP.OP/Scorta MDO';
 assert.equal(check(p([v('MI.OPC.OP - OPERATORE DI CANTIERE')]),course),'candidate');
 assert.equal(check(p([v('MI.OPC.OP - OPERATORE DI CANTIERE',{status:'expired'})]),course),'excluded');
 assert.equal(check(p([v('MI.OPC.OP - OPERATORE DI CANTIERE')],['Scorta MdO']),course),'owned');
 assert.equal(check(p([],['OPC']),course),'pending');
 assert.equal(check(p([v('MI.OPC.OP/Confini')]),course),'excluded');
});
test('months of possession and actual exercise are different; threshold inclusive',()=>{
 const code='MI.EN.QP.OP/LC';
 assert.equal(check(p([v('MI.EN.OP',{acquiredOn:'2025-01-01'})]),code),'pending');
 assert.equal(check(p([v('MI.EN.OP',{documentedExerciseSince:'2026-06-14'})]),code),'candidate');
 assert.equal(check(p([v('MI.EN.OP',{documentedExerciseSince:'2026-06-15'})]),code),'excluded');
 assert.equal(check(p([v('MI.EN.QP.OP/LC',{acquiredOn:'2026-06-14'})]),'MI.EN.QP.MAN/LC'),'candidate');
});
test('alternative and combined prerequisites and inactive people',()=>{
 assert.equal(check(p([v('MI.EN.QP.OP/SSE')]),'MI.EN.QP.OP/CONFINE'),'candidate');
 assert.equal(check(p([v('MI.OPC.OP')]),'MI.OPC.QP.OP/T.T. Base'),'excluded');
 assert.equal(check(p([v('MI.OPC.OP'),v('MI.EN.OP')]),'MI.OPC.QP.OP/T.T. Base'),'candidate');
 assert.equal(check(p([v('MI.OPC.OP')],[],{active:false}),'MI.OPC.QP.OP/Scorta MDO'),'excluded');
});
test('seniority uses numeric CID ascending; missing or invalid CID last',()=>{
 const data=[{person:{displayName:'A',id:'970195',hireDate:'2001-01-01'}},{person:{displayName:'B',id:'912644'}},{person:{displayName:'C',id:'948225'}},{person:{displayName:'D',id:'invalid'}},{person:{displayName:'E'}}];
 assert.deepEqual(data.sort(E.sort).map(x=>x.person.displayName),['B','C','A','D','E']);
 assert.equal(E.dateOk('2026-02-30'),false);
});
