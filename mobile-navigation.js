/* Navigazione mobile verso le sezioni autorizzate. */
(function(){
"use strict";
function init(){
 const root=document.querySelector('.umte-mobilebar');
 if(!root||root.dataset.umteNavFixed)return;
 root.dataset.umteNavFixed='yes';
 const menuTriggers=[...document.querySelectorAll('#umte-mobile-menu, .topbar .menu-toggle')];
 const shortcuts=[
  ['dashboard','dashboard','Oggi'],['turni','shifts','Turni'],['attivita','activities','Attività'],
  ['rapportini','reports','Rapportini'],['altro','','Altro']
 ];
 const menuGroups=[
  ['Operatività',[['dashboard','Dashboard'],['shifts','Turni e presenze'],['activities','Programma attività'],['reports','Rapportini e moduli'],['competencies','Competenze']]],
  ['Personale',[['people','Personale e abilitazioni'],['personnelEvents','Corsi e visite'],['requests','Segnalazioni e richieste']]],
  ['Archivio e gestione',[['dossiers','Verbali e Gantt'],['matApp','Materiali e rifiuti'],['administration','Amministrazione']]]
 ];
 const buttons=new Map();
 for(const [key,target,label] of shortcuts){
  const button=root.querySelector('[data-mobile-go="'+key+'"]');
  if(!button)continue;
  const name=[...button.childNodes].find(node=>node.nodeType===Node.TEXT_NODE);
  if(name)name.textContent=label;else button.append(document.createTextNode(label));
  button.setAttribute('aria-label',label);
  buttons.set(key,{button,target});
 }
 function authorizedButton(target){
  const nav=document.querySelector('.nav-item[data-view="'+target+'"]');
  if(!nav||nav.hidden||getComputedStyle(nav).display==='none'||nav.getAttribute('aria-disabled')==='true')return null;
  return nav;
 }
 function syncVisibleButtons(){
  const activeView=document.querySelector('.nav-item.active')?.dataset.view;
  for(const [key,{button,target}] of buttons){
   const permitted=key==='altro'?!menuTriggers.some(node=>node.getClientRects().length>0):Boolean(authorizedButton(target));
   button.hidden=!permitted;button.style.display=permitted?'':'none';
   button.disabled=!permitted;
   const current=key==='altro'?menuGroups.some(([,items])=>items.some(([view])=>view===activeView)):target===activeView;
   if(permitted&&current)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');
  }
 }
 function navigate(nav){
  nav.click();
  syncVisibleButtons();
  window.scrollTo({top:0,behavior:'instant'});
 }
 function openOther(invoker){
  if(document.getElementById('umte-mobile-sheet'))return;
  const dialog=document.createElement('dialog');
  dialog.id='umte-mobile-sheet';
  dialog.setAttribute('aria-labelledby','umte-mobile-sheet-title');
  const card=document.createElement('section');
  const head=document.createElement('header');
  const title=document.createElement('h2');title.id='umte-mobile-sheet-title';title.textContent='Menu';
  const close=document.createElement('button');close.type='button';close.textContent='Chiudi';close.autofocus=true;
  head.append(title,close);card.append(head);
  const items=document.createElement('div');items.id='umsItems';
  const activeView=document.querySelector('.nav-item.active')?.dataset.view;
  for(const [group,targets] of menuGroups){
   const menuSection=document.createElement('section'),heading=document.createElement('h3');
   heading.textContent=group;menuSection.append(heading);
   for(const [view,label] of targets){
    const nav=authorizedButton(view);if(!nav)continue;
    const button=document.createElement('button');button.type='button';button.textContent=label;
    if(activeView===view)button.setAttribute('aria-current','page');
    button.onclick=()=>{dialog.close();navigate(nav);};menuSection.append(button);
   }
   if(menuSection.children.length>1)items.append(menuSection);
  }
  if(!items.children.length){
   const message=document.createElement('p');message.textContent='Nessuna altra funzione autorizzata.';
   items.append(message);
  }
  card.append(items);dialog.append(card);document.body.append(dialog);
  close.onclick=()=>dialog.close();
  dialog.onclick=event=>{if(event.target===dialog)dialog.close();};
  dialog.addEventListener('close',()=>{dialog.remove();invoker.focus({preventScroll:true});});
  dialog.showModal();
 }
 syncVisibleButtons();
 document.addEventListener('umte-render',syncVisibleButtons);
 const sidebar=document.querySelector('.sidebar nav');if(sidebar)new MutationObserver(syncVisibleButtons).observe(sidebar,{subtree:true,attributes:true,attributeFilter:['class','hidden','style']});
 window.addEventListener('resize',syncVisibleButtons);
 for(const button of menuTriggers){
  button.setAttribute('aria-label','Apri menu delle funzioni');
  button.addEventListener('click',event=>{
   if(!matchMedia('(max-width:820px)').matches)return;
   event.preventDefault();event.stopImmediatePropagation();openOther(button);
  },true);
 }
 root.addEventListener('click',event=>{
  const button=event.target.closest('[data-mobile-go]');
  if(!button)return;
  event.preventDefault();event.stopImmediatePropagation();
  const key=button.dataset.mobileGo;
  if(key==='altro'){openOther(button);return;}
  const shortcut=buttons.get(key),nav=shortcut&&authorizedButton(shortcut.target);
  if(nav)navigate(nav);
 },true);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
