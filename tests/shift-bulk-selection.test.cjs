const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright');

const root=path.join(__dirname,'..');
const launch=()=>chromium.launch({headless:true});
const markup=`<!doctype html><html><head></head><body>
 <section id="shifts">
  <div class="page-heading"><h1>Turni</h1><button data-open="variation">Nuova variazione</button></div>
  <div class="toolbar"><label>Visualizzazione<select id="shiftPeriodMode"><option value="week">Settimana</option><option value="month">Mese</option></select></label></div>
  <div id="shiftWeeklyPanel"><table><tbody id="shiftBody">
   <tr><td class="editable-day" data-day-person="P1" data-day-date="2026-12-10"><span class="shift-code">M</span></td></tr>
   <tr><td class="editable-day" data-day-person="P2" data-day-date="2026-12-11"><span class="shift-code">P</span></td></tr>
  </tbody></table></div>
  <div id="shiftMonthlyPanel"><table><tbody id="monthBody"></tbody></table></div>
 </section>
 <select id="variationShift"><optgroup label="Turni"><option value="M">M</option><option value="P">P</option><option value="N">N</option></optgroup><optgroup label="Assenze"><option value="C">C</option></optgroup></select>
</body></html>`;

async function pageFor(browser,role,{variations=[]}={}){
 const page=await browser.newPage({viewport:{width:1280,height:800}});
 await page.setContent(markup);
 await page.evaluate(({role,variations})=>{
  const baselines={'P1|2026-12-10':{planned:'M',effective:'M'},'P2|2026-12-11':{planned:'P',effective:'P'}};
  window.__calls={persist:0,render:0,audit:[],toast:[]};
  window.UMTE_SHARED={user:{role,name:'Utente prova'}};
  window.UMTELeave={
   state:{variations:structuredClone(variations)},can:permission=>permission==='variation',
   people:()=>[{id:'P1',displayName:'Persona Uno'},{id:'P2',displayName:'Persona Due'}],
   baselineRecord:(personId,date)=>baselines[personId+'|'+date]||null,
   invalidateShiftIndexes:()=>{},evaluate:(personId,date,shift)=>({level:shift==='N'&&personId==='P2'?'amber':'green',detail:'Controllo '+personId+' '+date}),
   persist:()=>window.__calls.persist++,renderAll:()=>window.__calls.render++,audit:(...args)=>window.__calls.audit.push(args),toast:message=>window.__calls.toast.push(message)
  };
 },{role,variations});
 await page.addScriptTag({path:path.join(root,'shift-bulk-selection.js')});
 return page;
}

test('la modifica multipla compare solo per CUM, specialisti e amministrativi',async()=>{
 const browser=await launch();
 try{
  for(const role of ['owner','specialist','administrative']){
   const page=await pageFor(browser,role);assert.equal(await page.locator('#bulkShiftToggle').count(),1,role);await page.close();
  }
  for(const role of ['chief','preposto','viewer']){
   const page=await pageFor(browser,role);assert.equal(await page.locator('#bulkShiftToggle').count(),0,role);await page.close();
  }
 }finally{await browser.close();}
});

test('seleziona persone e giorni diversi e salva tutte le variazioni una sola volta',async()=>{
 const browser=await launch();
 try{
  const page=await pageFor(browser,'owner');
  await page.locator('#bulkShiftToggle').click();
  await page.locator('[data-day-person="P1"]').click();
  await page.locator('[data-day-person="P2"]').click();
  assert.match(await page.locator('#bulkShiftBar').innerText(),/2 celle selezionate · 2 persone/);
  await page.locator('#bulkShiftBar').getByRole('button',{name:'Applica modifica'}).click();
  await page.locator('#bulkShiftCode').selectOption('N');
  await page.locator('#bulkShiftReason').fill('Esigenza operativa comune');
  await page.locator('#bulkShiftSave').click();
  const result=await page.evaluate(()=>({variations:window.UMTELeave.state.variations,calls:window.__calls,active:document.getElementById('shifts').classList.contains('bulk-shift-active')}));
  assert.equal(result.variations.length,2);
  assert.deepEqual(result.variations.map(v=>[v.personId,v.date,v.shift,v.reason]),[
   ['P1','2026-12-10','N','Esigenza operativa comune'],['P2','2026-12-11','N','Esigenza operativa comune']
  ]);
  assert.equal(result.calls.persist,1);assert.equal(result.calls.render,1);assert.equal(result.calls.audit.length,1);assert.equal(result.active,false);
 }finally{await browser.close();}
});

test('il valore uguale alla base elimina la variazione senza creare un falso scostamento',async()=>{
 const browser=await launch();
 try{
  const page=await pageFor(browser,'administrative',{variations:[{id:'VAR-P1-2026-12-10',personId:'P1',personName:'Persona Uno',date:'2026-12-10',shift:'N'}]});
  await page.locator('#bulkShiftToggle').click();await page.locator('[data-day-person="P1"]').click();await page.getByRole('button',{name:'Applica modifica'}).click();
  await page.locator('#bulkShiftCode').selectOption('M');await page.locator('#bulkShiftSave').click();
  assert.deepEqual(await page.evaluate(()=>window.UMTELeave.state.variations),[]);
  assert.equal(await page.evaluate(()=>window.__calls.persist),1);
 }finally{await browser.close();}
});

test('una giornata collegata a un evento non viene sovrascritta in blocco',async()=>{
 const browser=await launch();
 try{
  const existing={id:'EVENT-1',personId:'P1',personName:'Persona Uno',date:'2026-12-10',shift:'MF',sourceEventId:'COURSE-1'};
  const page=await pageFor(browser,'specialist',{variations:[existing]});
  await page.locator('#bulkShiftToggle').click();await page.locator('[data-day-person="P1"]').click();await page.getByRole('button',{name:'Applica modifica'}).click();
  await page.locator('#bulkShiftCode').selectOption('N');
  assert.equal(await page.locator('#bulkShiftErrors').isVisible(),true);
  await page.locator('#bulkShiftSave').click();
  assert.deepEqual(await page.evaluate(()=>window.UMTELeave.state.variations),[existing]);
  assert.equal(await page.evaluate(()=>window.__calls.persist),0);
 }finally{await browser.close();}
});
