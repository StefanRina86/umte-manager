/* Modifica simultanea dei turni: disponibile esclusivamente a CUM, specialisti e amministrativi. */
(()=>{
 'use strict';
 const api=window.UMTELeave,shared=window.UMTE_SHARED,role=shared?.user?.role;
 const allowedRoles=new Set(['owner','specialist','administrative']);
 if(!api||!allowedRoles.has(role)||!api.can?.('variation'))return;
 const section=document.getElementById('shifts'),weekly=document.getElementById('shiftBody'),monthly=document.getElementById('monthBody');
 if(!section||!weekly||!monthly||typeof api.baselineRecord!=='function'||typeof api.invalidateShiftIndexes!=='function')return;

 const state=api.state,selected=new Map(),cellKey=cell=>`${cell.dataset.dayPerson}|${cell.dataset.dayDate}`;
 const normalize=value=>String(value||'').normalize('NFKC').replace(/[\u200B-\u200D\uFEFF]/g,'').replace(/\s+/g,'').toUpperCase();
 const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
 const people=()=>api.people?.()||[],personName=id=>people().find(person=>String(person.id)===String(id))?.displayName||String(id);
 let active=false,previousWeeklyMobile='',previousMonthlyMobile='';

 const style=document.createElement('style');style.textContent=`
  .bulk-shift-button.active{background:#176b63;color:#fff;border-color:#176b63}
  .bulk-shift-bar{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:0 0 14px;padding:12px 14px;border:1px solid #78bdb7;border-left:5px solid #18835b;border-radius:11px;background:#edf9f6}
  .bulk-shift-bar strong{color:#124f49}.bulk-shift-bar span{color:#526b79;font-size:.84rem;flex:1;min-width:190px}
  .bulk-shift-bar .button{white-space:nowrap}.bulk-shift-bar .button:disabled{opacity:.5;cursor:not-allowed}
  #shifts.bulk-shift-active .editable-day{cursor:cell}
  #shifts.bulk-shift-active .editable-day:hover{background:#dff4ef!important;box-shadow:inset 0 0 0 2px #18835b}
  #shifts .editable-day.bulk-shift-selected{background:#d8f1eb!important;box-shadow:inset 0 0 0 3px #18835b!important}
  #shifts .editable-day.bulk-shift-selected:after{content:'✓';position:absolute;top:3px;right:4px;width:17px;height:17px;border-radius:50%;display:grid;place-items:center;background:#12694d;color:#fff;font-size:11px;font-weight:900}
  .bulk-shift-dialog{width:min(720px,calc(100% - 28px));max-height:92vh;border:0;border-radius:15px;padding:0;box-shadow:0 30px 90px rgba(0,0,0,.35)}
  .bulk-shift-dialog::backdrop{background:rgba(4,20,31,.55)}.bulk-shift-dialog form{padding:24px}
  .bulk-shift-summary{margin:0 0 16px;padding:12px 14px;border-radius:9px;background:#eef4f6;color:#526876;line-height:1.45}
  .bulk-shift-preview{margin-top:14px;padding:12px 14px;border-radius:9px;background:#eef4f6;color:#526876;font-size:.84rem;line-height:1.45}
  .bulk-shift-preview.amber{background:#fff4e1;color:#80550f}.bulk-shift-preview.red{background:#fdebed;color:#9f2934}
  .bulk-shift-errors{margin-top:12px;padding:12px 14px;border-radius:9px;background:#fdebed;color:#9f2934;font-size:.84rem}
  @media(max-width:760px){.bulk-shift-bar{align-items:stretch}.bulk-shift-bar span{flex-basis:100%}.bulk-shift-bar .button{flex:1}.bulk-shift-dialog form{padding:18px}}
 `;document.head.append(style);

 const heading=section.querySelector('.page-heading'),singleButton=heading?.querySelector('[data-open="variation"]');
 const toggle=document.createElement('button');toggle.type='button';toggle.id='bulkShiftToggle';toggle.className='button secondary bulk-shift-button';toggle.textContent='Modifica più turni';
 if(singleButton)singleButton.insertAdjacentElement('beforebegin',toggle);else heading?.append(toggle);

 const bar=document.createElement('div');bar.id='bulkShiftBar';bar.className='bulk-shift-bar';bar.hidden=true;
 const count=document.createElement('strong'),help=document.createElement('span');help.textContent='Seleziona le giornate, anche di persone e date differenti, quindi applica lo stesso turno a tutte.';
 const clear=document.createElement('button');clear.type='button';clear.className='button secondary';clear.textContent='Azzera selezione';
 const apply=document.createElement('button');apply.type='button';apply.className='button primary';apply.textContent='Applica modifica';apply.disabled=true;
 bar.append(count,help,clear,apply);document.getElementById('shiftPeriodMode')?.closest('.toolbar')?.insertAdjacentElement('afterend',bar);

 const dialog=document.createElement('dialog');dialog.id='bulkShiftDialog';dialog.className='bulk-shift-dialog';
 dialog.innerHTML=`<form id="bulkShiftForm">
  <div class="modal-head"><div><span class="eyebrow">Modifica multipla</span><h2>Applica lo stesso turno</h2></div><button type="button" class="icon-button" data-bulk-close aria-label="Chiudi">×</button></div>
  <p id="bulkShiftSummary" class="bulk-shift-summary"></p>
  <div class="form-grid">
   <label class="wide">Nuovo turno o giustificativo<select id="bulkShiftCode" required></select></label>
   <label>Ingresso effettivo<input id="bulkShiftStart" type="time"></label>
   <label>Uscita effettiva<input id="bulkShiftEnd" type="time"></label>
   <label class="wide">Motivazione comune<textarea id="bulkShiftReason" rows="3" placeholder="Esigenza operativa, sostituzione, guasto…"></textarea></label>
  </div>
  <div id="bulkShiftPreview" class="bulk-shift-preview" aria-live="polite"></div>
  <div id="bulkShiftErrors" class="bulk-shift-errors" hidden></div>
  <div class="modal-actions"><button type="button" class="button secondary" data-bulk-close>Annulla</button><button id="bulkShiftSave" type="submit" class="button primary">Salva tutte le variazioni</button></div>
 </form>`;
 document.body.append(dialog);
 const form=dialog.querySelector('#bulkShiftForm'),code=dialog.querySelector('#bulkShiftCode'),start=dialog.querySelector('#bulkShiftStart'),end=dialog.querySelector('#bulkShiftEnd'),reason=dialog.querySelector('#bulkShiftReason'),preview=dialog.querySelector('#bulkShiftPreview'),errors=dialog.querySelector('#bulkShiftErrors');

 function targetList(){return[...selected.values()].sort((a,b)=>a.date.localeCompare(b.date)||personName(a.personId).localeCompare(personName(b.personId),'it'));}
 function syncCells(){
  section.querySelectorAll('.editable-day[data-day-person][data-day-date]').forEach(cell=>{
   const chosen=selected.has(cellKey(cell));cell.classList.toggle('bulk-shift-selected',chosen);
   if(active){cell.tabIndex=0;cell.setAttribute('role','checkbox');cell.setAttribute('aria-checked',String(chosen));}
   else{cell.removeAttribute('tabindex');cell.removeAttribute('role');cell.removeAttribute('aria-checked');}
  });
 }
 function updateBar(){
  const total=selected.size,persons=new Set(targetList().map(item=>String(item.personId))).size;
  count.textContent=total?`${total} ${total===1?'cella selezionata':'celle selezionate'} · ${persons} ${persons===1?'persona':'persone'}`:'Nessuna cella selezionata';
  apply.disabled=!total;clear.disabled=!total;syncCells();
 }
 function clearSelection(){selected.clear();updateBar();}
 function setActive(value){
  active=Boolean(value);section.classList.toggle('bulk-shift-active',active);toggle.classList.toggle('active',active);toggle.textContent=active?'Termina selezione':'Modifica più turni';bar.hidden=!active;
  if(active){
   previousWeeklyMobile=section.dataset.mobileTable||'';previousMonthlyMobile=document.getElementById('shiftMonthlyPanel')?.dataset.umteMonthTable||'';
   section.dataset.mobileTable='yes';const monthlyPanel=document.getElementById('shiftMonthlyPanel');if(monthlyPanel)monthlyPanel.dataset.umteMonthTable='yes';
   const weeklyToggle=section.querySelector('.umte-mobile-view-toggle');if(weeklyToggle)weeklyToggle.textContent='Torna alle schede della squadra';
  }else{
   clearSelection();
   if(previousWeeklyMobile)section.dataset.mobileTable=previousWeeklyMobile;else delete section.dataset.mobileTable;
   const monthlyPanel=document.getElementById('shiftMonthlyPanel');if(monthlyPanel){if(previousMonthlyMobile)monthlyPanel.dataset.umteMonthTable=previousMonthlyMobile;else delete monthlyPanel.dataset.umteMonthTable;}
  }
  updateBar();
 }
 function toggleCell(cell){
  const personId=cell.dataset.dayPerson,date=cell.dataset.dayDate,key=cellKey(cell);if(!personId||!/^\d{4}-\d{2}-\d{2}$/.test(date))return;
  if(selected.has(key))selected.delete(key);else selected.set(key,{personId,date});updateBar();
 }
 function intercept(event){
  const cell=event.target.closest?.('.editable-day[data-day-person][data-day-date]');if(!active||!cell)return;
  event.preventDefault();event.stopPropagation();event.stopImmediatePropagation();toggleCell(cell);
 }
 weekly.addEventListener('click',intercept,true);monthly.addEventListener('click',intercept,true);
 [weekly,monthly].forEach(body=>body.addEventListener('keydown',event=>{const cell=event.target.closest?.('.editable-day[data-day-person][data-day-date]');if(active&&cell&&['Enter',' '].includes(event.key)){event.preventDefault();toggleCell(cell);}},true));
 new MutationObserver(syncCells).observe(weekly,{childList:true,subtree:true});new MutationObserver(syncCells).observe(monthly,{childList:true,subtree:true});

 function linkedErrors(targets){return targets.flatMap(target=>{
  const existing=(state.variations||[]).find(item=>String(item.personId)===String(target.personId)&&item.date===target.date);
  if(existing?.sourceLeaveId)return[`${personName(target.personId)} · ${target.date}: giornata collegata a ferie confermate; usa il piano ferie.`];
  if(existing?.sourceEventId)return[`${personName(target.personId)} · ${target.date}: giornata collegata a un corso o a una visita; modifica l’evento.`];
  return[];
 });}
 function buildBatch(targets,shift,actualStart,actualEnd,commonReason){
  const keys=new Set(targets.map(target=>`${target.personId}|${target.date}`)),original=state.variations||[],remaining=original.filter(item=>!keys.has(`${item.personId}|${item.date}`)),now=new Date().toISOString(),draft=[];
  for(const target of targets){
   const baseline=api.baselineRecord(target.personId,target.date);if(!baseline)continue;
   const existing=original.find(item=>String(item.personId)===String(target.personId)&&item.date===target.date);
   if(shift!==normalize(baseline.effective))draft.push({...(existing||{}),id:existing?.id||`VAR-${target.personId}-${target.date}`,personId:target.personId,personName:personName(target.personId),date:target.date,shift,actualStart,actualEnd,reason:commonReason,createdAt:existing?.createdAt||now,createdBy:existing?.createdBy||shared.user.name,updatedAt:now,updatedBy:shared.user.name,bulkUpdate:true});
  }
  state.variations=[...remaining,...draft];api.invalidateShiftIndexes();
  let evaluations=[];
  try{evaluations=targets.map(target=>({target,result:api.evaluate(target.personId,target.date,shift,actualStart,actualEnd)}));}
  finally{state.variations=original;api.invalidateShiftIndexes();}
  for(const item of draft){const result=evaluations.find(entry=>String(entry.target.personId)===String(item.personId)&&entry.target.date===item.date)?.result||{level:'green',detail:'Modifica multipla'};item.level=result.level;item.detail=result.detail;}
  return{next:[...remaining,...draft],draft,evaluations,removed:targets.length-draft.length};
 }
 const standbyMap={MF:'MF',G:'GR',RISE:'RISER',RGLS:'RGLSR',FE:'FER',C:'CR'};
 const standbyReverse=Object.fromEntries(Object.entries(standbyMap).map(([a,b])=>[b,a]));
 const eligible=id=>people().some(x=>String(x.id)===String(id));
 const flag=document.createElement('select');flag.id='bulkStandby';flag.innerHTML='<option value="">Modifica turno normalmente</option><option value="add">Aggiungi reperibilità mantenendo il turno</option><option value="remove">Rimuovi reperibilità mantenendo il turno</option>';
 const flagLabel=document.createElement('label');flagLabel.className='wide';flagLabel.textContent='Reperibilità';flagLabel.append(flag);code.closest('label').before(flagLabel);
 function standbyBatch(targets,mode){
  const original=state.variations||[],next=original.slice(),blocked=[];let changed=0;
  for(const t of targets){
   const r=api.record(t.personId,t.date),old=normalize(r?.effective),shift=mode==='add'?(standbyMap[old]|| (standbyReverse[old]?old:'')):(standbyReverse[old]||old);
   if(!eligible(t.personId)||!r||!shift){blocked.push(personName(t.personId)+' · '+t.date+': turno o profilo non compatibile');continue;}
   const i=next.findIndex(v=>String(v.personId)===String(t.personId)&&v.date===t.date),existing=next[i];
   if(old==='MF'){
    const change=api.mfStandbyChange(existing,r,mode,t.personId,t.date,personName(t.personId),shared.user.name);
    if(change.blocked)blocked.push(personName(t.personId)+' · '+t.date+': giornata vincolata');
    if(change.item){if(i>=0)next[i]=change.item;else next.push(change.item);changed++;}
    continue;
   }
   if(shift===old)continue;
   if(existing?.sourceLeaveId||existing?.sourceEventId|| (shift==='CR'&&api.congedoReperibilitaIssue(t.personId,t.date))){blocked.push(personName(t.personId)+' · '+t.date+': giornata vincolata');continue;}
   const item={...existing,personId:t.personId,personName:personName(t.personId),date:t.date,shift,actualStart:existing?.actualStart||r.actualStart||'',actualEnd:existing?.actualEnd||r.actualEnd||'',reason:existing?.reason||r.reason||'',updatedAt:new Date().toISOString(),updatedBy:shared.user.name};
   if(i>=0)next[i]=item;else next.push(item);changed++;
  }
  return {next,blocked,changed};
 }
 function updatePreview(){
  const targets=targetList(),shift=normalize(code.value);if(flag.value){code.disabled=start.disabled=end.disabled=reason.disabled=true;const b=standbyBatch(targets,flag.value);errors.hidden=!b.blocked.length;errors.textContent=b.blocked.join(' · ');preview.textContent=b.changed+' giornate da aggiornare, turni e orari mantenuti.';return b.blocked.length?null:b;}code.disabled=reason.disabled=false;if(!targets.length||!shift){preview.textContent='Seleziona almeno una giornata e un turno.';return null;}
  const isCongedoReperibile=shift==='CR';
  start.disabled=end.disabled=isCongedoReperibile;
  if(isCongedoReperibile)start.value=end.value='';
  const blocked=linkedErrors(targets);
  if(isCongedoReperibile&&!blocked.length){
   for(const target of targets){
    const issue=api.congedoReperibilitaIssue(target.personId,target.date);
    if(issue)blocked.push(`${personName(target.personId)} · ${target.date}: ${issue}`);
   }
  }
  errors.hidden=!blocked.length;errors.innerHTML=blocked.length?`<strong>Operazione bloccata</strong><ul>${blocked.map(item=>`<li>${escapeHtml(item)}</li>`).join('')}</ul>`:'';
  if(blocked.length){preview.className='bulk-shift-preview red';preview.textContent='Controlla le giornate indicate e aggiorna la selezione.';return null;}
  const batch=buildBatch(targets,shift,start.value,end.value,reason.value.trim()),red=batch.evaluations.filter(item=>item.result.level==='red').length,amber=batch.evaluations.filter(item=>item.result.level==='amber').length;
  preview.className='bulk-shift-preview '+(red?'red':amber?'amber':'');
  preview.innerHTML=`<strong>${targets.length} giornate → ${escapeHtml(shift)}</strong><br>${batch.draft.length} variazioni saranno registrate${batch.removed?' · '+batch.removed+' giornate torneranno al valore effettivo di base':''}.${red||amber?`<br>${red} controlli critici · ${amber} avvisi: il salvataggio resta consentito come nella modifica singola.`:isCongedoReperibile?'<br>La reperibilità resta attiva nelle giornate di congedo.':'<br>Controlli automatici senza avvisi.'}`;
  return batch;
 }
 function openDialog(){
  if(!selected.size)return;flag.value='';flagLabel.hidden=!targetList().every(t=>eligible(t.personId));const source=document.getElementById('variationShift');code.innerHTML=source?.innerHTML||'';code.value=source?.value||code.querySelector('option')?.value||'';start.value='';end.value='';reason.value='';errors.hidden=true;
  const targets=targetList(),persons=new Set(targets.map(item=>String(item.personId))).size;dialog.querySelector('#bulkShiftSummary').textContent=`${targets.length} giornate selezionate · ${persons} ${persons===1?'persona':'persone'} · la stessa modifica verrà applicata a tutte.`;
  updatePreview();dialog.showModal();
 }
 toggle.addEventListener('click',()=>setActive(!active));clear.addEventListener('click',clearSelection);apply.addEventListener('click',openDialog);
 dialog.querySelectorAll('[data-bulk-close]').forEach(button=>button.addEventListener('click',()=>dialog.close()));[code,start,end,flag].forEach(input=>input.addEventListener('change',updatePreview));reason.addEventListener('input',updatePreview);
 form.addEventListener('submit',event=>{
  event.preventDefault();if(!allowedRoles.has(window.UMTE_SHARED?.user?.role)||!api.can?.('variation'))return;
  const targets=targetList(),shift=normalize(code.value);if(flag.value){const b=updatePreview();if(!b)return;state.variations=b.next;api.invalidateShiftIndexes();api.audit?.('Presenze','Reperibilità multipla',String(b.changed));api.persist();dialog.close();setActive(false);api.renderAll?.();return;}if(!targets.length||!shift)return;
  for(const target of targets)if(window.UMTE_LEAVE_GUARD&&!window.UMTE_LEAVE_GUARD(target.personId,target.date,shift))return;
  const batch=updatePreview();if(!batch)return;
  state.variations=batch.next;
  api.audit?.('Presenze','Modifica multipla turni',`${targets.length} giornate · ${new Set(targets.map(item=>String(item.personId))).size} persone · turno ${shift}`);
  api.persist();dialog.close();clearSelection();setActive(false);api.renderAll?.();api.toast?.(`${targets.length} giornate aggiornate: verifica la conferma di salvataggio online`);
 });
 const resetControls=['shiftPeriodMode','weekPicker','shiftNucleus','shiftTeam','shiftView','monthPicker','monthNucleus','monthTeam'];
 resetControls.forEach(id=>document.getElementById(id)?.addEventListener('change',()=>{if(active)clearSelection();},true));
 ['shiftSearch','monthSearch'].forEach(id=>document.getElementById(id)?.addEventListener('input',()=>{if(active)clearSelection();},true));
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&active&&!dialog.open)setActive(false);});
 updateBar();
})();
