const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'..','accounting-private-models.js'),'utf8');
function context(role,serverRows) {
 const calls=[];
 const client={
  auth:{getSession:async()=>({data:{session:{access_token:'test-session'}}})},
  from(table){calls.push(table);return{select(fields){calls.push(fields);return{in(column,values){
    calls.push(column);calls.push(...values);
    return Promise.resolve({data:serverRows,error:null});
  }};}};}
 };
 const window={UMTE_SHARED:{user:{role}},UMTE_TEMPLATES:{},
   UMTE_CLOUD_CONFIG:{url:'https://example.supabase.co',key:'public-key'},
   UMTECloudClient:client,supabase:{createClient(){throw Error('Second client forbidden');}}};
 vm.runInNewContext(source,{window,console});
 return {window,calls};
}
test('Modelli originali: ruolo autorizzato legge solo i tre file nell’archivio privato',async()=>{
 const rows=['rp','overtime','superior'].map(template_type=>({template_type,file_b64:'UEsDB'+template_type}));
 const {window,calls}=context('owner',rows);
 await window.UMTE_MODEL_READY;
 assert.deepEqual(Object.keys(window.UMTE_TEMPLATES).sort(),['overtime','rp','superior']);
 assert.equal(window.UMTE_MS_ORIGINAL_TEMPLATE,'UEsDBsuperior');
 assert.equal(calls[0],'umte_manager_accounting_templates');
 assert.equal(calls[1],'template_type,file_b64');
});
test('Operatore e consultazione non caricano modelli contabili',async()=>{
 for(const role of ['preposto','viewer']){
  const {window,calls}=context(role,[]);
  await window.UMTE_MODEL_READY;
  assert.equal(calls.length,0);
  assert.equal(Object.keys(window.UMTE_TEMPLATES).length,0);
 }
});
test('Un modello mancante blocca la generazione invece di costruire un finto file',async()=>{
 const {window}=context('specialist',[{template_type:'rp',file_b64:'UEsDBrp'}]);
 await assert.rejects(window.UMTE_MODEL_READY,/Modello aziendale/);
});