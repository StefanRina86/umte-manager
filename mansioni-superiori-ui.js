/* Registro mansioni superiori: modello del riepilogo caricato dall'utente.
 * Ogni sostituzione è riferita a una giornata e a un dipendente assente.
 */
(()=>{
 'use strict';
 const api=window.UMTELeave,shared=window.UMTE_SHARED;
 if(!api?.can('competenceCreate')&&!api?.can('archive'))return;
 const state=api.state,me=(api.people()||[]).find(p=>String(p.id)===String(shared?.user?.personId));
 const people=(api.people()||[]).filter(p=>p.active!==false);
 const ownNucleus=shared?.user?.role==='chief'?me?.nucleus:null;
 const eligible=people.filter(p=>!ownNucleus||p.nucleus===ownNucleus);
 const heading=document.querySelector('#competencies .page-heading');
 if(!heading)return;
 const $=id=>document.getElementById(id),btn=document.createElement('button');btn.type='button';btn.className='button secondary';btn.textContent='Mansioni superiori';
 const dialog=document.createElement('dialog');dialog.id='umteSuperiorDialog';dialog.style.cssText='max-width:min(710px,94vw);width:100%;border:1px solid #bcd3dc;border-radius:12px;padding:20px';
 const section=document.createElement('section'),title=document.createElement('h3');title.textContent='Mansioni superiori · sostituzione giornaliera';
 const fields=document.createElement('form');fields.method='dialog';fields.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px';
 const label=(name,el)=>{const l=document.createElement('label');l.textContent=name;l.style.cssText='display:grid;gap:5px;font-weight:650';el.style.cssText='width:100%;min-height:38px';l.append(el);return l;};
 const select=(options)=>{const e=document.createElement('select');e.add(new Option('Seleziona',''));for(const [value,text]of options)e.add(new Option(text,value));e.required=true;return e;};
 const opts=eligible.slice().sort((a,b)=>a.displayName.localeCompare(b.displayName,'it')).map(p=>[String(p.id),p.displayName+' · '+p.nucleus]);
 const employee=select(opts),absent=select(people.filter(p=>p.id!==me?.id).map(p=>[String(p.id),p.displayName+' · '+p.nucleus]));
 const date=document.createElement('input');date.type='date';date.required=true;
 const actingRole=document.createElement('input');actingRole.required=true;actingRole.placeholder='Figura professionale svolta';
 const absentRole=document.createElement('input');absentRole.required=true;absentRole.placeholder='Figura professionale sostituita';
 const motive=select([['FERIE','Ferie'],['MALATTIA','Malattia'],['CONGEDO','Congedo'],['ALTRO','Altro assenza con conservazione posto']]);
 const reference=document.createElement('input');reference.placeholder='Riferimento autorizzazione';
 const status=document.createElement('p');status.style.cssText='grid-column:1/-1;color:#9b3e28';status.setAttribute('role','status');
 const save=document.createElement('button');save.type='submit';save.className='button primary';save.textContent='Registra giornata';
 const close=document.createElement('button');close.type='button';close.className='button secondary';close.textContent='Chiudi';close.onclick=()=>dialog.close();
 fields.append(label('Dipendente che sostituisce',employee),label('Dipendente assente',absent),label('Data svolgimento',date),label('Mansione svolta',actingRole),label('Mansione del sostituito',absentRole),label('Motivazione',motive),label('Riferimento',reference),status,save,close);
 const exportArea=document.createElement('div');exportArea.style.cssText='margin-top:20px;padding-top:15px;border-top:1px solid #ccdce3';
 const month=document.createElement('input');month.type='month';
 const nucleus=select([...new Set(people.map(p=>p.nucleus).filter(Boolean))].map(x=>[x,x]));
 if(ownNucleus)nucleus.value=ownNucleus;
 const exportButton=document.createElement('button');exportButton.type='button';exportButton.className='button secondary';exportButton.textContent='Esporta riepilogo XLSX';
 const exportStatus=document.createElement('span');exportStatus.style.cssText='display:block;font-size:12px;color:#526b79;margin-top:6px';
 exportArea.append(label('Mese del riepilogo',month),label('Impianto/nucleo',nucleus),exportButton,exportStatus);
 section.append(title,fields,exportArea);dialog.append(section);if(api.can('competenceCreate'))heading.append(btn);document.body.append(dialog);
 btn.onclick=()=>{date.value=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome'}).format(new Date());month.value=date.value.slice(0,7);status.textContent='';dialog.showModal();};
 const split=p=>{
  const surname=String(p?.surname||'').trim(),name=String(p?.name||'').trim();
  if(surname&&name)return {surname,name};
  const full=String(p?.displayName||name||'').trim().split(/\s+/);
  return {surname:surname||full.shift()||'',name:name&&surname?name:full.join(' ')};
 };
 function validAbsence(pid,d){
  return (state.variations||[]).some(x=>String(x.personId)===pid&&x.date===d&&['C','MM','CP','CS','AS','ASP','H','INF'].includes(String(x.shift||'')))||
   (state.leaveRequests||[]).some(x=>String(x.personId)===pid&&x.from<=d&&x.to>=d&&['approved','confirmed','accepted'].includes(String(x.status||'').toLowerCase()));
 }
 fields.addEventListener('submit',e=>{
  e.preventDefault();const a=eligible.find(p=>String(p.id)===employee.value),b=people.find(p=>String(p.id)===absent.value),d=date.value;
  if(!a||!b||a.id===b.id||!d||!actingRole.value.trim()||!absentRole.value.trim()||!motive.value){status.textContent='Completa tutti i dati della sostituzione.';return;}
  if(!validAbsence(String(b.id),d)&&!window.confirm('L’assenza del dipendente sostituito non risulta documentata nel gestionale per questo giorno. Confermi di aver verificato l’atto?'))return;
  const at=new Date().toISOString(),who=shared.user.name,old=(state.competencies||[]).find(x=>String(x.personId)===String(a.id)&&x.date===d);
  const details={replacementCid:String(b.id),replacementName:b.displayName,replacementNucleus:b.nucleus,replacementRole:absentRole.value.trim(),actingRole:actingRole.value.trim(),motive:motive.value,reference:reference.value.trim()};
  const description='Mansioni superiori: '+details.actingRole+' in sostituzione di '+details.replacementName+' ('+details.motive+')';
  if(old){
   const field=old.manualOverride?'manualOverride':'manualContribution';
   old[field]={...(old[field]||{}),
    allowances:{...(old[field]?.allowances||old.allowances||{}),superior:true},
    superiorDetails:description,notes:[old[field]?.notes,description].filter(Boolean).join(' · '),
    sourceLabel:'Mansione superiore'};
   old.allowances={...(old.allowances||{}),superior:true};
   old.superiorReplacement=details;old.superiorDetails=description;old.status='updated';old.updatedAt=at;old.updatedBy=who;
   delete old.approvedAt;delete old.approvedBy;
  }else{
   state.competencies=state.competencies||[];state.competencies.push({
    id:'MS-'+a.id+'-'+d,personId:a.id,personName:a.displayName,nucleus:a.nucleus,date:d,
    allowances:{superior:true},manualContribution:{allowances:{superior:true},superiorDetails:description,notes:description},superiorReplacement:details,superiorDetails:description,status:'updated',
    source:'Mansione superiore giornaliera',createdAt:at,createdBy:who,updatedAt:at,updatedBy:who
   });
  }
  api.persist();api.renderAll?.();status.textContent='Giornata registrata: controlla la conferma del salvataggio online.';
 });
 const xml=s=>String(s??'').replace(/[<>&"'\u0000-\u001f]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]||''));
 async function xlsx(rows,scope,ym,warnings=0){
  if(typeof JSZip==='undefined')throw Error('Generatore Excel non caricato');
  const template=window.UMTE_MS_ORIGINAL_TEMPLATE;
  if(!template)throw Error('Modello RFI originale non caricato: aggiorna la pagina.');
  if(rows.length>14)throw Error('Il modulo originale contiene 14 righe: esportazione da suddividere.');
  // Si compila il vero RIEPILOGO originale, preservando stemma RFI, stili, firme,
  // note, impostazioni di stampa e foglio con istruzioni dell'utente.
  const zip=await JSZip.loadAsync(template,{base64:true});
  const sheetPath='xl/worksheets/sheet2.xml';
  const original=await zip.file(sheetPath)?.async('string');
  if(!original)throw Error('Foglio RIEPILOGO non presente nel modello aziendale.');
  const doc=new DOMParser().parseFromString(original,'application/xml');
  if(doc.querySelector('parsererror'))throw Error('Modello Excel non leggibile.');
  const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const name=doc.getElementsByTagNameNS(ns,'sheetData')[0];
  if(!name)throw Error('Righe del modello Excel non presenti.');
  const cell=ref=>{
   const cells=doc.getElementsByTagNameNS(ns,'c');
   for(const c of cells)if(c.getAttribute('r')===ref)return c;
   throw Error('Cella '+ref+' mancante dal modello originale.');
  };
  const set=(ref,value,numeric=false)=>{
   const c=cell(ref);
   for(const child of [...c.childNodes])if(['v','is','f'].includes(child.localName))c.removeChild(child);
   if(value===null||value===undefined||value===''){c.removeAttribute('t');return;}
   if(numeric){
    c.removeAttribute('t');
    const v=doc.createElementNS(ns,'v');v.textContent=String(value);c.appendChild(v);
   }else{
    c.setAttribute('t','inlineStr');
    const is=doc.createElementNS(ns,'is'),t=doc.createElementNS(ns,'t');
    t.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve');
    t.textContent=String(value);is.appendChild(t);c.appendChild(is);
   }
  };
  const monthNames=['GENNAIO','FEBBRAIO','MARZO','APRILE','MAGGIO','GIUGNO','LUGLIO','AGOSTO','SETTEMBRE','OTTOBRE','NOVEMBRE','DICEMBRE'];
  const yy=Number(ym.slice(0,4)),mm=Number(ym.slice(5,7));
  if(!Number.isInteger(yy)||mm<1||mm>12)throw Error('Mese non valido');
  set('I1','Impianto: NUCLEO T.E. '+scope.toLocaleUpperCase('it'));
  set('L1','MESE DI: '+monthNames[mm-1]+' '+yy);
  const cols='ABCDEFGHIJKLM';
  for(let row=9;row<=22;row++){
   const values=rows[row-9]||[];
   cols.split('').forEach((col,i)=>set(col+row,values[i],i===11&&values[i]!==undefined&&values[i]!==''));
  }
  // Ripristina anche le impostazioni A4 orizzontale dell'originale; l'esportazione
  // iniziale tramite editor Excel aveva mantenuto il logo ma perso questi attributi.
  const drawing=doc.getElementsByTagNameNS(ns,'drawing')[0];
  const root=doc.documentElement;
  function beforeDrawing(tag,attrs={},text=null){
   let node=doc.getElementsByTagNameNS(ns,tag)[0];
   if(!node){node=doc.createElementNS(ns,tag);root.insertBefore(node,drawing||null);}
   for(const [k,v] of Object.entries(attrs))node.setAttribute(k,String(v));
   if(text!==null)node.textContent=text;
   return node;
  }
  let sheetPr=doc.getElementsByTagNameNS(ns,'sheetPr')[0];
  if(!sheetPr){
   sheetPr=doc.createElementNS(ns,'sheetPr');
   root.insertBefore(sheetPr,root.firstElementChild);
  }
  let pageSetUpPr=sheetPr.getElementsByTagNameNS(ns,'pageSetUpPr')[0];
  if(!pageSetUpPr){pageSetUpPr=doc.createElementNS(ns,'pageSetUpPr');sheetPr.appendChild(pageSetUpPr);}
  pageSetUpPr.setAttribute('fitToPage','1');
  beforeDrawing('printOptions',{horizontalCentered:'1'});
  beforeDrawing('pageMargins',{left:'0.15748031496062992',right:'0.07874015748031496',top:'0.43307086614173229',bottom:'0.55118110236220474',header:'0.15748031496062992',footer:'0.19685039370078741'});
  beforeDrawing('pageSetup',{paperSize:'9',orientation:'landscape',fitToWidth:'1',fitToHeight:'1'});
  const headerFooter=beforeDrawing('headerFooter',{alignWithMargins:'0'});
  if(!headerFooter.getElementsByTagNameNS(ns,'oddHeader').length){
   const header=doc.createElementNS(ns,'oddHeader');header.textContent='&LMOD. SOT. LAV.';headerFooter.appendChild(header);
  }
  if(!headerFooter.getElementsByTagNameNS(ns,'oddFooter').length){
   const footer=doc.createElementNS(ns,'oddFooter');
   footer.textContent='&C Informazione ad uso interno - Internal use information &R&P';
   headerFooter.appendChild(footer);
  }
  zip.file(sheetPath,new XMLSerializer().serializeToString(doc));
  return zip.generateAsync({type:'blob',compression:'DEFLATE',compressionOptions:{level:6}});
 }
 // Scarica mansioni superiori con gli stessi filtri usati da RP e straordinari.
 // Nessuna registrazione o indennità viene modificata dall'esportazione.
 const downloadBtn=document.createElement('button');
 downloadBtn.id='downloadSuperior';
 downloadBtn.type='button';downloadBtn.className='button secondary';
 downloadBtn.textContent='Scarica mansioni superiori';
 downloadBtn.setAttribute('data-permission','archive');
 const headingActions=document.querySelector('#competencies .heading-actions');
 const overtimeBtn=document.getElementById('downloadOvertime');
 if(api.can('archive')&&headingActions&&overtimeBtn)overtimeBtn.insertAdjacentElement('afterend',downloadBtn);
 const newStatus=document.createElement('p');
 newStatus.id='umteSuperiorExportStatus';newStatus.setAttribute('role','status');
 newStatus.style.cssText='font-size:12px;color:#405c69;margin:5px 0';
 const toolbar=document.querySelector('#competencies .toolbar');
 if(api.can('archive')&&toolbar)toolbar.insertAdjacentElement('afterend',newStatus);
 function byCid(cid){return people.find(p=>String(p.id)===String(cid));}
 function superiorRecord(c){
  if(c?.allowances?.superior!==true&&c?.manualContribution?.allowances?.superior!==true&&c?.manualOverride?.allowances?.superior!==true)return null;
  let v=c.superiorReplacement;
  if(!v){
   // Import documentale preesistente: recupera soltanto ciò che è scritto nel dettaglio.
   const details=String(c.superiorDetails||c.manualContribution?.superiorDetails||'');
   const name=details.match(/sostituzione di\s+([^,;(]+?)(?=,|\s*\(|$)/i)?.[1]?.trim()||'';
   const replaced=people.find(p=>name&&String(p.displayName||'').toLocaleLowerCase('it')===name.toLocaleLowerCase('it'));
   const role=details.match(/figura\s+([^,;.]+)/i)?.[1]?.trim()||'';
   const motive=details.match(/motivazione\s+([^,;.]+)/i)?.[1]?.trim()||'';
   v={replacementCid:replaced?.id||'',replacementName:name,replacementNucleus:replaced?.nucleus||'',replacementRole:role,actingRole:'',motive};
  }
  return {record:c,person:byCid(c.personId),replacement:v,needsCheck:c.status==='pending_review'||c.status==='pending'||!v.replacementCid||!v.actingRole||!v.replacementRole||!v.motive};
 }
 function collect(from,to,area){
  const groups=new Map();
  for(const item of state.competencies||[]){
   if(!item?.date||item.date<from||item.date>to)continue;
   const it=superiorRecord(item);if(!it||!it.person)continue;
   const nucleus=it.person.nucleus||item.nucleus||'';
   if(area&&nucleus!==area)continue;
   const ym=item.date.slice(0,7),v=it.replacement;
   const key=[nucleus,ym,it.person.id,String(v.replacementCid||v.replacementName||''),v.actingRole||'',v.replacementRole||'',v.motive||''].join('|');
   if(!groups.has(key))groups.set(key,{...it,nucleus,ym,dates:new Set(),warnings:0});
   const group=groups.get(key);group.dates.add(item.date);
   if(it.needsCheck)group.warnings=1;
  }
  const output=new Map();
  for(const g of groups.values()){
   const key=g.nucleus+'|'+g.ym;if(!output.has(key))output.set(key,{nucleus:g.nucleus,ym:g.ym,rows:[],warnings:0});
   const pack=output.get(key),first=split(g.person),sub=split(byCid(g.replacement.replacementCid)||{displayName:g.replacement.replacementName});
   pack.rows.push([first.surname,first.name,String(g.person.id),g.person.nucleus||'',g.replacement.actingRole||g.person.qualification||'',sub.surname,sub.name,String(g.replacement.replacementCid||''),g.replacement.replacementNucleus||'',g.replacement.replacementRole||'',g.replacement.motive||'',g.dates.size,[...g.dates].sort().map(d=>Number(d.slice(8))).join(', ')]);
   pack.warnings+=g.warnings;
  }
  return [...output.values()].sort((a,b)=>a.ym.localeCompare(b.ym)||a.nucleus.localeCompare(b.nucleus));
 }
 async function saveBlob(blob,filename){
  const url=URL.createObjectURL(blob),link=document.createElement('a');
  link.href=url;link.download=filename;document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),12000);
 }
 async function exportRange(from,to,area,statusNode){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(from)||!/^\d{4}-\d{2}-\d{2}$/.test(to)||from>to){statusNode.textContent='Seleziona un periodo valido.';return;}
  if(typeof JSZip==='undefined'){statusNode.textContent='Generatore Excel non disponibile.';return;}
  const groups=collect(from,to,area);
  if(!groups.length){statusNode.textContent='Nessuna mansione superiore registrata nel periodo e nucleo selezionati.';return;}
  statusNode.textContent='Generazione del modulo in corso…';
  try{
   const files=[];
   for(const g of groups){
    for(let offset=0;offset<g.rows.length;offset+=14){
      const page=Math.floor(offset/14)+1;
      const file=await xlsx(g.rows.slice(offset,offset+14),g.nucleus,g.ym,g.warnings);
      const name='MANSIONI_SUPERIORI_'+g.nucleus.replace(/[^\w-]/g,'_')+'_'+g.ym+(g.rows.length>14?'_P'+page:'')+'.xlsx';
      files.push({name,blob:file});
    }
   }
   if(files.length===1)await saveBlob(files[0].blob,files[0].name);
   else {
    const zip=new JSZip();
    for(const f of files)zip.file(f.name,f.blob);
    await saveBlob(await zip.generateAsync({type:'blob',compression:'DEFLATE'}),'MANSIONI_SUPERIORI_'+from+'_'+to+'.zip');
   }
   const total=groups.reduce((n,g)=>n+g.rows.length,0),checks=groups.reduce((n,g)=>n+g.warnings,0);
   statusNode.textContent=total+' sostituzioni in '+files.length+' moduli XLSX'+(checks?' · '+checks+' registrazioni da verificare/certificare':'')+'. Nessuna conferma automatica delle indennità.';
  }catch(error){statusNode.textContent='Esportazione non riuscita: '+String(error?.message||error);}
 }
 downloadBtn.addEventListener('click',()=>{
  const from=$('accountingFrom')?.value,to=$('accountingTo')?.value,area=$('accountingNucleus')?.value||'';
  exportRange(from,to,area,newStatus);
 });
 exportButton.onclick=()=> {
  const ym=month.value,area=nucleus.value;
  if(!/^\d{4}-\d{2}$/.test(ym)||!area){exportStatus.textContent='Seleziona mese e nucleo.';return;}
  const days=new Date(Number(ym.slice(0,4)),Number(ym.slice(5)),0).getDate();
  exportRange(ym+'-01',ym+'-'+String(days).padStart(2,'0'),area,exportStatus);
 };
})();
