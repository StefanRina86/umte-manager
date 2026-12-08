/* UMTE Manager - Cruscotto scadenze (finestra di sola lettura).
 * Vista trasversale di abilitazioni e requisiti di sicurezza in scadenza o scaduti, per fascia (7/15/30/60/90 giorni), nucleo,
 * categoria e persona, con esportazione CSV. Usa soltanto lo stato autorizzato dal server e le funzioni di calcolo già presenti
 * (window.UMTEScadenzeMotore). Tutto il testo è inserito con textContent. */
(()=>{
'use strict';
const rules=window.UMTEScadenze;
if(!rules||window.UMTECruscottoScadenze)return;
const romeToday=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const snapshot=()=>window.UMTEAuthorizedState?.get()||null;
const authorized=()=>{const s=snapshot();return s?.user?.id&&s.user.permissions?.includes('viewCompetencies')?s.data:null;};
const isAvailable=()=>!!(authorized()&&window.UMTEScadenzeMotore);
const compute=()=>{try{const data=authorized(),engine=window.UMTEScadenzeMotore;if(!data||!engine)return null;return rules.collect({data,engine,asOf:romeToday()});}catch{return null;}};

const style=document.createElement('style');
style.textContent=`
#umteScadOverlay{position:fixed;inset:0;z-index:70;background:rgba(10,25,35,.55);display:flex;align-items:flex-start;justify-content:center;padding:calc(env(safe-area-inset-top,0px) + 12px) 12px calc(env(safe-area-inset-bottom,0px) + 12px);overflow:auto}
#umteScadOverlay[hidden]{display:none}
#umteScad{background:var(--white,#fff);color:var(--ink,#153a4b);border-radius:16px;width:min(980px,100%);padding:16px;box-sizing:border-box}
#umteScad h2{margin:0;font-size:18px}
#umteScad .us-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px}
#umteScad button,#umteScad select,#umteScad input{font:inherit;min-height:44px;border:1px solid var(--line,#cad9df);border-radius:10px;background:var(--white,#fff);color:inherit;padding:0 10px;box-sizing:border-box}
#umteScad button{cursor:pointer}
#umteScad :focus-visible{outline:3px solid var(--blue,#216786);outline-offset:2px}
#umteScad .us-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(104px,1fr));gap:8px;margin-bottom:10px}
#umteScad .us-tiles button{display:grid;text-align:left;padding:8px 10px;line-height:1.25}
#umteScad .us-tiles button[aria-pressed="true"]{outline:3px solid var(--blue,#216786)}
#umteScad .us-tiles b{font-size:22px}
#umteScad .us-tiles button[data-b="scadute"] b{color:var(--red,#b3261e)}
#umteScad .us-filters{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-bottom:10px}
#umteScad .us-wrap{overflow-x:auto;border:1px solid var(--line,#cad9df);border-radius:10px}
#umteScad table{border-collapse:collapse;width:100%;min-width:620px}
#umteScad th,#umteScad td{padding:8px 10px;text-align:left;border-bottom:1px solid var(--line,#cad9df);vertical-align:top}
#umteScad td.us-exp{color:var(--red,#b3261e);font-weight:700}
#umteScad .us-note{opacity:.8;margin:8px 0 0;font-size:13px}
#umteScad .us-foot{display:flex;gap:8px;align-items:center;justify-content:space-between;margin-top:10px;flex-wrap:wrap}`;
document.head.append(style);

const overlay=document.createElement('div');overlay.id='umteScadOverlay';overlay.hidden=true;
const dlg=document.createElement('section');dlg.id='umteScad';dlg.setAttribute('role','dialog');dlg.setAttribute('aria-modal','true');dlg.setAttribute('aria-label','Cruscotto scadenze');
overlay.append(dlg);
const st={bucket:'',nucleus:'',category:'',query:''};
let opener=null,lastResult=null;
const mk=(tag,props,...kids)=>{const e=document.createElement(tag);for(const[k,v]of Object.entries(props||{})){if(k==='text')e.textContent=v;else if(k==='dataset')Object.assign(e.dataset,v);else e.setAttribute(k,v);}e.append(...kids);return e;};
const fmt=d=>d?d.split('-').reverse().join('/'):'—';

function render(){
 const res=compute();lastResult=res;
 dlg.replaceChildren();
 const close=mk('button',{type:'button','aria-label':'Chiudi',text:'✕',id:'umteScadClose'});close.addEventListener('click',closeDlg);
 dlg.append(mk('div',{class:'us-head'},mk('h2',{text:'Cruscotto scadenze'}),close));
 if(!res){dlg.append(mk('p',{text:'Dati non disponibili per il tuo profilo.'}));return;}
 const sum=rules.summarize(res.items);
 const tiles=mk('div',{class:'us-tiles',role:'group','aria-label':'Fasce di scadenza'});
 for(const b of rules.BUCKETS){
  const t=mk('button',{type:'button','aria-pressed':String(st.bucket===b),dataset:{b}},mk('span',{text:rules.BUCKET_LABEL[b]}),mk('b',{text:String(sum.total[b])}));
  t.addEventListener('click',()=>{st.bucket=st.bucket===b?'':b;render();dlg.querySelector(`[data-b="${b}"]`)?.focus();});
  tiles.append(t);
 }
 dlg.append(tiles);
 const nuclei=[...new Set(res.items.map(i=>i.nucleus))].sort();
 const selN=mk('select',{'aria-label':'Nucleo'},mk('option',{value:'',text:'Tutti i nuclei'}));
 nuclei.forEach(n=>selN.append(mk('option',{value:n,text:n})));selN.value=st.nucleus;
 selN.addEventListener('change',()=>{st.nucleus=selN.value;render();dlg.querySelector('select[aria-label="Nucleo"]').focus();});
 const selC=mk('select',{'aria-label':'Categoria'},mk('option',{value:'',text:'Tutte le categorie'}),mk('option',{value:'abilitazione',text:'Abilitazioni'}),mk('option',{value:'sicurezza',text:'Sicurezza'}));selC.value=st.category;
 selC.addEventListener('change',()=>{st.category=selC.value;render();dlg.querySelector('select[aria-label="Categoria"]').focus();});
 const q=mk('input',{type:'search','aria-label':'Cerca persona o voce',placeholder:'Cerca persona o voce'});q.value=st.query;
 q.addEventListener('input',()=>{st.query=q.value;const pos=q.selectionStart;render();const n=dlg.querySelector('input[type="search"]');n.focus();try{n.setSelectionRange(pos,pos);}catch{}});
 dlg.append(mk('div',{class:'us-filters'},selN,selC,q));
 const rows=rules.filter(res.items,st);
 const table=mk('table',{},mk('thead',{},mk('tr',{},...['Persona','Nucleo','Voce','Stato','Scadenza','Giorni'].map(h=>mk('th',{scope:'col',text:h})))));
 const tb=mk('tbody');
 for(const i of rows.slice(0,500)){
  const tr=mk('tr',{},mk('td',{text:i.personName}),mk('td',{text:i.nucleus}),mk('td',{text:(i.category==='sicurezza'?'Sicurezza · ':'')+i.label}),
   mk('td',{text:i.state==='expired'?'Scaduta':'In scadenza',class:i.state==='expired'?'us-exp':''}),mk('td',{text:fmt(i.date)}),mk('td',{text:i.daysLeft==null?'—':String(i.daysLeft)}));
  tb.append(tr);
 }
 if(!rows.length)tb.append(mk('tr',{},mk('td',{colspan:'6',text:'Nessuna scadenza corrisponde ai filtri.'})));
 table.append(tb);
 dlg.append(mk('div',{class:'us-wrap'},table));
 const exp=mk('button',{type:'button',id:'umteScadExport',text:'Esporta CSV'});
 exp.addEventListener('click',()=>{
  const blob=new Blob(['\ufeff'+rules.toCsv(rows)],{type:'text/csv;charset=utf-8'});
  const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='scadenze-'+romeToday()+'.csv';
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 });
 const go=mk('button',{type:'button',text:'Apri competenze'});
 go.addEventListener('click',()=>{closeDlg();const t=document.querySelector('[data-view="competencies"]');if(t&&!t.hidden)t.click();});
 dlg.append(mk('div',{class:'us-foot'},mk('span',{text:rows.length+' di '+res.items.length+' scadenze'+(rows.length>500?' (mostrate le prime 500; l\u2019esportazione le contiene tutte)':'')}),mk('span',{},go,' ',exp)));
 dlg.append(mk('p',{class:'us-note',text:'Calcolate con le regole già presenti nel gestionale, sui dati visibili al tuo profilo. Stato aggiornato al '+fmt(romeToday())+'.'}));
}
function open(){if(!isAvailable())return false;opener=document.activeElement;render();overlay.hidden=false;dlg.querySelector('#umteScadClose')?.focus();return true;}
function closeDlg(){overlay.hidden=true;dlg.replaceChildren();lastResult=null;Object.assign(st,{bucket:'',nucleus:'',category:'',query:''});if(opener&&opener.isConnected)opener.focus();}
document.addEventListener('keydown',e=>{
 if(overlay.hidden)return;
 if(e.key==='Escape'){closeDlg();return;}
 if(e.key==='Tab'){const f=[...dlg.querySelectorAll('button,select,input')].filter(x=>!x.disabled);if(!f.length)return;
  const a=f[0],z=f[f.length-1];if(e.shiftKey&&document.activeElement===a){e.preventDefault();z.focus();}else if(!e.shiftKey&&document.activeElement===z){e.preventDefault();a.focus();}}
});
overlay.addEventListener('click',e=>{if(e.target===overlay)closeDlg();});
document.addEventListener('umte:data-changed',()=>{if(!isAvailable())closeDlg();else if(!overlay.hidden)render();});
document.body.append(overlay);
window.UMTECruscottoScadenze=Object.freeze({open,close:closeDlg,isAvailable,compute});
})();