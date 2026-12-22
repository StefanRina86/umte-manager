const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

test('authenticated bootstrap produces complete, syntactically valid application',async()=>{
 const root=path.join(__dirname,'..');
 const app=fs.readFileSync(path.join(root,'app.html'),'utf8');
 const bootstrap=fs.readFileSync(path.join(root,'cloud-bootstrap.js'),'utf8');
 const element=()=>({dataset:{},hidden:false,disabled:false,textContent:''});
 const elements={status:element(),login:element(),exit:element(),enter:element()};
 let rendered='';
 const document={getElementById:id=>elements[id]||(elements[id]=element()),open(){},write(value){rendered=value;},close(){}};
 const cloud={auth:{getSession:async()=>({data:{session:{access_token:'synthetic'}}})}};
 const window={UMTE_CLOUD_CONFIG:{url:'https://synthetic.invalid',key:'synthetic'},supabase:{createClient:()=>cloud},fetch:async url=>String(url).startsWith('app.html')||String(url).includes('/app.html?')?{ok:true,text:async()=>app}:{ok:true,json:async()=>({revision:17,data:{},baseline:{},capabilities:{energyMaintenance:true},user:{role:'owner',name:'Test',permissions:[]}})}};
 const context={window,document,location:{href:'https://synthetic.invalid/',origin:'https://synthetic.invalid',search:''},URL,URLSearchParams,localStorage:{removeItem(){}}};
 await vm.runInNewContext(bootstrap,context,{filename:'cloud-bootstrap.js'});
 assert.ok(rendered.length>app.length,'application was written after authentication: '+elements.status.textContent);
 assert.ok(rendered.includes('function visibleActivities()'),'weekly activities remain present');
 assert.match(rendered,/function inferredNucleus\(record\)/,'the exported nucleus fallback remains defined');
 assert.match(rendered,/id="accountingType"/,'competence type filter is rendered');
 assert.match(rendered,/id="variationStandby"/,'manager standby control is rendered');
 assert.match(rendered,/function competenceHasType\(record,type\)/,'competence type matching is rendered');
 assert.match(rendered,/function standbyTarget\(code,mode\)/,'standby conversion is available for all authorized personnel');
 const converter=rendered.match(/function standbyTarget\(code,mode\)\{[^\n]+\}/)?.[0];assert.ok(converter);
 const standby=vm.runInNewContext(converter+';standbyTarget');
 for(const [normal,rep] of [['G','GR'],['RISE','RISER'],['RGLS','RGLSR'],['FE','FER'],['C','CR']]){assert.equal(standby(normal,'add'),rep);assert.equal(standby(rep,'remove'),normal);}
 assert.match(rendered,/course-candidates\.js/,'course candidate module is loaded');
 assert.match(rendered,/id="adminAbilityQuick"/,'simplified acquisition form is rendered');
 assert.match(rendered,/standby-badge/,'standby badge is rendered');
 assert.ok(!rendered.includes('Warning: truncated output'),'tool output must never become source code');
 const planSource=rendered.slice(rendered.indexOf('function adjacentRestProposals('),rendered.indexOf('function buildMedicalPlan('));
 const coursePlan=(before,previous,dates=['2027-01-12'],variations=[],keep=false)=>{
  const build=vm.runInNewContext(planSource+';buildCoursePlan',{
   state:{variations},source:{rules:{dailyRestHours:11}},workCodes:new Set(['M','N','MI','MF']),
   parseDate:d=>new Date(d+'T12:00Z'),inclusiveDates:()=>dates,
   offsetIso:(date,n)=>new Date(Date.parse(date)+n*86400000).toISOString().slice(0,10),
   personnelEventKey:(id,date)=>id+'|'+date,
   appointmentBounds:date=>({start:Date.parse(date),end:Date.parse(date)+7200000}),shiftBounds:(date)=>({start:Date.parse(date),end:Date.parse(date)+(keep?3:1)*3600000}),
   shiftContextForEvent:(id,date)=>{const shift=date===dates[0]?before:date<dates[0]?previous:'RISE';return {base:{},effective:shift,planned:shift}}
  });
  return build({startDate:dates[0],endDate:dates.at(-1),personIds:['A'],title:'Corso',turnPolicy:keep?'keep':'mf'}).proposals;
 };
 const previousCode=(...args)=>coursePlan(...args).find(x=>x.date==='2027-01-11')?.after;
 assert.equal(previousCode('N','M'),'MI');
 assert.equal(previousCode('N','M',['2027-01-12','2027-01-13']),'MI');
 assert.equal(previousCode('N','M',undefined,[],true),undefined);
 assert.equal(previousCode('N','M',undefined,[{personId:'A',date:'2027-01-11',shift:'C'}]),undefined);
 assert.equal(previousCode('N','M',undefined,[{personId:'A',date:'2027-01-11',shift:'M',sourceEventId:'OTHER'}]),undefined);
 assert.equal(previousCode('M','RISE'),undefined);
 assert.equal(previousCode('N','RISE'),undefined);
 assert.equal(coursePlan('N','M')[0].after,'MF');
 let count=0;
 for(const match of rendered.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)){
  if(!match[1].trim())continue;
  new vm.Script(match[1],{filename:`rendered inline script ${++count}`});
 }
 assert.ok(count>=20,'all application scripts were checked');
});
