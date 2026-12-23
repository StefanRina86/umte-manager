(function(root){root.UMTECourseCandidates=(function engine(){
 const rules={
 'MI.EN.OP':[[]],'MI.EN.QP.OP/AV-AC':[['MI.EN.OP']], 'MI.EN.QP.OP/DIA':[['MI.EN.OP@12e']], 'MI.EN.QP.OP/LC':[['MI.EN.OP@6e']], 'MI.EN.QP.OP/SSE':[['MI.EN.OP@6e']], 'MI.EN.QP.OP/LC 25 kV':[['MI.EN.QP.OP/LC']], 'MI.EN.QP.OP/SSE 25 kV':[['MI.EN.QP.OP/SSE']], 'MI.EN.QP.OP/CONFINE':[['MI.EN.QP.OP/LC'],['MI.EN.QP.OP/SSE']], 'MI.EN.QP.OP/CONF. DOTE':[['MI.EN.QP.OP/SSE']], 'MI.EN.QP.OP/LP':[['MI.EN.QP.OP/LC'],['MI.EN.QP.OP/SSE']], 'MI.EN.QP.OP/LFM-MT-GAL':[['MI.EN.OP@6e'],['MI.IS.MAN']], 'MI.EN.QP.MAN/LC':[['MI.EN.QP.OP/LC@6']], 'MI.EN.QP.MAN/SSE':[['MI.EN.QP.OP/SSE@6']], 'MI.EN.DOTE':[[]], 'MI.EN.QP/DOTE 25kV':[['MI.EN.DOTE']], 'MI.EN.QP/DPRET':[['MI.EN.DOTE'],['MI.EN.QP.OP/SSE']], 'MI.OPC.QP.OP/Guida MDO':[['MI.ARM.OP'],['MI.EN.OP'],['MI.IS.OP'],['MI.TLC.OP']], 'MI.OPC.QP.OP/Guida MDO TE':[['MI.OPC.QP.OP/Guida MDO']], 'MI.OPC.QP.OP/METT':[['MI.ARM.OP'],['MI.IS.OP'],['MI.TLC.OP']], 'MI.OPC.QP.OP/METT 25kV':[['MI.OPC.QP.OP/METT']], 'MI.OPC.OP':[['MI.ARM.OP@6e'],['MI.EN.QP.OP/LC'],['MI.EN.QP.OP/SSE'],['MI.EN.QP.OP/LFM-MT-GAL'],['MI.IS.MAN'],['MI.TLC.OP@9t']], 'MI.OPC.OP/SIPAC':[['MI.OPC.OP@6']], 'MI.OPC.OP/Confini':[['MI.OPC.OP']], 'MI.OPC.OP/ Dispositivi di emergenza':[['MI.OPC.OP']], 'MI.OPC.QP.OP/T.T. Base':[['MI.OPC.OP','MI.OPC.QP.OP/METT']], 'MI.OPC.QP.OP/T.T. Base 25 kV':[['MI.OPC.OP','MI.OPC.QP.OP/METT 25kV']], 'MI.OPC.QP.OP/Scorta MDO':[['MI.OPC.OP']], 'MI.OPC.QP.OP/Scorta MDO Confini':[['MI.OPC.QP.OP/Scorta MDO']], 'MI.OPC.QP.OP/Scorta MDO TE':[['MI.OPC.QP.OP/Scorta MDO']], 'MI.OPC.QP.OP/Gestore TWS':[['MI.OPC.OP']], 'MI.OPC.QP.OP/Progettista TWS':[['MI.OPC.QP.OP/Gestore TWS']], 'MI.CEI':[[]]};
 const dateOk=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d+'T12:00Z').toISOString().slice(0,10)===d;
 const plus=(d,m)=>{const [y,mo,day]=d.split('-').map(Number),x=new Date(Date.UTC(y,mo-1+m,1,12));x.setUTCDate(Math.min(day,new Date(Date.UTC(x.getUTCFullYear(),x.getUTCMonth()+1,0)).getUTCDate()));return x.toISOString().slice(0,10);};
 const normalized=v=>String(v||'').normalize('NFKC').trim().toUpperCase().replace(/\s+/g,' ');
 const dateLabel=d=>d.split('-').reverse().join('/');
 // An existing qualification record is mandatory. A passed final exam or specific
 // historical maintenance record supplies dated evidence of possession, not an official certificate date.
 function possessionEvidence(person,c,rr,training){
  const explicit=rr.map(v=>v.acquiredOn).filter(dateOk).sort();
  if(explicit.length)return {date:explicit[0],source:'conseguimento registrato'};
  if(!rr.length)return null;
  const code=normalized(c),exam=[],maintenance=[];
  for(const record of training||[]){
   if(String(record.personId)!==String(person.id)||!dateOk(record.to))continue;
   const title=normalized(record.title),kind=normalized(record.kind),outcome=normalized(record.outcome);
   const exactFinal=title.startsWith(code+'_TP_');
   const historicLC=code==='MI.EN.QP.OP/LC'&&title==='RUOLO OPERATORE ENERGIA CONTESTO OPERATIVO LINEA DI CONTATTO_TIROCINIO';
   if((exactFinal||historicLC)&&kind==='ESAME'&&outcome==='IDONEO')exam.push(record.to);
   // LC-specific MC, not generic EN training, is a conservative "possessed by" date.
   if(code==='MI.EN.QP.OP/LC'&&title.startsWith('MI_EN_LC_MANTENIMENTO_COMPETENZE_')&&kind==='EDIZIONE'&&outcome==='FREQUENT. CON SUCCESSO')maintenance.push(record.to);
  }
  if(exam.length)return {date:exam.sort()[0],source:'esame finale di tirocinio idoneo (libretto formativo)'};
  if(maintenance.length)return {date:maintenance.sort()[0],source:'MC LC storico (libretto formativo; possesso già documentato)'};
  return null;
 }
 function evaluate(person,code,asOf,Q,validityState,training=[]){
  if(person.active===false)return {state:'excluded',reason:'Non in servizio'};
  const matches=(a,b)=>Q.matches(a,b);
  const records=c=>(person.validities||[]).filter(v=>matches(v.code,c));
  const owned=c=>records(c).length>0||(person.skills||[]).some(s=>{const x=Q.skill(s).code;return x&&matches(x,c);});
  if(owned(code)||(code==='MI.OPC.QP.OP/METT'&&owned('MI.EN.OP')))return {state:'owned',reason:'Già posseduta o compresa nel percorso'};
  const options=rules[code];if(!options)return {state:'pending',reason:'Regola non configurata'};
  function req(token){
   const [c,term]=token.split('@');let rr=records(c);
   if(c==='MI.OPC.QP.OP/METT'&&owned('MI.EN.OP'))rr=rr.concat(records('MI.EN.OP'));
   if(!owned(c)&&!(c==='MI.OPC.QP.OP/METT'&&owned('MI.EN.OP')))return [2,'Manca '+c];
   if(rr.some(v=>validityState(v,asOf)==='expired'))return [2,'Scaduta/KO: '+c];
   let evidence='';
   if(term){
    const months=parseInt(term,10);
    if(term.endsWith('t'))return [1,'Anzianità del contesto TLC non documentata'];
    const exercise=term.endsWith('e'),ds=exercise?rr.map(v=>v.documentedExerciseSince).filter(dateOk).sort():[];
    const proof=exercise?(ds.length?{date:ds[0],source:'esercizio documentato'}:null):possessionEvidence(person,c,rr,training);
    if(!proof)return [1,months+' mesi di '+(exercise?'esercizio documentato':'possesso')+' non attestati: '+c];
    const mature=plus(proof.date,months);
    evidence=c+' · '+proof.source+': '+dateLabel(proof.date)+' · '+months+' mesi dal '+dateLabel(mature);
    if(mature>asOf)return [2,'Requisito temporale non maturato: '+evidence];
   }
   if(!rr.some(v=>['valid','expiring'].includes(validityState(v,asOf))))return [1,'Validità formale non completa: '+(evidence||c)];
   return [0,evidence||c];
  }
  const scores=options.map(group=>{const rs=group.map(req);return{score:Math.max(0,...rs.map(x=>x[0])),reason:rs.map(x=>x[1]).join(' · ')}}).sort((a,b)=>a.score-b.score);
  const best=scores[0];
  return {state:['candidate','pending','excluded'][best.score],reason:best.reason||'Nessuna propedeuticità specifica'};
 }
 const cidRank=p=>{const s=String(p.id??'').trim();return /^\d+$/.test(s)&&Number.isSafeInteger(Number(s))&&Number(s)>0?Number(s):Infinity;};
 const sort=(a,b)=>{const da=cidRank(a.person),db=cidRank(b.person);return (da===db?0:da-db)||String(a.person.displayName).localeCompare(String(b.person.displayName),'it');};
 return {evaluate,sort,dateOk,rules,possessionEvidence};
})();})(typeof window==='undefined'?globalThis:window);

