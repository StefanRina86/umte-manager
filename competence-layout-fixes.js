/* Modulo competenze: struttura leggibile anche con più voci selezionate.
 * Interfaccia soltanto, non altera registrazioni né permessi.
 */
(()=>{
'use strict';
const style=document.createElement('style');
style.id='umteCompetenceLayout20261123';
style.textContent=`
#competenceDialog{width:min(1000px,96vw)!important;max-width:96vw!important;max-height:94dvh!important;overflow-y:auto!important}
#competenceDialog #competenceForm{display:grid;gap:13px;min-width:0}
#competenceDialog .competence-fieldset{min-width:0;padding:14px;border-radius:12px}
#competenceDialog .competence-options{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:10px!important}
#competenceDialog .competence-card{min-width:0!important;align-items:center;gap:8px}
#competenceDialog .competence-card label{min-width:0}
#competenceDialog .conditional-details{width:100%!important;min-width:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:12px;padding:15px;border:1px solid #cbdde5;border-radius:11px;background:#f7fafc}
#competenceDialog .conditional-details.three{grid-template-columns:repeat(3,minmax(0,1fr))!important}
#competenceDialog .conditional-details[hidden]{display:none!important}
#competenceDialog .conditional-details label{min-width:0;display:grid;align-content:start;gap:5px}
#competenceDialog .conditional-details input,#competenceDialog .conditional-details select,#competenceDialog .conditional-details textarea{width:100%;min-width:0}
#competenceDialog #callDetails label.span-2{grid-column:span 2}
#competenceDialog .selection-summary{display:grid;gap:6px;padding:12px;border:1px solid #bcd5df;border-radius:10px;background:#eff7fb}
#competenceDialog .modal-actions{position:sticky;bottom:0;background:#fff;padding:14px 0;margin:0;border-top:1px solid #dce6ec;z-index:5}
#activityDialog .fieldset-help.umte-support-agreement{display:block;border-left:3px solid #277c9e;padding:10px 12px;background:#edf6fa;border-radius:6px}
@media(max-width:680px){#competenceDialog .competence-options{grid-template-columns:1fr!important}#competenceDialog .conditional-details,#competenceDialog .conditional-details.three{grid-template-columns:1fr!important}#competenceDialog #callDetails label.span-2{grid-column:auto}#competenceDialog .modal-actions{flex-wrap:wrap}}
`;
document.head.append(style);
function reflectCertification(){
 const rows=document.querySelectorAll('#competenceBody tr');
 const records=new Map((window.UMTELeave?.state?.competencies||[]).map(c=>[String(c.id),c]));
 for(const row of rows){
  const key=row.querySelector('[data-edit-competence]')?.getAttribute('data-edit-competence');
  if(!key)continue;
  const record=records.get(String(key)),badge=row.querySelector('td:nth-child(6) .status');
  if(!record||!badge)continue;
  const label=record.status==='approved'?'Certificata':record.status==='imported'?'Storico importato':'Da sincronizzare';
  if(badge.textContent!==label)badge.textContent=label;
  const updated=row.querySelector('td:nth-child(6) .cell-meta');
  if(updated&&record.status==='approved'&&record.approvedBy){const info='Certificata da '+record.approvedBy;if(!updated.textContent.includes(info))updated.textContent=info;}
 }
}
const table=document.getElementById('competenceBody');
if(table){let scheduled=false;new MutationObserver(()=>{if(scheduled)return;scheduled=true;queueMicrotask(()=>{scheduled=false;reflectCertification();});}).observe(table,{childList:true,subtree:true});reflectCertification();}
document.addEventListener('umte-render',reflectCertification);


/* Compact archive: keep native data and delegated actions; only change presentation. */
const compactOpenIds=new Set();
function compactArchive(){
 const body=document.getElementById('competenceBody'),section=document.getElementById('competencies');
 if(!body||!section)return;
 const table=body.closest('table');if(!table)return;
 const headers=table.tHead?.rows[0]?.cells;
 if(!headers||headers.length!==9)return;
 const records=new Map((window.UMTELeave?.state?.competencies||[]).map(r=>[String(r.id),r]));
 const node=(tag,value,cls)=>{const n=document.createElement(tag);if(value!==undefined)n.textContent=String(value);if(cls)n.className=cls;return n;};
 const statusText=r=>({approved:'Certificata',imported:'Storico importato',rejected:'Respinta',pending:'Da sincronizzare'}[r.status]||'Stato non indicato');
 const fields={
  travel:[['travelDetails','Dettaglio trasferta']],
  night:[['nightHours','Ore notturne']],
  standby:[['standbyType','Tipo di giornata',v=>({work:'Giorno lavorativo',rest:'Giorno di riposo'}[v]||v)]],
  call:[['callDutyType','Tipo chiamata',v=>({R:'Reperibilità',D:'Disponibilità'}[v]||v)],['callPhonogram','Chiamato da / fonogramma'],['callTime','Ora chiamata'],['callStart','Inizio intervento'],['callEnd','Rientro'],['callVehicle','Tipo auto'],['callReason','Motivazione'],['callLocation','Località / tratta'],['callKmDue','Spettano i chilometri',v=>v?'Sì':'No'],['callKm','Km riconosciuti']],
  overtime:[['overtimeStart','Dalle'],['overtimeEnd','Alle'],['overtimeReason','Motivazione']],
  superior:[['superiorDetails','Dettaglio'],['superiorNotes','Annotazioni']]
 };
 const types={travel:'Trasferta',line:'Indennità di linea',night:'Cantiere notturno',tunnel:'Indennità galleria',standby:'Reperibilità',call:'Chiamata / intervento',overtime:'Straordinario',superior:'Mansione superiore'};
 const legacy=r=>({travel:r.travel||r.travelDetails,line:r.line,night:r.nightSite||Number(r.nightHours)>0,tunnel:r.tunnel,standby:r.standby,call:r.physicalCall||r.callTime,overtime:r.overtimeStart||r.overtimeEnd,superior:r.superiorDuty||r.superiorReplacement||r.superiorDetails});
 function pair(dl,label,value){
  if(value===undefined||value===null||value===''||typeof value==='object')return;
  const item=node('div');item.append(node('dt',label),node('dd',value));dl.append(item);
 }
 const opened=compactOpenIds;
 for(const row of body.rows){
  if(row.dataset.compactId||row.cells.length!==9)continue;
  const id=row.dataset.competenceRecord||row.querySelector('[data-edit-competence]')?.dataset.editCompetence||row.querySelector('[data-iman-competence]')?.dataset.imanCompetence;
  const r=records.get(String(id));
  if(!r)continue;
  const [date,person,nucleus,kind,deadline,cert,source,iman,actions]=row.cells;
  row.dataset.compactId=String(id);
  const oldMeta=person.querySelector('.cell-meta');
  if(oldMeta)oldMeta.hidden=true;
  person.append(node('small',nucleus.textContent.trim(),'umte-comp-nucleus'));
  if(/^\d{4}-\d{2}-\d{2}$/.test(r.date||''))date.textContent=r.date.split('-').reverse().join('/');
  const details=node('details',undefined,'umte-comp-details');
  details.open=opened.has(String(id));
  details.addEventListener('toggle',()=>{if(details.open)opened.add(String(id));else opened.delete(String(id));});
  const summary=node('summary');
  const selected=Object.entries(r.allowances||legacy(r)).filter(([,v])=>Boolean(v)).map(([k])=>k);
  const labels=node('span',undefined,'umte-comp-types');
  if(selected.length)selected.forEach(k=>labels.append(node('span',types[k]||k,'umte-comp-type')));
  else labels.append(node('span',kind.textContent.trim()||'Competenza','umte-comp-type'));
  summary.append(labels,node('span','Dettaglio','umte-comp-link'));details.append(summary);
  const content=node('div',undefined,'umte-comp-content');
  for(const key of selected){
   const block=node('section',undefined,'umte-comp-block');block.append(node('strong',types[key]||key));
   const dl=node('dl');
   for(const [prop,label,format] of fields[key]||[]){const value=r[prop];if(value!==undefined&&value!==null&&value!=='')pair(dl,label,format?format(value):value);}
   if(key==='overtime'&&/^\d{2}:\d{2}$/.test(r.overtimeStart||'')&&/^\d{2}:\d{2}$/.test(r.overtimeEnd||'')){const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3));const d=(minutes(r.overtimeEnd)-minutes(r.overtimeStart)+1440)%1440;pair(dl,'Durata',Math.floor(d/60)+' h '+String(d%60).padStart(2,'0')+' min');}
   if(key==='superior'&&r.superiorReplacement){const v=r.superiorReplacement;for(const [p,l] of Object.entries({replacementName:'Dipendente sostituito',replacementRole:'Mansione del sostituito',actingRole:'Mansione svolta',motive:'Motivo',reference:'Autorizzazione'}))pair(dl,l,v[p]);}
   if(dl.children.length)block.append(dl);
   content.append(block);
  }
  const meta=node('section',undefined,'umte-comp-block');meta.append(node('strong','Registrazione'));
  const dl=node('dl');pair(dl,'Scadenza',deadline.textContent.trim());pair(dl,'Stato',statusText(r));pair(dl,'Origine',source.textContent.trim());pair(dl,'Registrato da',r.updatedBy||r.createdBy);pair(dl,'Ultimo aggiornamento',r.updatedAt?new Date(r.updatedAt).toLocaleString('it-IT'):undefined);pair(dl,'Certificata da',r.approvedBy);pair(dl,'Aggiornamento iMAN',r.imanUpdatedBy);pair(dl,'Note',r.notes);
  meta.append(dl);content.append(meta);
  // Move, rather than clone, original controls so existing listeners and role checks remain intact.
  if(actions.querySelector('button')){const group=node('div',undefined,'umte-comp-actions');while(actions.firstChild)group.append(actions.firstChild);content.append(group);}
  details.append(content);kind.replaceChildren(details);
  iman.classList.add(r.imanRegistered===true?'umte-comp-done':'umte-comp-pending');
  if(r.status&&r.status!=='approved'&&r.status!=='imported')iman.append(node('small',statusText(r),'umte-comp-cert'));
 }
 // Do not hide any cell if a future incompatible row cannot be resolved.
 const visible=[...body.rows].filter(row=>row.cells.length===9);
 if(visible.some(row=>!row.dataset.compactId))return;
 table.classList.add('umte-competence-compact');
 headers[1].textContent='Dipendente / nucleo';headers[3].textContent='Competenze';headers[7].textContent='iMAN';
 for(const i of [2,4,5,6,8])headers[i].classList.add('umte-comp-hidden');
 for(const row of visible)for(const i of [2,4,5,6,8])row.cells[i].classList.add('umte-comp-hidden');
 const empty=body.querySelector('td[colspan]');if(empty)empty.colSpan=4;
 let count=section.querySelector('#umteCompCount');
 if(!count){count=node('div',undefined,'umte-comp-count');count.id='umteCompCount';count.setAttribute('role','status');table.closest('.table-panel')?.before(count);}
 const done=visible.filter(row=>records.get(row.dataset.compactId)?.imanRegistered===true).length;
 const summary=visible.length+' registrazioni visualizzate · '+(visible.length-done)+' da inserire in iMAN · '+done+' inserite';
 if(count.textContent!==summary)count.textContent=summary;
 const notice=section.querySelector(':scope > .notice');
 if(notice&&!notice.closest('details')){const fold=node('details',undefined,'umte-comp-rule');fold.append(node('summary','Regola settimanale'));notice.before(fold);fold.append(notice);}
}
const compactStyle=document.createElement('style');compactStyle.textContent=`
#competencies .umte-comp-count{padding:10px 0;color:#526c79;font-size:.86rem;font-weight:650}
#competencies .umte-comp-rule{margin:8px 0;color:#526c79;font-size:.85rem}
#competencies .umte-comp-rule summary{cursor:pointer}
#competencies .umte-competence-compact{width:100%!important;min-width:0!important;table-layout:auto!important}
#competencies .umte-competence-compact .umte-comp-hidden{display:none!important}
#competencies .umte-competence-compact td{white-space:normal!important;vertical-align:top;padding:12px 10px;overflow-wrap:anywhere}
#competencies .umte-competence-compact td:nth-child(1){white-space:nowrap!important;width:108px}
#competencies .umte-competence-compact td:nth-child(2){min-width:130px}
#competencies .umte-competence-compact td:nth-child(4){width:53%}
#competencies .umte-competence-compact td:nth-child(8){min-width:120px}
#competencies .umte-comp-nucleus,#competencies .umte-comp-cert{display:block;color:#637987;font-size:.76rem;margin-top:4px}
#competencies .umte-comp-details{min-width:0}
#competencies .umte-comp-details>summary{display:flex;align-items:center;justify-content:space-between;gap:8px;cursor:pointer;list-style:none}
#competencies .umte-comp-details>summary::-webkit-details-marker{display:none}
#competencies .umte-comp-types{display:flex;flex-wrap:wrap;gap:5px}
#competencies .umte-comp-type{background:#e9f2f6;border:1px solid #d5e5eb;color:#17445c;border-radius:6px;padding:4px 7px;font-size:.78rem;font-weight:650}
#competencies .umte-comp-link{color:#17659a;font-size:.78rem;font-weight:700;white-space:nowrap}
#competencies .umte-comp-link:after{content:' +'}
#competencies .umte-comp-details[open] .umte-comp-link:after{content:' −'}
#competencies .umte-comp-content{display:grid;gap:8px;margin-top:10px}
#competencies .umte-comp-block{border:1px solid #dce5ea;background:#f7fafb;border-radius:8px;padding:10px;min-width:0}
#competencies .umte-comp-block>strong{font-size:.82rem}
#competencies .umte-comp-block dl{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;margin:6px 0 0}
#competencies .umte-comp-block dt{font-size:.7rem;color:#637987}
#competencies .umte-comp-block dd{margin:2px 0 0;font-size:.8rem;white-space:pre-wrap;overflow-wrap:anywhere}
#competencies .umte-comp-actions .table-actions{display:flex;flex-wrap:wrap;justify-content:flex-start;gap:5px}
#competencies td.umte-comp-done{color:#176b46;font-weight:700}
#competencies td.umte-comp-pending{color:#94630f;font-weight:700}
@media(max-width:820px){
#competencies .umte-competence-compact,#competencies .umte-competence-compact tbody{display:block!important;width:100%!important;min-width:0!important}
#competencies .umte-competence-compact thead{display:none!important}
#competencies .umte-competence-compact tbody tr{display:grid!important;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px;padding:12px;margin:8px 0;border:1px solid #dce5ea;border-radius:10px;background:#fff}
#competencies .umte-competence-compact tbody td:not(.umte-comp-hidden){display:block!important;width:auto!important;min-width:0!important;max-width:none!important;padding:0!important;border:0!important;background:transparent!important}
#competencies .umte-competence-compact tbody td:nth-child(1){grid-column:2;grid-row:1;text-align:right;font-size:.83rem;color:#526c79}
#competencies .umte-competence-compact tbody td:nth-child(2){grid-column:1;grid-row:1}
#competencies .umte-competence-compact tbody td:nth-child(4),#competencies .umte-competence-compact tbody td:nth-child(8),#competencies .umte-competence-compact tbody td[colspan]{grid-column:1/-1}
#competencies .umte-competence-compact tbody td[colspan]{grid-row:auto;text-align:left}
#competencies .umte-competence-compact tbody td:nth-child(8){border-top:1px solid #e6edf0!important;padding-top:8px!important}
#competencies .umte-comp-block dl{grid-template-columns:1fr}
}`;
document.head.append(compactStyle);
const compactBody=document.getElementById('competenceBody');
if(compactBody){
 let queued=false;const refresh=()=>{if(queued)return;queued=true;queueMicrotask(()=>{queued=false;compactArchive();});};
 new MutationObserver(refresh).observe(compactBody,{childList:true});
 document.addEventListener('umte-render',refresh);
 compactArchive();
}

const note=document.getElementById('activityNotes');
if(note&&!document.getElementById('umteSupportAgreementHint')){
 const info=document.createElement('p');info.id='umteSupportAgreementHint';info.className='fieldset-help umte-support-agreement';
 info.textContent='Se il CT utilizza personale di un altro nucleo, registra nelle Note operative “Supporto concordato con [nome referente]”, dopo aver verificato la disponibilità. I dati saranno tracciati nell’attività.';
 note.closest('label')?.after(info);
}
})();
