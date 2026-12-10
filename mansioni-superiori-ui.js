/* Registro mansioni superiori: modello del riepilogo caricato dall'utente.
 * Ogni sostituzione è riferita a una giornata e a un dipendente assente.
 */
(()=>{
 'use strict';
 const api=window.UMTELeave;
 if(!api?.can('archive'))return;
 const state=api.state,people=(api.people()||[]).filter(person=>person.active!==false);
 const $=id=>document.getElementById(id);
 const split=p=>{
  const surname=String(p?.surname||'').trim(),name=String(p?.name||'').trim();
  if(surname&&name)return {surname,name};
  const full=String(p?.displayName||name||'').trim().split(/\s+/);
  return {surname:surname||full.shift()||'',name:name&&surname?name:full.join(' ')};
 };
 const xml=s=>String(s??'').replace(/[<>&"'\u0000-\u001f]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]||''));
 async function xlsx(rows,scope,ym,warnings=0){
  await (window.UMTE_MODEL_READY||Promise.resolve());
  if(typeof JSZip==='undefined')throw Error('Generatore Excel non caricato');
  const template=window.UMTE_TEMPLATES?.superior||window.UMTE_MS_ORIGINAL_TEMPLATE;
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
  // Conserva tutte le impostazioni di stampa, margini, intestazioni, piè di pagina,
  // immagini e layout già presenti nel modello aziendale originale.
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
})();
