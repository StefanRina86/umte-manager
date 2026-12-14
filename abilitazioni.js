/* Scheda leggibile dei requisiti dichiarati, separata dai certificati e dalle nomine. */
(() => {
  'use strict';
  const api=window.UMTELeave,Q=window.UMTEQualifications;if(!api||!Q)return;
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const detail=document.createElement('details');detail.className='qualifications-declared';document.getElementById('validitySummary').after(detail);
  const style=document.createElement('style');style.textContent='.qualifications-declared{padding:14px;border:1px solid #cadce4;border-radius:10px;margin:14px 0;background:#f5f9fb}.qualifications-declared summary{cursor:pointer;font-weight:800;color:#1a5267}.qualifications-declared p{font-size:.82rem;line-height:1.5;color:#526876}.qualifications-declared table{font-size:.8rem}.qualifications-declared td{white-space:normal;vertical-align:top}.qualifications-declared .table-scroll{max-height:300px;overflow:auto}.qualification-source{font-size:.78rem;line-height:1.5;color:#526876;margin:10px 0}';document.head.append(style);
  function fill(){const person=api.people().find(p=>String(p.id)===document.getElementById('validityDialog').dataset.personId);if(!person)return;const skills=person.skills||[];detail.innerHTML=`<summary>Competenze dichiarate nell’elenco · ${skills.length}</summary><p>${esc(person.skillsSource||'Elenco storico')}${person.skillsSourceRow?' · riga '+person.skillsSourceRow:''}. Le “X” indicano il possesso dichiarato nell’elenco; date, contesti e utilizzabilità devono risultare dai certificati e dagli atti aziendali.</p><div class="table-scroll"><table><thead><tr><th>Denominazione</th><th>Tipo</th><th>Voce originale</th><th>Riscontro</th></tr></thead><tbody>${skills.map(key=>{const e=Q.skill(key),found=e.code&&(person.validities||[]).some(v=>Q.validity(v).code===e.code);return`<tr><td><strong>${esc(e.label)}</strong>${e.code?'<small class="cell-meta">'+esc(e.code)+'</small>':''}</td><td>${esc(e.kind)}</td><td>${esc(key)}</td><td>${found?'Presente nel report di validità':'Documento / contesto da verificare'}</td></tr>`;}).join('')||'<tr><td colspan="4">Nessuna dichiarazione nell’elenco caricato.</td></tr>'}</tbody></table></div><p>Abilitazione, qualificazione professionale SAMAC, formazione D.Lgs. 81/2008 e attribuzione PES/PAV/PEI sono registrazioni distinte. Un corso o una conferma nel TE-D non costituiscono da soli una nomina o un nuovo atto abilitativo.</p><p>Il preposto del D.Lgs. 81/2008 è distinto dalla funzione PL prevista dalle procedure RFI. La CEI 11-27:2025 usa RLE per il Responsabile del lavoro elettrico: il riferimento RFI resta quello dell’atto e della procedura applicabile.</p><p><a href="https://www.normattiva.it/eli/id/2008/04/30/008G0104/CONSOLIDATED" target="_blank" rel="noopener">D.Lgs. 81/2008</a> · <a href="https://www.statoregioni.it/it/conferenza-stato-regioni/sedute-2025/seduta-del-17-aprile-2025/atti-17-aprile-2025/repertorio-atto-n-59csr" target="_blank" rel="noopener">Accordo 59/CSR del 17/04/2025</a></p>`;}
  new MutationObserver(fill).observe(document.getElementById('validitySummary'),{childList:true});
  const note=document.createElement('p');note.className='qualification-source';note.textContent='Le date appartengono al report di validità e alle convalide registrate. Le dichiarazioni senza una scadenza documentata restano da verificare; nessuna scadenza viene rinnovata dalla sola importazione delle presenze.';document.querySelector('#peopleSafetyPanel .safety-summary').after(note);
  const operational=document.createElement('p');operational.className='qualification-source';operational.id='umteOpcRoleEvidence';
  const diaries=Array.isArray(window.UMTE_SHARED?.data?.activityDiary)?window.UMTE_SHARED.data.activityDiary:[];
  const documented=diaries.filter(r=>r.completed===true||r.status==='completed'||r.status==='submitted'||r.submittedAt||r.receivedAt).length;
  const baseline=window.UMTE_SHARED?.data?.opcExerciseBaseline;
  function paintOperational(){
    const personId=String(document.getElementById('validityDialog')?.dataset.personId||'');
    const entries=Array.isArray(baseline?.items)?baseline.items.filter(x=>String(x.personId)===personId):[];
    const reports2027=diaries.filter(r=>String(r.date||'').startsWith('2027-')&&Array.isArray(r.actualPeopleIds)&&r.actualPeopleIds.some(id=>String(id)===personId)&&Boolean(r.receivedAt||r.submittedAt||['completed','submitted','approved'].includes(String(r.status||''))));
    operational.textContent=entries.length
      ?'Esercizio ruoli MI.OPC · 2026: OK gestionale dichiarato ('+entries.length+' voci). Pianificazione verifica 2027: '+String(baseline.planningExpiry||'31/12/2027')+'. Rapportini conclusi con presenza documentata nel 2027: '+reports2027.length+'. Verificare l’effettivo ruolo svolto e gli altri requisiti; le scadenze ufficiali restano invariate.'
      :'Operatore di cantiere, guida e scorta mezzi d’opera (MI.OPC): verifica su attività svolte e documenti. Rapportini conclusi presenti: '+documented+'. Nessuna attestazione di validità per presunzione.';
  }
  paintOperational();
  new MutationObserver(paintOperational).observe(document.getElementById('validitySummary'),{childList:true});
  detail.after(operational);

  // Read-only planning overview. A TE-D attendance entry is not itself proof of a particular role.
  const monitor=document.createElement('section');monitor.className='qualifications-declared';monitor.id='umteSamacMonitoring';monitor.hidden=true;
  const formatDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)?d.split('-').reverse().join('/'):'—';
  function paintMonitoring(){
    const personId=String(document.getElementById('validityDialog')?.dataset.personId||'');
    const person=api.people().find(p=>String(p.id)===personId);
    const entries=(person?.validities||[]).filter(v=>v.acquiredOn&&v.exerciseReviewDue);
    monitor.hidden=!entries.length;
    if(!entries.length){monitor.replaceChildren();return;}
    const current=api.state||window.UMTE_SHARED?.data||{};
    const activities=new Map((current.activities||[]).map(a=>[String(a.id),a]));
    const diary=(current.activityDiary||[]).filter(d=>d.completed===true&&d.ctConfirmedAt&&Array.isArray(d.actualPeopleIds)&&d.actualPeopleIds.map(String).includes(personId));
    const normalize=s=>String(s||'').normalize('NFKC').toUpperCase().replace(/\s+/g,'');
    const labelByCode={'MI.OPC.QP.OP/SCORTAMDO':'Scorta mezzi d’opera','MI.OPC.QP.OP/GUIDAMDO':'Guida mezzi d’opera','MI.OPC.OP':'Organizzazione protezione cantiere (OPC)'};
    const heading=document.createElement('h3');heading.textContent='Monitoraggio esercizio e mantenimento';
    const note=document.createElement('p');note.textContent='Le date di monitoraggio non sostituiscono le scadenze ufficiali. I rapportini con presenza e incarico programmato sono evidenze candidate, non conferme automatiche del ruolo effettivamente svolto.';
    const scroll=document.createElement('div');scroll.className='table-scroll';
    const table=document.createElement('table');
    table.innerHTML='<thead><tr><th>Abilitazione</th><th>Decorrenza</th><th>Soglia 12 mesi</th><th>Soglia 3 anni</th><th>MC annuale</th><th>Ultima attività candidata</th><th>Monitoraggio</th></tr></thead><tbody></tbody>';
    for(const v of entries){
      const label=labelByCode[normalize(v.code)];
      const candidates=label?diary.filter(d=>d.date>=v.acquiredOn&&String(activities.get(String(d.activityId))?.roleAssignments?.[label]||'')===personId).map(d=>d.date).sort():[];
      const row=document.createElement('tr');
      for(const value of [v.role||v.code,formatDate(v.acquiredOn),formatDate(v.exerciseReviewDue),formatDate(v.revocationReviewAfter),String(v.nextAnnualMaintenancePlanningYear||'—'),formatDate(candidates.at(-1))]){
        const td=document.createElement('td');td.textContent=value;row.append(td);
      }
      const controls=document.createElement('td');
      if(api.can?.('adminManage')&&typeof window.UMTEAbilityPlan==='function'){
        const localToday=new Date();const today=[localToday.getFullYear(),String(localToday.getMonth()+1).padStart(2,'0'),String(localToday.getDate()).padStart(2,'0')].join('-');
        const latest=candidates.filter(d=>d<=today).at(-1);
        const nonUsual=document.createElement('label'),check=document.createElement('input');check.type='checkbox';check.checked=v.samacNonUsual===true;nonUsual.append(check,document.createTextNode(' Contesto non usuale'));controls.append(nonUsual);
        const savePlan=(date,flag,action)=>{
          const target=(api.state?.peopleRecords||[]).find(p=>String(p.id)===personId)?.validities?.find(item=>item.code===v.code);
          if(!target||!api.can('adminManage'))return;
          Object.assign(target,window.UMTEAbilityPlan(target.acquiredOn,date,flag,today),{samacNonUsual:flag});
          if(date)target.lastConfirmedExerciseOn=date;
          api.audit?.('Abilitazioni',action,(person.displayName||personId)+' · '+target.code+(date?' · '+date:''));
          api.persist();api.renderAll?.();paintMonitoring();
        };
        check.onchange=()=>savePlan(v.lastConfirmedExerciseOn||'',check.checked,'Impostazione frequenza esercizio');
        if(v.quarterlyAssignmentDue){const p=document.createElement('small');p.textContent='Prossima assegnazione: '+formatDate(v.quarterlyAssignmentDue);controls.append(p);}
        if(latest&&latest>(v.lastConfirmedExerciseOn||'')){
          const button=document.createElement('button');button.type='button';button.className='detail-button';button.textContent='Conferma esercizio '+formatDate(latest);
          button.onclick=()=>{if(confirm('Confermi che '+person.displayName+' ha effettivamente esercitato il ruolo '+(v.role||v.code)+' il '+formatDate(latest)+'? La sola presenza nel TE-D non basta.'))savePlan(latest,check.checked,'Esercizio ruolo confermato');};
          controls.append(button);
        }
      }
      row.append(controls);
      table.tBodies[0].append(row);
    }
    scroll.append(table);monitor.replaceChildren(heading,note,scroll);
  }
  operational.after(monitor);
  new MutationObserver(paintMonitoring).observe(document.getElementById('validitySummary'),{childList:true});
  document.addEventListener('umte-render',paintMonitoring);paintMonitoring();

})();
