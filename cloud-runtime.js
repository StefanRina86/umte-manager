(()=>{const shared=window.UMTE_SHARED,key='umte-manager-v01',rawSet=Storage.prototype.setItem,rawGet=Storage.prototype.getItem,rawRemove=Storage.prototype.removeItem;let volatileState=JSON.stringify(shared.data);rawRemove.call(localStorage,key);const putState=value=>{volatileState=String(value);};Storage.prototype.getItem=function(k){if(this===localStorage&&String(k)===key)return volatileState;return rawGet.call(this,k);};Storage.prototype.removeItem=function(k){if(this===localStorage&&String(k)===key){volatileState=null;rawRemove.call(this,k);return;}return rawRemove.call(this,k);};let baseline=structuredClone(shared.data),revision=shared.revision,localBaseline=structuredClone(shared.data),queue=Promise.resolve(),failed=false,requiresReload=false,pending=0,lastSaveError='';window.UMTECloudAwaitSave=()=>queue.then(()=>({ok:!failed&&!requiresReload,message:lastSaveError||(requiresReload?'Aggiornamento dati richiesto':'')}));window.UMTECloudCanRunEnergyMaintenance=()=>!pending&&!failed&&!requiresReload;
window.UMTECloudCurrentRevision=()=>revision;
window.UMTECloudApplyEnergyMaintenance=result=>{
 if(pending||failed||requiresReload||!result?.ok||!Number.isFinite(Number(result.revision))||Number(result.revision)<=revision)return false;
 const latest=JSON.parse(localStorage.getItem(key)||'{}');
 if(!Array.isArray(result.updatedValidities)||!result.session||!Array.isArray(latest.peopleRecords))return false;
 const apply=data=>{
  const byId=new Map((data.peopleRecords||[]).map(p=>[String(p.id),p]));
  for(const update of result.updatedValidities){
   const person=byId.get(String(update.personId));
   const validity=person?.validities?.find(v=>String(v.code)===String(update.code));
   if(!validity)continue;
   for(const field of ['maintenanceTrainingDate','maintenanceExpiry','maintenanceOutcome','maintenanceDocument','maintenanceUpdatedById','roleExpiry','roleOutcome'])validity[field]=update[field];
  }
  if(!Array.isArray(data.energyMaintenanceHistory))data.energyMaintenanceHistory=[];
  if(!data.energyMaintenanceHistory.some(e=>e.id===result.session.id))data.energyMaintenanceHistory.push(structuredClone(result.session));
 };
 apply(latest);
 apply(baseline);
 apply(shared.data);
 revision=Number(result.revision);
 shared.revision=revision;
 putState(JSON.stringify(latest));
 try{window.UMTEAuthorizedState?.scheduleRefresh(revision);}catch{}
 document.dispatchEvent(new CustomEvent('umte-energy-maintenance-saved',{detail:{changed:result.changed,revision}}));
 return true;
};
const box=()=>{let b=document.getElementById('sharedSaveStatus');if(!b){b=document.createElement('div');b.id='sharedSaveStatus';b.style='position:fixed;bottom:8px;left:8px;z-index:999999;padding:10px;background:#fff4d0;border:1px solid #bf9b47;max-width:90vw;max-height:35vh;overflow:auto;box-shadow:0 4px 16px #0002';document.body.append(b);}return b;};const showRecovery=message=>{lastSaveError=String(message||'Errore sconosciuto');const b=box();b.style.background='#fff4d0';b.textContent='NON SALVATO online: '+message+' ';const button=document.createElement('button');button.type='button';button.textContent='Scarica copia delle modifiche';button.onclick=()=>{const a=document.createElement('a');const u=URL.createObjectURL(new Blob([localStorage.getItem(key)],{type:'application/json'}));a.href=u;a.download='UMTE-modifiche-non-salvate.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),3000);};b.append(button);document.body.dataset.sharedSaveFailed='1';};Storage.prototype.setItem=function(k,v){if(this===localStorage&&k===key&&requiresReload){box().textContent='Prima di effettuare altre modifiche aggiorna i dati del gestionale. Il salvataggio precedente è riuscito.';return;}if(this!==localStorage||k!==key){rawSet.call(this,k,v);return;}putState(v);const target=JSON.parse(v);
// Le vecchie variazioni non avevano ID: assegnane uno stabile a ogni nuova scrittura.
// Sincronizza anche lo stato in memoria per non perderlo nel salvataggio successivo.
if(Array.isArray(target.variations)){
 const makeId=row=>'VAR-'+String(row.personId)+'-'+String(row.date);
 const live=window.UMTELeave?.state?.variations;
 const liveByKey=new Map(Array.isArray(live)?live.map(row=>[String(row.personId)+'|'+String(row.date),row]):[]);
 let normalized=false;
 for(const row of target.variations){
  if(!row?.id&&row?.personId&&/^\d{4}-\d{2}-\d{2}$/.test(String(row.date||''))){
   row.id=makeId(row);normalized=true;
   const existing=liveByKey.get(String(row.personId)+'|'+String(row.date));if(existing&&!existing.id)existing.id=row.id;
  }
 }
 if(normalized)putState(JSON.stringify(target));
}
const writable={owner:['leaveRequests','leaveCampaigns','variations','competencies','trainingCompletions','courseCatalogOverrides','trainingEvents','medicalAppointments','medicalDeadlines','activities','activityDiary','activityPublications','safetyRecords','peopleRecords','manualLocations','shiftRules','theoreticalRules','rotationJumps','ruleConfig','presenceImportVersion','presenceImportHistory','activityCatalog','odlCatalog','locationCatalog','operationalRequests'],specialist:['leaveRequests','leaveCampaigns','variations','competencies','trainingCompletions','courseCatalogOverrides','trainingEvents','medicalAppointments','activities','activityDiary','activityPublications','safetyRecords','peopleRecords','manualLocations','shiftRules','theoreticalRules','rotationJumps','ruleConfig','presenceImportVersion','presenceImportHistory','auditLog','activityCatalog','odlCatalog','locationCatalog','operationalRequests'],administrative:['leaveRequests','activities','activityDiary','variations','competencies','trainingCompletions','courseCatalogOverrides','trainingEvents','medicalAppointments','safetyRecords','peopleRecords','auditLog','operationalRequests'],chief:['peopleRecords','leaveRequests','variations','competencies','activities','activityDiary','activityPublications','activityCatalog','odlCatalog','locationCatalog','auditLog','operationalRequests'],preposto:['peopleRecords','leaveRequests','competencies','activityDiary','activities','operationalRequests'],viewer:['peopleRecords','operationalRequests']}[shared.user.role]||[];if(shared.user.role!=='owner')for(const r of target.operationalRequests||[])if(!r.createdByUserId){r.createdByUserId=shared.user.id;r.status='new';}const previousLocal=localBaseline;localBaseline=structuredClone(target);pending++;queue=queue.then(async()=>{
 const patch={};
 for(const k of Object.keys(target))if(k!=='auditLog'&&writable.includes(k)&&JSON.stringify(target[k])!==JSON.stringify(previousLocal[k]))patch[k]=target[k];
 if(failed){pending--;return;}
 if(requiresReload){
   if(Object.keys(patch).length){failed=true;showRecovery('Una modifica successiva è rimasta sul dispositivo mentre era necessario aggiornare i dati.');}
   pending--;return;
 }
 if(!Object.keys(patch).length){pending--;return;}
 box().textContent='Salvataggio condiviso in corso…';
 try{
   const rebased=window.UMTEConflict.reconcile({baseline:previousLocal,remote:baseline,patch});if(!rebased.safe)throw Error('Conflitto: '+rebased.conflicting.join('; '));
   const outcome=await window.UMTEConflict.saveWithSafeRetry({
    revision,baseline,patch:rebased.patch,
    save:async ({revision:attemptRevision,patch:attemptPatch})=>{
      const r=await fetch('/api/state',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({revision:attemptRevision,patch:attemptPatch})});
      let data={};try{data=await r.json();}catch{}
      return {ok:r.ok,status:r.status,data,error:data.error||'Salvataggio non riuscito'};
    },
    load:async ()=>{
      const r=await fetch('/api/state');
      if(!r.ok)throw Error('Impossibile caricare la revisione corrente (HTTP '+r.status+').');
      return r.json();
    }
   });
   revision=outcome.result.revision;
   const response=await fetch('/api/state');if(!response.ok)throw Error('Salvataggio riuscito, ma sincronizzazione non riuscita');const fresh=await response.json();if(!fresh.data||!Number.isFinite(Number(fresh.revision))||Number(fresh.revision)<Number(revision))throw Error('Risposta sincronizzazione incompleta o non aggiornata');baseline=structuredClone(fresh.data);revision=fresh.revision;shared.revision=revision;shared.data=structuredClone(fresh.data);
   if(pending===1){const live=window.UMTELeave?.state;if(live)for(const [k,v] of Object.entries(fresh.data))live[k]=structuredClone(v);localBaseline=structuredClone(fresh.data);putState(JSON.stringify(fresh.data));window.UMTECloudRefreshLive?.();}
   const notice=box();notice.textContent='✓ Salvataggio online riuscito';notice.style.background='#e8f5e9';setTimeout(()=>{if(notice.textContent==='✓ Salvataggio online riuscito')notice.remove?.();},4000);
   try{window.UMTEAuthorizedState?.scheduleRefresh(revision);}catch{}
 }catch(e){
   failed=true;showRecovery(e.message);
 }finally{pending--;}
});};window.addEventListener('beforeunload',e=>{if(failed||pending||requiresReload){e.preventDefault();e.returnValue='Aggiorna o conserva le modifiche prima di chiudere';}});document.addEventListener('submit',e=>{if(failed||requiresReload){e.preventDefault();e.stopImmediatePropagation();alert(requiresReload?'Aggiorna i dati prima di effettuare nuove modifiche.':'Salvataggio online bloccato. Scarica le modifiche dal messaggio in basso e ricarica.');}},true);document.addEventListener('DOMContentLoaded',()=>{if(document.getElementById('umteCloudBar'))return;const b=document.createElement('div');b.id='umteCloudBar';b.className='umte-cloud-toolbar';const caption=document.createElement('span');caption.className='umte-cloud-caption';caption.textContent='Archivio condiviso · '+shared.user.name+' · '+shared.user.role;b.append(caption);const refresh=document.createElement('button');refresh.textContent='Aggiorna dati';refresh.onclick=()=>{if(failed){box().scrollIntoView({block:'center'});return;}queue.then(()=>{if(!failed)location.reload();else box().scrollIntoView({block:'center'});});};b.append(refresh);if(shared.user.role==='owner'){const a=document.createElement('a');a.href='./?accessi=1';a.textContent='Gestisci accessi';b.append(a);}const m=shared.data.maintenanceHistory?.at(-1);if(m&&shared.user.role==='owner'){const notice=document.createElement('p');notice.textContent='Aggiornamento completato: '+m.changedPresenceDays+' giornate aggiornate dal file presenze · '+m.holidayDays+' giornate ferie richieste, da verificare. Pulizia test: '+Object.entries(m.removed).filter(([k,n])=>n).map(([k,n])=>({activities:'attività',diaries:'rapportini',competencies:'competenze',variations:'variazioni presenze',events:'corsi/visite',requests:'richieste di prova',contributions:'voci competenza'}[k]||k)+' '+n).join(', ')+(m.holidayWarnings.length?' · '+m.holidayWarnings.length+' richieste su riposo da controllare.':'');b.append(notice);}const anchor=document.getElementById('administration');if(anchor){b.style.cssText='display:flex;flex-wrap:wrap;gap:12px;align-items:center;padding:12px;margin:12px 0;background:transparent;border:1px solid #d5dbe3;border-radius:8px';anchor.prepend(b);}});})();
