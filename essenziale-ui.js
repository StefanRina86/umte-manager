(function(){'use strict';
function init(){const api=window.UMTELeave;if(!window.UMTE_ESSENTIAL||!api)return;document.body.classList.add('essential-mode');
const css=document.createElement('style');css.textContent=`.essential-mode [data-essential-off],.essential-mode .job-docs,.essential-mode [data-print-briefing],.essential-mode #dossiers,.essential-mode #matApp{display:none!important}.essential-mode .sidebar nav{gap:4px;overflow-y:auto;min-height:0}.essential-mode .nav-item{padding:11px 12px}.essential-status{padding:10px 34px;background:#fff5dc;color:#654a14;border-bottom:1px solid #e8d8ad;font-size:.85rem}.essential-home-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;margin:20px 0}.essential-home-actions .panel{display:grid;gap:10px;align-content:start}.essential-home-actions h2{margin:0}.essential-home-actions p{margin:0;line-height:1.5}.essential-home-actions .button{justify-self:start}.essential-home-help{line-height:1.7}.essential-mode .activity-toolbar label:has(#activityLayout){display:none}@media(max-width:760px){.essential-home-actions{grid-template-columns:1fr}.essential-status{padding:10px 18px}}`;
document.head.append(css);
const off=node=>{if(node)node.dataset.essentialOff='1';};
['dossiers','matApp'].forEach(id=>off(document.querySelector('.nav-item[data-view="'+id+'"]')));
const nav=[...document.querySelectorAll('.nav-item')].filter(n=>!n.dataset.essentialOff);nav.forEach((n,i)=>{const number=n.querySelector('span');if(number)number.textContent=String(i+1).padStart(2,'0');});
['activityDocuments','odlRows','activityAnomalyCandidates'].forEach(id=>off(document.getElementById(id)?.closest('fieldset')));
['activitySource','activityReference'].forEach(id=>off(document.getElementById(id)?.closest('label')));
off(document.querySelector('#activities .activity-rule'));off(document.getElementById('activityHoursCount')?.closest('article')); 
off(document.getElementById('adminArea')?.querySelector('option[value="odl"]'));
const deferredTypes=['Cantiere da verbale','Avviso diagnostica'];document.querySelectorAll('#activityType option').forEach(o=>{if(deferredTypes.includes(o.value))off(o);});
function render(){const active=document.querySelector('.view.active');if(active&&!window.UMTEEssential.activeViews.includes(active.id))document.querySelector('.nav-item[data-view="dashboard"]')?.click();}
document.addEventListener('click',e=>{const button=e.target.closest('.nav-item');if(button?.dataset.essentialOff){e.preventDefault();e.stopImmediatePropagation();return;}if(e.target.closest('[data-view="dashboard"],#loginButton'))setTimeout(render,0);},true);
document.addEventListener('umte-render',render);render();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
