/* Mobile weekly schedule: grouped by nucleus/squad, compact 7-day cards, native table toggle.
   Read-only presentation of the existing DOM; day taps reuse the existing cell action. */
(()=>{
 'use strict';
 const tbody=document.getElementById('shiftBody'),section=document.getElementById('shifts');
 if(!tbody||!section)return;
 const scroll=tbody.closest('.table-scroll');if(!scroll)return;
 scroll.classList.add('umte-original-week-table');
 const toolbar=document.querySelector('#shiftWeeklyPanel > .toolbar');
 if(toolbar){
  const filters=['shiftNucleus','shiftTeam','shiftView'].map(id=>document.getElementById(id)).filter(Boolean);
  const filterToggle=document.createElement('button');
  filterToggle.type='button';filterToggle.className='umte-week-filter-toggle';
  filterToggle.setAttribute('aria-expanded','false');
  for(const field of filters)field.closest('label')?.classList.add('umte-week-extra-filter');
  function updateFilterLabel(){
   const active=filters.filter(field=>field.value!==field.options[0]?.value).length;
   filterToggle.textContent=active?'Filtri ('+active+')':'Filtri';
  }
  updateFilterLabel();
  for(const field of filters)field.addEventListener('change',updateFilterLabel);
  filterToggle.onclick=()=>{
   const expanded=toolbar.classList.toggle('umte-week-filters-open');
   filterToggle.setAttribute('aria-expanded',String(expanded));
  };
  toolbar.querySelector('#shiftSearch')?.closest('label')?.insertAdjacentElement('afterend',filterToggle);
 }
 const host=document.createElement('section');host.className='umte-mobile-week';
 host.setAttribute('aria-label','Turni settimanali per squadra');
 const controls=document.createElement('div');controls.className='umte-mobile-week-tools';
 const selection=document.createElement('label');selection.textContent='Squadra da visualizzare';
 const select=document.createElement('select');select.setAttribute('aria-label','Scegli nucleo e squadra');selection.append(select);
 const toggle=document.createElement('button');toggle.type='button';toggle.className='umte-mobile-view-toggle';toggle.textContent='Visualizza tabella completa';toggle.setAttribute('aria-expanded','false');
 const cards=document.createElement('div');cards.className='umte-mobile-week-cards';
 controls.append(selection,toggle);host.append(controls,cards);
 scroll.insertAdjacentElement('beforebegin',host);
 section.dataset.mobileTable='yes';toggle.textContent='Passa alle schede';toggle.setAttribute('aria-expanded','true');
 toggle.addEventListener('click',()=>{
  const table=section.dataset.mobileTable==='yes';
  section.dataset.mobileTable=table?'no':'yes';
  toggle.textContent=table?'Visualizza tabella completa':'Passa alle schede';
  toggle.setAttribute('aria-expanded',String(!table));
 });
 let chosen='__all__',scheduled=false;
 const text=(tag,value,className)=>{
  const e=document.createElement(tag);e.textContent=value||'';
  if(className)e.className=className;
  return e;
 };
 const weekdayFormat=new Intl.DateTimeFormat('it-IT',{weekday:'short',day:'numeric'});
 const fullDateFormat=new Intl.DateTimeFormat('it-IT',{weekday:'long',day:'numeric',month:'long'});
 function records(){
  const groups=[];
  let nucleus='',group=null;
  for(const row of tbody.querySelectorAll('tr')){
   if(row.classList.contains('nucleus-row')){
    nucleus=row.querySelector('strong')?.textContent?.trim()||row.textContent.trim()||'Nucleo';
    group=null;continue;
   }
   if(row.classList.contains('team-row')){
    const team=row.querySelector('strong')?.textContent?.trim()||row.querySelector('.team-name')?.textContent?.trim()||row.children[0]?.textContent?.trim()||'Squadra';
    const label=[nucleus,team].filter(Boolean).join(' · ');
    group={label,teamRow:row,people:[]};groups.push(group);continue;
   }
   const person=row.querySelector('.person-cell strong');
   if(!person)continue;
   const cells=[...row.querySelectorAll('td[data-day-person]')];
   if(!cells.length)continue;
   if(!group){
    group={label:nucleus||'Personale',teamRow:null,people:[]};groups.push(group);
   }
   group.people.push({row,name:person.textContent.trim(),cells});
  }
  return groups.filter(g=>g.people.length);
 }
 function render(){
  const groups=records();
  if(chosen!=='__all__'&&!groups.some(group=>group.label===chosen))chosen='__all__';
  const optionLabels=['Tutti i nuclei / squadre',...groups.map(group=>group.label+' ('+group.people.length+')')];
  if(select.options.length!==optionLabels.length||optionLabels.some((label,index)=>select.options[index]?.textContent!==label)){
   select.replaceChildren(new Option(optionLabels[0],'__all__'),...groups.map((group,index)=>new Option(optionLabels[index+1],group.label)));
  }
  select.value=chosen;
  selection.classList.toggle('umte-single-week-group',groups.length<=1);
  cards.replaceChildren();
  const visible=chosen==='__all__'?groups:groups.filter(g=>g.label===chosen);
  if(!visible.length){cards.append(text('p','Nessun turno per i filtri selezionati.'));return;}
  for(const group of visible){
  cards.append(text('h3',group.label));
  for(const {row,name,cells} of group.people){
   const card=document.createElement('article');card.className='umte-mobile-shift-card';
   const head=document.createElement('header');
   head.append(text('strong',name),text('small',row.children[1]?.textContent?.trim()||''));
   card.append(head);
   const days=document.createElement('div');days.className='umte-mobile-days';
   cells.forEach(cell=>{
    const date=new Date(cell.dataset.dayDate+'T12:00:00');
    const day=document.createElement('button');day.type='button';day.className='umte-mobile-day';
    const codeNode=cell.querySelector('.shift-code');
    const same=!!cell.querySelector('.same-team');
    let code=codeNode?.textContent?.trim()||'';
    if(!code&&same){
     const teamCell=group.teamRow?.children[cell.cellIndex];
     code=teamCell?.querySelector('.team-shift')?.textContent?.trim()||
       teamCell?.querySelector('.shift-code')?.textContent?.trim()||'—';
    }
    if(!code)code='—';
    const exception=cell.querySelector('.exception-note');
    const changed=codeNode?.classList.contains('changed')||Boolean(exception);
    if(changed&&!same)day.classList.add('changed');
    if(['P','MIR','M1','RGLSR','CR','GR','RISER','FER'].includes(code)||codeNode?.classList.contains('festive-standby'))day.classList.add('mobile-standby');
    const status=exception?.textContent?.trim()||(changed?'Variato':'');
    day.append(text('span',weekdayFormat.format(date)),text('strong',code));
    if(status)day.append(text('small',status));
    const description=code==='CR'?'congedo con reperibilità':code;
    day.setAttribute('aria-label',name+', '+fullDateFormat.format(date)+': '+description+(changed?', variazione':''));
    day.addEventListener('click',()=>cell.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true})));
    days.append(day);
   });
   card.append(days);cards.append(card);
  }
  }
 }
 select.addEventListener('change',()=>{chosen=select.value;render();});
 const observer=new MutationObserver(()=>{
  if(scheduled)return;scheduled=true;
  requestAnimationFrame(()=>{scheduled=false;render();});
 });
 observer.observe(tbody,{childList:true,subtree:false});
 render();
})();
