/* UMTE Manager - Scadenze trasversali (funzioni pure, sola lettura).
 * NON contiene un motore di calcolo: lo stato di ogni abilitazione o requisito di sicurezza viene chiesto alle funzioni
 * già presenti in app.html (validityRecordState, safetyState) tramite window.UMTEScadenzeMotore, iniettato come "engine".
 * I dati sono quelli già filtrati dal server per il ruolo (peopleRecords con validities, safetyRecords): per i ruoli
 * limitati il server non invia le registrazioni di sicurezza, quindi qui non compaiono. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.UMTEScadenze=factory();})(typeof self!=='undefined'?self:this,function(){
'use strict';
const ISO=/^\d{4}-\d{2}-\d{2}$/;
const isDate=v=>{const t=String(v||'');if(!ISO.test(t))return false;const d=new Date(t+'T12:00:00Z');return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===t;};
const days=(a,b)=>Math.round((Date.parse(a+'T12:00:00Z')-Date.parse(b+'T12:00:00Z'))/864e5);
const recs=v=>(Array.isArray(v)?v:[]).filter(o=>o&&typeof o==='object');
const text=v=>String(v==null?'':v).slice(0,200);
const PREFIX=['role','fitness','exercise','maintenance'];
const BUCKETS=['scadute','7','15','30','60','90','oltre'];
const BUCKET_LABEL={scadute:'Scadute','7':'Entro 7 giorni','15':'Entro 15 giorni','30':'Entro 30 giorni','60':'Entro 60 giorni','90':'Entro 90 giorni',oltre:'Oltre 90 giorni'};

function bucketOf(item){
 if(item.state==='expired')return 'scadute';
 const d=item.daysLeft;
 if(d==null)return 'oltre';
 return d<=7?'7':d<=15?'15':d<=30?'30':d<=60?'60':d<=90?'90':'oltre';
}
function collect(input){
 const {data,engine,asOf}=input||{};
 const out={items:[],incompleteSafety:0};
 if(!engine||typeof engine.validityState!=='function'||typeof engine.safetyState!=='function'||!isDate(asOf))return out;
 const d=data||{};
 const people=recs(d.peopleRecords).filter(p=>p.active!==false);
 const byId=new Map(people.map(p=>[String(p.id),p]));
 const prefixes=v=>{try{const x=engine.validityPrefixes&&engine.validityPrefixes(v);return Array.isArray(x)?x:PREFIX;}catch{return PREFIX;}};
 const safe=(fn,fallback)=>{try{const r=fn();return r==null?fallback:r;}catch{return fallback;}};
 for(const p of people){
  for(const v of recs(p.validities)){
   const st=safe(()=>engine.validityState(v,asOf),'');
   if(st!=='expired'&&st!=='expiring')continue;
   const dates=prefixes(v).map(px=>v[px+'Expiry']).filter(isDate).sort();
   const date=(st==='expired'?dates.filter(x=>x<asOf):dates.filter(x=>x>=asOf))[0]||'';
   out.items.push({id:'abil|'+text(p.id)+'|'+text(v.code),category:'abilitazione',personId:String(p.id),personName:text(p.displayName||p.id),
    nucleus:text(p.nucleus),label:text(safe(()=>engine.validityLabel(v),v.code)),state:st,date,daysLeft:date?days(date,asOf):null});
  }
 }
 for(const r of recs(d.safetyRecords)){
  const p=byId.get(String(r.personId));if(!p)continue;
  const st=safe(()=>engine.safetyState(r,asOf),'');
  if(st==='incomplete'){out.incompleteSafety++;continue;}
  if(st!=='expired'&&st!=='expiring')continue;
  const date=isDate(r.expiry)?r.expiry:'';
  out.items.push({id:'sic|'+text(r.id||r.personId+'|'+r.type),category:'sicurezza',personId:String(p.id),personName:text(p.displayName||p.id),
   nucleus:text(p.nucleus),label:text(safe(()=>engine.safetyLabel(r.type),r.type||'Sicurezza')),state:st,date,daysLeft:date?days(date,asOf):null});
 }
 for(const i of out.items)i.bucket=bucketOf(i);
 out.items.sort((a,b)=>(a.state==='expired'?0:1)-(b.state==='expired'?0:1)||(a.date||'9999').localeCompare(b.date||'9999')||a.personName.localeCompare(b.personName)||a.id.localeCompare(b.id));
 return out;
}
function filter(items,f){
 const q=String((f&&f.query)||'').trim().toLowerCase();
 return recs(items).filter(i=>(!f||!f.nucleus||i.nucleus===f.nucleus)&&(!f||!f.category||i.category===f.category)&&(!f||!f.bucket||i.bucket===f.bucket)
  &&(!q||(i.personName+' '+i.label+' '+i.nucleus).toLowerCase().includes(q)));
}
function summarize(items){
 const total={},byNucleus=Object.create(null),byCategory={abilitazione:{},sicurezza:{}};
 for(const b of BUCKETS)total[b]=0;
 for(const i of recs(items)){
  total[i.bucket]++;
  const n=byNucleus[i.nucleus]||(byNucleus[i.nucleus]=Object.fromEntries(BUCKETS.map(b=>[b,0])));n[i.bucket]++;
  const c=byCategory[i.category]||(byCategory[i.category]={});c[i.bucket]=(c[i.bucket]||0)+1;
 }
 return {total,byNucleus,byCategory,count:recs(items).length};
}
const fmt=d=>d?d.split('-').reverse().join('/'):'';
const names=(list)=>{const u=[...new Set(list.map(i=>i.personName))];return u.slice(0,3).join(', ')+(u.length>3?' e altri '+(u.length-3):'');};
function notifiche(result,input){
 const {asOf}=input||{};const out=[];
 if(!result||!isDate(asOf))return out;
 const cfg=[['abilitazione','abilitazione','abilitazioni','abilitazione scaduta o KO','abilitazioni scadute o KO','abilitazione in scadenza','abilitazioni in scadenza'],
            ['sicurezza','qualifica','qualifiche','qualifica di sicurezza scaduta','qualifiche di sicurezza scadute','qualifica di sicurezza in scadenza','qualifiche di sicurezza in scadenza']];
 for(const [cat,,,s1,sn,e1,en] of cfg){
  const mine=recs(result.items).filter(i=>i.category===cat);
  const groups=[['urgent',mine.filter(i=>i.state==='expired'),s1,sn,''],
   ['warn',mine.filter(i=>i.state==='expiring'&&i.daysLeft!=null&&i.daysLeft<=30),e1,en,' entro 30 giorni'],
   ['info',mine.filter(i=>i.state==='expiring'&&(i.daysLeft==null||i.daysLeft>30)),e1,en,' oltre 30 giorni']];
  for(const [level,list,one,many,suffix] of groups){
   if(!list.length)continue;
   out.push({id:'scadenze|'+cat+'|'+level+'|'+list.length,kind:'scadenze',level,date:asOf,
    title:(list.length===1?'1 '+one:list.length+' '+many)+suffix,detail:names(list),view:'competencies',category:cat});
  }
 }
 if(result.incompleteSafety>0)out.push({id:'scadenze|sicurezza|incomplete|'+result.incompleteSafety,kind:'scadenze',level:'warn',date:asOf,
  title:result.incompleteSafety===1?'1 registrazione di sicurezza da completare':result.incompleteSafety+' registrazioni di sicurezza da completare',
  detail:'Mancano decorrenza, scadenza o estremi.',view:'competencies',category:'sicurezza'});
 return out;
}
// CSV per Excel italiano: separatore ";" e protezione da formule (=,+,-,@ iniziali) nei testi provenienti dai dati.
const cell=v=>{let t=String(v==null?'':v);if(/^[=+\-@\t\r]/.test(t))t="'"+t;return /[";\n\r]/.test(t)?'"'+t.replace(/"/g,'""')+'"':t;};
function toCsv(items){
 const head=['Categoria','Persona','Nucleo','Voce','Stato','Scadenza','Giorni residui','Fascia'];
 const st={expired:'Scaduta',expiring:'In scadenza'};
 return [head,...recs(items).map(i=>[i.category==='sicurezza'?'Sicurezza':'Abilitazione',i.personName,i.nucleus,i.label,st[i.state]||i.state,fmt(i.date),i.daysLeft==null?'':i.daysLeft,BUCKET_LABEL[i.bucket]||''])]
  .map(r=>r.map(cell).join(';')).join('\r\n');
}
return {collect,filter,summarize,notifiche,toCsv,BUCKETS,BUCKET_LABEL,_internal:{isDate,bucketOf,days}};
});