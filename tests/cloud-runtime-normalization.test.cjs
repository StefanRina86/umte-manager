const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function environment(role='preposto',{stale=false}={}){
 class Storage{constructor(){this.data=new Map();}setItem(k,v){this.data.set(k,v);}getItem(k){return this.data.get(k)||null;}removeItem(k){this.data.delete(k);}}
 const localStorage=new Storage(),elements=new Map(),fetches=[];
 localStorage.setItem('umte-manager-v01','old-private-cache');localStorage.setItem('umte-manager-auth','test-auth');
 const element=()=>({dataset:{},children:[],append(child){this.children.push(child);},remove(){},set textContent(v){this.text=v;this.children=[];},get textContent(){return this.text||'';}});
 const body=element(),document={body,createElement:element,getElementById:id=>elements.get(id)||null,addEventListener(){}};
 const originalAppend=body.append.bind(body);
 body.append=child=>{if(child.id)elements.set(child.id,child);originalAppend(child);};
 let revision=17,server={activities:[],activityDiary:[],activityPublications:{}};
 const window={UMTE_SHARED:{user:{role,id:'TEST'},data:structuredClone(server),revision},addEventListener(){},UMTELeave:{state:structuredClone(server)}};
 const context={window,document,Storage,localStorage,structuredClone,JSON,fetch:async(url,options)=>{
  if(options?.method==='POST'){
   const payload=JSON.parse(options.body);fetches.push(payload);
   if(payload.revision!==revision)return {ok:false,status:409,json:async()=>({error:'conflitto'})};
   Object.assign(server,structuredClone(payload.patch));
   if(payload.patch.activityDiary)server.activityDiary=server.activityDiary.map(r=>({...r,serverAuthor:'TEST'}));
   if(payload.patch.activityPublications)for(const p of Object.values(server.activityPublications)){p.by='Server';p.at='2026-12-14T12:00:00Z';}
   revision++;
   return {ok:true,status:200,json:async()=>({revision})};
  }
  return {ok:true,status:200,json:async()=>({revision:stale?revision-1:revision,data:structuredClone(server)})};
 },location:{reload(){}},URL,Blob,setTimeout:()=>0};
 for(const file of ['cloud-save-conflict.js','cloud-runtime.js'])vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),context);
 return {localStorage,body,elements,fetches,window};
}
const report=notes=>JSON.stringify({activities:[],activityDiary:[{id:'TEST-REPORT',activityId:'TEST-ACT',...(notes?{notes}:{})}]});
test('a server enriched report is refreshed automatically before another save',async()=>{
 const {localStorage,body,elements,fetches,window}=environment();
 localStorage.setItem('umte-manager-v01',report());await flush();
 assert.equal(fetches.length,1);assert.equal(window.UMTE_SHARED.revision,18);
 const state=JSON.parse(localStorage.getItem('umte-manager-v01'));assert.equal(state.activityDiary[0].serverAuthor,'TEST');assert.equal(window.UMTELeave.state.activityDiary[0].serverAuthor,'TEST');
 state.activityDiary[0].notes='seconda modifica';localStorage.setItem('umte-manager-v01',JSON.stringify(state));await flush();
 assert.equal(fetches.length,2);assert.equal(fetches[1].revision,18);assert.equal(body.dataset.sharedSaveFailed,undefined);
 assert.match(elements.get('sharedSaveStatus').textContent,/Salvataggio online riuscito/);
});
test('team publication refreshes server supplied author and timestamp',async()=>{
 const {localStorage,fetches}=environment('chief');
 localStorage.setItem('umte-manager-v01',JSON.stringify({activities:[],activityDiary:[],activityPublications:{'2026-11-16|Arona|1':{revision:1,by:'Client'}}}));await flush();
 assert.equal(fetches.length,1);const p=JSON.parse(localStorage.getItem('umte-manager-v01')).activityPublications['2026-11-16|Arona|1'];assert.equal(p.by,'Server');assert.equal(p.at,'2026-12-14T12:00:00Z');
});
test('queued overlapping change is preserved for recovery when server enriched same record',async()=>{
 const {localStorage,body,elements,fetches}=environment();
 localStorage.setItem('umte-manager-v01',report());localStorage.setItem('umte-manager-v01',report('seconda modifica'));await flush();
 assert.equal(fetches.length,1);assert.equal(body.dataset.sharedSaveFailed,'1');
 assert.match(localStorage.getItem('umte-manager-v01'),/seconda modifica/);assert.ok(elements.get('sharedSaveStatus').children.some(c=>c.textContent==='Scarica copia delle modifiche'));
});
test('stale server refresh does not overwrite local edits',async()=>{
 const {localStorage,body,fetches}=environment('preposto',{stale:true});
 localStorage.setItem('umte-manager-v01',report('da preservare'));await flush();assert.equal(fetches.length,1);assert.equal(body.dataset.sharedSaveFailed,'1');assert.match(localStorage.getItem('umte-manager-v01'),/da preservare/);
});

test('the operational archive stays in memory while the existing auth session remains available',async()=>{
 const {localStorage,fetches}=environment();
 assert.equal(localStorage.data.has('umte-manager-v01'),false);
 assert.equal(localStorage.getItem('umte-manager-auth'),'test-auth');
 localStorage.setItem('umte-manager-v01',report('temporary'));await flush();
 assert.equal(fetches.length,1);assert.equal(localStorage.data.has('umte-manager-v01'),false);
 assert.match(localStorage.getItem('umte-manager-v01'),/temporary/);
 localStorage.removeItem('umte-manager-v01');assert.equal(localStorage.getItem('umte-manager-v01'),null);
 assert.equal(localStorage.getItem('umte-manager-auth'),'test-auth');
});
