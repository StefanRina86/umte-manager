const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright');
const runtime=path.join(__dirname,'..','cloud-runtime.js');
async function env(page,role,fail=false){
 await page.route('https://synthetic.invalid/**',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="it"><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><header class="topbar"></header></body></html>'}));
 await page.goto('https://synthetic.invalid/');
 await page.evaluate(({role,fail})=>{
  window.UMTE_SHARED={user:{role,id:'synthetic-user',name:'Utente sintetico'},data:{activities:[],activityDiary:[],operationalRequests:[],competencies:[]},revision:1};
  window.__saves=[];
  let revision=1,server=structuredClone(window.UMTE_SHARED.data);
  window.fetch=async(url,options)=>{
   if(!options?.body)return {ok:true,status:200,json:async()=>({revision,data:structuredClone(server)})};
   const body=JSON.parse(options.body);window.__saves.push({url,body});
   if(fail)return {ok:false,status:500,json:async()=>({error:'Errore sintetico'})};
   Object.assign(server,structuredClone(body.patch));revision++;
   return {ok:true,status:200,json:async()=>({revision})};
  };
 },{role,fail});
 await page.addScriptTag({path:path.join(__dirname,'..','cloud-save-conflict.js')});
 await page.addScriptTag({path:runtime});
}
for(const width of [390,1440])for(const role of ['owner','specialist','administrative','chief','preposto','viewer']){
 test('save isolation '+role+' '+width+'px',async()=>{
  const browser=await chromium.launch({headless:true});
  try{
   const page=await browser.newPage({viewport:{width,height:900}});
   const errors=[];page.on('pageerror',e=>errors.push(String(e)));
   await env(page,role);
   await page.evaluate(()=>{
    const data=JSON.parse(localStorage.getItem('umte-manager-v01'));
    data.competencies=[{id:'COMP-1',value:'test'}];
    data.activityDiary=[{id:'TED-1',date:'2026-11-22'}];
    localStorage.setItem('umte-manager-v01',JSON.stringify(data));
   });
   const ack=await page.evaluate(()=>window.UMTECloudAwaitSave());assert.equal(ack.ok,true);
   const saves=await page.evaluate(()=>window.__saves);
   if(role==='viewer')assert.equal(saves.length,0,'viewer cannot write competencies or TE-D');
   else if(role==='owner')assert.ok(saves.some(s=>s.body.patch.competencies&&s.body.patch.activityDiary));
   else assert.ok(saves.some(s=>s.body.patch.competencies&&s.body.patch.activityDiary),'authorized role must actually send the report and competences');
   assert.deepEqual(errors,[]);
  }finally{await browser.close();}
 });
}
test('online save failure retains local recovery and prevents refresh',async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage();
  await env(page,'owner',true);
  await page.evaluate(()=>{const s=JSON.parse(localStorage.getItem('umte-manager-v01'));s.activities.push({id:'TEST-1'});localStorage.setItem('umte-manager-v01',JSON.stringify(s));});
  await page.waitForFunction(()=>document.body.dataset.sharedSaveFailed==='1');
  const ack=await page.evaluate(()=>window.UMTECloudAwaitSave());assert.equal(ack.ok,false);assert.match(ack.message,/Errore sintetico/);
  assert.match(await page.locator('#sharedSaveStatus').innerText(),/NON SALVATO online/);
  assert.equal(await page.getByRole('button',{name:'Scarica copia delle modifiche'}).count(),1);
  assert.match(await page.evaluate(()=>localStorage.getItem('umte-manager-v01')),/TEST-1/);
 }finally{await browser.close();}
});


test('auditLog server-owned: no browser patch and no unnecessary revision update',async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage();
  await env(page,'owner',false);
  await page.evaluate(()=>{
   const state=JSON.parse(localStorage.getItem('umte-manager-v01'));
   state.auditLog=[{id:'CLIENT-FAKE-AUDIT',action:'synthetic'}];
   localStorage.setItem('umte-manager-v01',JSON.stringify(state));
  });
  await page.waitForTimeout(180);
  assert.equal(await page.evaluate(()=>window.__saves.length),0,'Client must never submit an auditLog-only change');
  await page.evaluate(()=>{
   const state=JSON.parse(localStorage.getItem('umte-manager-v01'));
   state.activities.push({id:'SYNTHETIC-ACTIVITY'});
   localStorage.setItem('umte-manager-v01',JSON.stringify(state));
  });
  const ack=await page.evaluate(()=>window.UMTECloudAwaitSave());assert.equal(ack.ok,true);
  const saves=await page.evaluate(()=>window.__saves);
  assert.equal(saves.length,1);
  assert.deepEqual(Object.keys(saves[0].body.patch),['activities'],'auditLog must not accompany a real patch');
 }finally{await browser.close();}
});

test('preposto TE-D competence with recorded status is accepted without approval rights',()=>{
 const fs=require('node:fs'),source=fs.readFileSync(path.join(__dirname,'..','supabase','functions','umte-manager-api','index.ts'),'utf8');
 const apply=new Function(source.slice(source.indexOf('const sid='),source.indexOf('const expectedOrigin')).replaceAll('export ','')+';return applyPatch;')();
 const data={peopleRecords:[{id:'1',nucleus:'Arona',team:'1'},{id:'2',nucleus:'Arona',team:'1'}],activities:[{id:'A1',nucleus:'Arona',team:'1',people:['1','2'],status:'ready'}],activityDiary:[],competencies:[]};
 const user={role:'preposto',user_id:'U1',person_id:'1',email:'synthetic@example.invalid',name:'Test'};
 const report={id:'D1',activityId:'A1',date:'2026-12-16',actualPeopleIds:['1','2'],signatureStatus:'external',signedFile:null,internalSignature:null,teamCompetences:[{personId:'2',allowances:{line:true}}]};
 const comp={id:'C1',personId:'2',date:report.date,status:'recorded',diaryContributions:{D1:{allowances:{line:true}}}};
 assert.throws(()=>apply(structuredClone(data),{activityDiary:[structuredClone(report)],competencies:[{...comp,status:'updated'}]},user),/Approvazione riservata/);
 const saved=apply(structuredClone(data),{activityDiary:[structuredClone(report)],competencies:[structuredClone(comp)]},user);
 assert.equal(saved.activityDiary.length,1);assert.equal(saved.competencies[0].status,'recorded');
 assert.throws(()=>apply(structuredClone(data),{activityDiary:[{...report,activityId:'unassigned'}],competencies:[comp]},user),/Attività non assegnata/);
});
