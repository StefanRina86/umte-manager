/* Scadenze amministrative dell'agenda VI.ME. Le certificazioni operative sono un archivio distinto. */
(function(root,factory){
 const rules=factory();
 if(typeof module==='object'&&module.exports){module.exports=rules;return;}
 if(root.UMTE_SHARED?.user?.role!=='owner')return;
 const host=document.querySelector('#personnelEvents .heading-actions');
 if(!host)return;

 const node=(tag,text,className)=>{
  const element=document.createElement(tag);
  if(text)element.textContent=text;
  if(className)element.className=className;
  return element;
 };
 const open=node('button','Scadenze visite','button secondary');open.type='button';open.id='openMedicalDeadlines';
 const dialog=node('dialog','','modal large');dialog.id='medicalDeadlinesDialog';dialog.setAttribute('aria-labelledby','medicalDeadlinesTitle');
 const title=node('h2','Scadenze dell’agenda visite');title.id='medicalDeadlinesTitle';
 const close=node('button','Chiudi','button secondary');close.type='button';close.onclick=()=>dialog.close();
 const head=node('div','','modal-head');head.append(title,close);
 const info=node('p','', 'fieldset-help');info.setAttribute('role','status');
 const filters=node('div','','toolbar');
 const search=node('input');search.type='search';search.placeholder='Cerca dipendente o nucleo';search.setAttribute('aria-label','Cerca dipendente o nucleo');
 const status=node('select');status.setAttribute('aria-label','Stato della scadenza');
 for(const [key,label] of [['','Tutte le scadenze'],['expired','Scadute'],['soon','Entro 30 giorni'],['current','Oltre 30 giorni']]){
  status.add(new Option(label,key));
 }
 filters.append(search,status);
 const table=node('table'),tableHead=node('thead'),headers=node('tr'),body=node('tbody');
 for(const label of ['Dipendente','Nucleo','Voce','Scadenza','Stato']){
  const th=node('th',label);th.scope='col';headers.append(th);
 }
 tableHead.append(headers);table.append(tableHead,body);
 const scroll=node('div','','table-scroll');scroll.style.maxHeight='60vh';scroll.style.overflow='auto';scroll.append(table);
 dialog.append(head,info,filters,scroll);document.body.append(dialog);host.prepend(open);

 const isoToday=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const fmt=date=>date.split('-').reverse().join('/');
 function render(){
  const snap=root.UMTEAuthorizedState?.get();
  if(snap?.user?.role!=='owner'||!snap.data){dialog.close();body.replaceChildren();return;}
  const rows=rules.collect(snap.data,isoToday()),out=rules.filter(rows,search.value,status.value);
  const expired=rows.filter(row=>row.status==='expired').length,soon=rows.filter(row=>row.status==='soon').length;
  info.textContent=rows.length+' scadenze · '+expired+' scadute · '+soon+' entro 30 giorni';
  body.replaceChildren();
  for(const row of out){
   const tr=node('tr');
   const label=row.status==='expired'?'Scaduta':row.days===0?'Oggi':row.status==='soon'?'Entro 30 giorni':'Futura';
   const badge=node('span',label,'status '+({expired:'red',soon:'amber',current:'green'}[row.status]));
   for(const value of [row.name,row.nucleus,row.label,fmt(row.due)])tr.append(node('td',value));
   const cell=node('td');cell.append(badge);tr.append(cell);body.append(tr);
  }
  if(!out.length){const tr=node('tr'),td=node('td','Nessuna scadenza per i filtri selezionati.');td.colSpan=5;tr.append(td);body.append(tr);}
 }
 open.onclick=()=>{if(root.UMTEAuthorizedState?.get()?.user?.role==='owner'){dialog.showModal();render();}};
 for(const event of ['input','change'])filters.addEventListener(event,render);
 document.addEventListener('umte:data-changed',()=>{if(dialog.open)render();});
 dialog.addEventListener('close',()=>body.replaceChildren());
})(typeof self!=='undefined'?self:globalThis,function(){
 'use strict';
 const labels={
  segnalamento:'Visita ex Disp. 55/06',condotta:'Visita D.Lgs. 247/10',ue995:'Visita Reg. UE 995/15',
  alcool:'Visita alcool / SSP',vaccinazione:'Scadenza vaccinazione',vdt:'Visita videoterminale',
  notturno:'Visita lavoro notturno',rumore:'Visita rumore',quota:'Visita lavori in quota',sicurezza:'Visita sicurezza sul lavoro'
 };
 const stamp=date=>{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date||''))return NaN;
  const d=new Date(date+'T00:00:00Z');
  return Number.isNaN(d.getTime())||d.toISOString().slice(0,10)!==date?NaN:d.getTime();
 };
 function collect(data,today){
  const asOf=stamp(today);
  if(!Number.isFinite(asOf))return [];
  const people=new Map((data.peopleRecords||[]).filter(p=>p?.active!==false).map(p=>[String(p.id),p]));
  const rows=[];
  for(const entry of data.medicalDeadlines||[]){
   const person=people.get(String(entry?.personId)),due=stamp(entry?.due),label=Object.hasOwn(labels,entry?.kind)?labels[entry.kind]:'';
   if(!person||!label||!Number.isFinite(due))continue;
   const days=Math.round((due-asOf)/86400000);
   rows.push({name:person.displayName,nucleus:person.nucleus,label,due:entry.due,days,status:days<0?'expired':days<=30?'soon':'current'});
  }
  return rows.sort((a,b)=>a.due.localeCompare(b.due)||String(a.name).localeCompare(String(b.name),'it')||a.label.localeCompare(b.label,'it'));
 }
 function filter(rows,query,status){
  const q=String(query||'').trim().toLowerCase();
  return rows.filter(r=>(!status||r.status===status)&&(!q||[r.name,r.nucleus,r.label].join(' ').toLowerCase().includes(q)));
 }
 return {collect,filter};
});
