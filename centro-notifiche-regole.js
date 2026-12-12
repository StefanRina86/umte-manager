(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.UMTENotifiche=factory();})(typeof self!=='undefined'?self:this,function(){
'use strict';
const isDate=v=>{const t=String(v||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(t))return false;const d=new Date(t+'T12:00:00Z');return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===t;};
const addDays=(v,n)=>{const d=new Date(v+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
const fmt=v=>v.split('-').reverse().join('/');
const recs=v=>Array.isArray(v)?v.filter(x=>x&&typeof x==='object'&&!Array.isArray(x)):[];
const has=(v,id)=>Array.isArray(v)&&v.some(x=>x!=null&&String(x)===id);
const txt=v=>String(v??'').slice(0,160);
function build(input){
 const {data,user,today,canApprove,horizonDays}=input||{};if(!user||!isDate(today))return [];
 const d=data||{},pid=String(user.personId||''),out=[],h=Number.isInteger(horizonDays)&&horizonDays>0&&horizonDays<=60?horizonDays:14;
 const push=(kind,id,level,date,title,detail,view)=>out.push({id:kind+'|'+String(id)+'|'+date+'|'+title+'|'+detail,kind,recordId:String(id),level,date,title,detail,view});
 if(pid){
 for(const a of recs(d.medicalAppointments)){if(String(a.personId)!==pid||!isDate(a.date))continue;const from=isDate(a.visibilityFrom)?a.visibilityFrom:addDays(a.date,-1);if(from<=today&&today<=a.date)push('visita',a.id,a.date===today?'urgent':'warn',a.date,'Visita sanitaria programmata',fmt(a.date)+' · '+txt(a.start||'—')+'–'+txt(a.end||'—'),'shifts');}
 for(const e of recs(d.trainingEvents)){if(!has(e.personIds,pid)||!isDate(e.startDate)||!isDate(e.endDate)||e.endDate<e.startDate||e.endDate<today||e.startDate>addDays(today,h))continue;push('corso',e.id,e.startDate<=addDays(today,2)?'warn':'info',e.startDate,'Corso: '+txt(e.title||'formazione'),fmt(e.startDate)+(e.endDate!==e.startDate?' – '+fmt(e.endDate):'')+(e.location?' · '+txt(e.location):''),'activities');}
 for(const a of recs(d.activities)){if(!has(a.people,pid)||a.type==='Formazione'||!isDate(a.date)||a.date<today||a.date>addDays(today,2)||a.status!=='published')continue;push('attivita',a.id,a.date===today?'warn':'info',a.date,txt(a.title||'Attività assegnata'),fmt(a.date)+(a.start?' · '+txt(a.start)+'–'+txt(a.end||'—'):'')+(a.location?' · '+txt(a.location):''),'activities');}
 for(const r of recs(d.leaveRequests)){if(String(r.personId)!==pid)continue;const when=String((r.status==='approved'?r.approvedAt:r.updatedAt)||'').slice(0,10);const label=({approved:'Richiesta di ferie approvata',rejected:'Richiesta di ferie respinta',changes:'Richiesta di ferie: modifiche richieste'})[r.status];if(typeof label!=='string'||!isDate(when)||when<addDays(today,-7)||when>today)continue;push('ferie',r.id,r.status==='approved'?'info':'warn',when,label,isDate(r.from)&&isDate(r.to)?fmt(r.from)+' – '+fmt(r.to):'','shifts');}
 }
 if(typeof canApprove==='boolean'?canApprove:has(user.permissions,'approve')){const pending=recs(d.leaveRequests).filter(r=>r.status==='submitted');if(pending.length)push('approvazioni',JSON.stringify(pending.map(r=>String(r.id)).sort()),'warn',today,pending.length+' richieste di ferie da verificare','Turni invariati fino alla conferma.','shifts');}
 if(has(user.permissions,'viewReports')&&has(user.permissions,'diaryEdit')){
 const activities=new Map(recs(d.activities).map(a=>[String(a.id),a]));
 for(const r of recs(d.activityDiary)){
 const a=activities.get(String(r.activityId));
 if(!a||!isDate(r.date)||(r.anomalyStatus||'open')!=='open'||typeof r.anomalies!=='string'||!r.anomalies.trim())continue;
 if(/^(nessuna|nessun)\s+anomali[ae]/i.test(r.anomalies.trim())||/^(no|non rilevate?)$/i.test(r.anomalies.trim()))continue;
 if(user.role==='chief'){const me=recs(d.peopleRecords).find(p=>String(p.id)===pid);const team=v=>String(v??'').trim().toLowerCase().replace(/^squadra\s+/,'');if(!me||!me.nucleus||!team(me.team)||String(a.nucleus)!==String(me.nucleus)||team(a.team)!==team(me.team))continue;}
 if(!['owner','specialist','chief'].includes(user.role))continue;
 push('anomalia',r.id,'warn',r.date,'Anomalia da verificare',txt(a.title||'Attività')+' · '+fmt(r.date),'reports');
 }
 }
 const seen=new Set(),level={urgent:0,warn:1,info:2};return out.filter(i=>!seen.has(i.id)&&seen.add(i.id)).sort((a,b)=>level[a.level]-level[b.level]||a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
}
return {build,_internal:{isDate,addDays}};
});