(function(){
 if(typeof document==='undefined')return;
 const api=window.UMTELeave,N=window.UMTE_NORMATIVE,Q=window.UMTEQualifications,V=window.UMTEScadenzeMotore,E=window.UMTECourseCandidates;
 const panel=document.getElementById('peopleOperationalPanel');if(!panel||!api?.can('adminManage')||!N||!Q||!V||!E)return;
 const el=(tag,t)=>{const x=document.createElement(tag);if(t!==undefined)x.textContent=t;return x;};
 const box=el('details');box.id='umteCourseCandidates';box.className='qualifications-declared';box.open=true;box.append(el('summary','Candidati ai corsi · verifica propedeuticità SAMAC'));
 const bar=el('div');bar.className='toolbar';
 function field(label,control){const l=el('label',label);l.append(control);bar.append(l);control.addEventListener('change',render);return control;}
 const course=field('Corso RFI',el('select'));course.add(new Option('Seleziona il corso',''));for(const p of N.programs||[])if(E.rules[p.code])course.add(new Option(p.label+' · '+p.code,p.code));
 const date=field('Data inizio corso',el('input'));date.type='date';const now=new Date();date.value=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
 const nucleus=field('Nucleo',el('select'));nucleus.add(new Option('Tutti',''));for(const n of [...new Set(api.people().map(p=>p.nucleus).filter(Boolean))].sort())nucleus.add(new Option(n,n));
 const profile=field('Qualifica',el('select'));profile.add(new Option('Tutte',''));for(const q of [...new Set(api.people().map(p=>p.qualification).filter(Boolean))].sort())profile.add(new Option(q,q));
 const state=field('Esito',el('select'));for(const [v,t] of [['candidate','Candidati'],['all','Tutti gli esiti'],['pending','Requisiti mancanti di evidenza'],['excluded','Non eleggibili'],['owned','Già abilitati']])state.add(new Option(t,v));
 const info=el('p'),counts=el('p'),scroll=el('div'),table=el('table');scroll.className='table-scroll';scroll.style.maxHeight='520px';scroll.append(table);box.append(bar,info,counts,scroll);panel.prepend(box);
 const events=document.getElementById('personnelEvents');if(events){const shortcut=el('button','Trova candidati ai corsi');shortcut.type='button';shortcut.className='button secondary';shortcut.onclick=()=>{document.querySelector('[data-view="people"]')?.click();const area=document.getElementById('peopleAreaMode');if(area){area.value='operational';area.dispatchEvent(new Event('change'));}box.open=true;box.scrollIntoView({block:'start'});course.focus();};events.prepend(shortcut);}
 const selected=new Set(),create=el('button'),reset=el('button','Azzera selezione');
 const allowed=api.can('schedulePeopleEvents')&&window.UMTETrainingBridge;
 let key='';
 function count(){
  create.textContent='Inserisci nel nuovo corso ('+selected.size+')';
  reset.disabled=create.disabled=!selected.size;
 }
 if(allowed){
  create.type=reset.type='button';create.className='button primary';reset.className='button secondary';
  const actions=el('div');actions.className='toolbar';actions.append(create,reset);box.insertBefore(actions,scroll);
  reset.onclick=()=>{selected.clear();render();};
  create.onclick=()=>{
   render();
   const program=N.find(course.value),bridge=window.UMTETrainingBridge;
   if(!selected.size||!program||!api.can('schedulePeopleEvents'))return;
   bridge.openCourse();
   if(!document.getElementById('courseDialog').open)return;
   const catalog=document.getElementById('courseCatalogSelect');
   document.getElementById('courseStartDate').value=date.value;
   document.getElementById('courseEndDate').value=date.value;
   document.getElementById('courseTurnPolicy').value='mf';
   catalog.value=program.id;
   catalog.dispatchEvent(new Event('change'));
   bridge.selectParticipants([...selected]);
   if(!catalog.value)api.toast('Scegli il corso dal catalogo.');
  };
 }
 function render(){
  const next=course.value+'|'+date.value;
  if(next!==key){selected.clear();key=next;}
  count();
  table.replaceChildren();const p=N.find(course.value);if(!p||!E.dateOk(date.value)){info.textContent='Scegli il corso e la data per ottenere la preselezione.';counts.textContent='';return;}
  info.textContent='Propedeuticità: '+p.prerequisitesText+' · Preselezione professionale basata su abilitazioni e libretto formativo. Le date storiche documentano il possesso, non sostituiscono attestati o ammissione formale (SAMAC Parte Comune III.2).';
  const imported=window.UMTE_DATA?.loadTraining?.()||window.UMTE_DATA?.trainingRecords||[];
  const byPerson=new Map();for(const record of [...imported,...(api.state.trainingCompletions||[])]){const k=String(record.personId);if(!byPerson.has(k))byPerson.set(k,[]);byPerson.get(k).push(record);}
  const evaluatePerson=person=>E.evaluate(person,p.code,date.value,Q,(v,d)=>V.validityState(v,d),byPerson.get(String(person.id))||[]);
  const all=api.people().filter(x=>x.active!==false&&(!nucleus.value||x.nucleus===nucleus.value)&&(!profile.value||x.qualification===profile.value)).map(person=>({person,...evaluatePerson(person)})).sort(E.sort);
  if(selected.size){
   const valid=new Set(api.people().filter(x=>x.active!==false&&selected.has(String(x.id))&&evaluatePerson(x).state==='candidate').map(x=>String(x.id)));
   for(const id of selected)if(!valid.has(id))selected.delete(id);
   count();
  }
  const labels={candidate:'Candidato',pending:'Dati insufficienti',excluded:'Non eleggibile',owned:'Già abilitato'};
  counts.textContent=['candidate','pending','excluded','owned'].map(k=>labels[k]+': '+all.filter(x=>x.state===k).length).join(' · ')+' · Anzianità: CID crescente (criterio UM); CID non numerici in fondo.';
  const head=el('thead'),hr=el('tr');if(allowed)hr.append(el('th','Scegli'));for(const t of ['Nominativo','Nucleo','CID','Esito','Motivazione'])hr.append(el('th',t));head.append(hr);table.append(head);
  const body=el('tbody'),visible=all.filter(x=>state.value==='all'||x.state===state.value);if(!visible.length){const tr=el('tr'),td=el('td',state.value==='candidate'?'Nessun candidato con tutti i requisiti documentati. Seleziona “Tutti gli esiti” per vedere i motivi.':'Nessun nominativo corrispondente.');td.colSpan=allowed?6:5;tr.append(td);body.append(tr);}for(const row of visible){
   const tr=el('tr');
   if(allowed){
    const cell=el('td');
    if(row.state==='candidate'){
     const input=el('input'),id=String(row.person.id);
     input.type='checkbox';input.checked=selected.has(id);input.setAttribute('aria-label','Seleziona '+row.person.displayName);
     input.style.cssText='width:22px;height:22px;min-height:0;accent-color:#096652';
     input.onchange=()=>{if(input.checked)selected.add(id);else selected.delete(id);count();};
     cell.append(input);
    }
    tr.append(cell);
   }
   for(const t of [row.person.displayName,row.person.nucleus])tr.append(el('td',t));
   tr.append(el('td',String(row.person.id??'—')));
   const result=el('td',labels[row.state]);result.style.color=row.state==='candidate'?'#226239':row.state==='excluded'?'#a22b36':'#775300';tr.append(result,el('td',row.reason));body.append(tr);
  }table.append(body);
 }
 document.addEventListener('umte-render',render);render();
})();
