const {test}=require('node:test');
const assert=require('node:assert/strict');
const agenda=require('../agenda-visite.js');

test('i termini VI.ME. sono distinti dagli esiti operativi e dagli appuntamenti',()=>{
 const peopleRecords=[
  {id:'P1',displayName:'Persona Uno',nucleus:'Arona',validities:[{fitnessOutcome:'KO'}]},
  {id:'P2',displayName:'Persona Due',nucleus:'Gallarate',active:false}
 ];
 const data={peopleRecords,medicalDeadlines:[
  {personId:'P1',kind:'rumore',due:'2026-12-09'},
  {personId:'P1',kind:'quota',due:'2026-12-10'},
  {personId:'P1',kind:'vdt',due:'2027-01-10'},
  {personId:'P1',kind:'vdt',due:'2027-02-29'},
  {personId:'P2',kind:'notturno',due:'2026-12-01'}
 ],medicalAppointments:[{personId:'P1',date:'2026-12-02'}]};
 const before=structuredClone(data);
 const rows=agenda.collect(data,'2026-12-10');
 assert.deepEqual(rows.map(({status,days})=>[status,days]),[['expired',-1],['soon',0],['current',31]]);
 assert.equal(agenda.filter(rows,'Arona','expired').length,1);
 assert.deepEqual(data,before);
});
