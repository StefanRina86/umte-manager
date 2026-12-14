const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const bootstrap=fs.readFileSync(path.join(__dirname,'..','cloud-bootstrap.js'),'utf8');

test('il filtro competenze espone tutte le tipologie registrabili',()=>{
  for(const type of ['overtime','line','travel','night','tunnel','standby','call','superior']){
    assert.match(bootstrap,new RegExp(`value="${type}"`));
  }
  assert.match(bootstrap,/\['accountingFrom','accountingTo','accountingNucleus','accountingType'\]/);
});

test('il filtro riconosce dati correnti e registrazioni storiche',()=>{
  assert.match(bootstrap,/function competenceHasType\(record,type\)/);
  assert.match(bootstrap,/Object\.prototype\.hasOwnProperty\.call\(record\.allowances,type\)/);
  assert.match(bootstrap,/legacy\[type\]/);
  assert.match(bootstrap,/overtime:record\.overtimeStart\|\|record\.overtimeEnd/);
  assert.match(bootstrap,/night:Number\(record\.nightHours\)>0\|\|record\.nightSite/);
});
