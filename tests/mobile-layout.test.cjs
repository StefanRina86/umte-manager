const {test}=require('node:test');const assert=require('node:assert/strict');const path=require('node:path');const {chromium}=require('playwright');const url='file://'+path.join(__dirname,'fixtures','mobile-shifts.html');
for(const width of [375,390,430,768]){
 test('mobile schedule '+width+'px: cards readable and click days',async()=>{
  const browser=await chromium.launch({headless:true});try{
   const page=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:1});
   await page.goto(url);
   assert.equal(await page.locator('.umte-mobile-week').isVisible(),true);
   assert.equal(await page.locator('.umte-original-week-table').isVisible(),true);
   await page.locator('.umte-mobile-view-toggle').click();
   assert.equal(await page.locator('.umte-original-week-table').isVisible(),false);
   assert.equal(await page.locator('.umte-mobile-week select option').count(),2);
   assert.equal(await page.locator('.umte-mobile-week-cards .umte-mobile-day').count(),14);
   await page.locator('.umte-mobile-week-cards .umte-mobile-day').first().click();
   assert.deepEqual(await page.evaluate(()=>window.__dayClicks),['T1:2026-11-09']);
   await page.locator('.umte-mobile-week select').selectOption({index:1});
   assert.match(await page.locator('.umte-mobile-week-cards').innerText(),/Persona Test Due/);
   assert.match(await page.locator('.umte-mobile-week-cards').innerText(),/Persona Test Uno/);
   assert.deepEqual(await page.locator('.umte-mobile-week select option').allTextContents(),['Tutti i nuclei','SEDE TEST']);
   assert.equal(await page.locator('.umte-mobile-week-cards .umte-mobile-day').count(),14);
   const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth);
   assert.ok(overflow<=2,'Horizontal overflow '+overflow+'px');
   await page.screenshot({path:path.join(process.env.RUNNER_TEMP||'/tmp','umte-mobile-'+width+'.png'),fullPage:true});
  }finally{await browser.close();}
 });
}
test('desktop 1440px: original table stays visible, mobile cards hidden',async()=>{
 const browser=await chromium.launch({headless:true});try{
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  await page.goto(url);
  assert.equal(await page.locator('.umte-original-week-table').isVisible(),true);
  assert.equal(await page.locator('.umte-mobile-week').isVisible(),false);
  await page.screenshot({path:path.join(process.env.RUNNER_TEMP||'/tmp','umte-desktop-1440.png'),fullPage:true});
 }finally{await browser.close();}
});


for(const width of [375,1440]){
 test('weekly competence archive '+width+'px keeps separate records and filters',async()=>{
  const browser=await chromium.launch({headless:true});
  try{
   const page=await browser.newPage({viewport:{width,height:900}});
   await page.setContent('<section id="competencies"><div class="toolbar"><input id="accountingMonth" type="month"><input id="accountingFrom" type="date"><input id="accountingTo" type="date"></div><div class="table-panel"><div class="table-scroll"><table><thead><tr>'+Array.from({length:9},(_,i)=>'<th>'+i+'</th>').join('')+'</tr></thead><tbody id="competenceBody"></tbody></table></div></div></section>');
   await page.evaluate(()=>{
    const r=[{id:'a',personId:'1',personName:'Rossi',nucleus:'Arona',date:'2026-12-28',allowances:{line:true},imanRegistered:false},{id:'b',personId:'1',personName:'Rossi',nucleus:'Arona',date:'2027-01-02',allowances:{line:true,overtime:true},overtimeStart:'15:00',overtimeEnd:'16:00',imanRegistered:true},{id:'c',personId:'2',personName:'Rossi',nucleus:'Laveno',date:'2027-01-02',allowances:{line:true},imanRegistered:false}];
    window.UMTELeave={state:{competencies:r}};
    window.makeRows=()=>{document.getElementById('competenceBody').innerHTML=r.map(x=>'<tr data-competence-record="'+x.id+'"><td>'+x.date+'</td><td><strong>'+x.personName+'</strong></td><td>'+x.nucleus+'</td><td>Indennità</td><td>08/01/2027</td><td><span class="status">Aggiornata</span></td><td>Manuale</td><td><label><input data-iman-competence="'+x.id+'" type="checkbox" '+(x.imanRegistered?'checked':'')+'>iMAN</label></td><td><button data-edit-competence="'+x.id+'">Modifica</button></td></tr>').join('');};
    window.makeRows();window.events=[];
    document.getElementById('competenceBody').addEventListener('click',e=>{if(e.target.dataset.editCompetence)window.events.push(e.target.dataset.editCompetence);});
    document.getElementById('accountingFrom').addEventListener('change',()=>window.events.push('filter'));
   });
   await page.addScriptTag({path:path.join(__dirname,'..','competence-layout-fixes.js')});
   assert.equal(await page.locator('[data-week-header]').count(),2);
   assert.match(await page.locator('[data-week-header]').first().innerText(),/28\/12\/2026 – 03\/01\/2027/);
   assert.match(await page.locator('[data-week-header]').first().innerText(),/Indennità di linea × 2/);
   assert.equal(await page.locator('tr[data-compact-id="a"]').isVisible(),false);
   await page.locator('[data-week-header] button').first().click();
   assert.equal(await page.locator('tr[data-compact-id="a"]').isVisible(),true);
   assert.equal(await page.locator('tr[data-compact-id="c"]').isVisible(),false);
   await page.locator('tr[data-compact-id="a"] summary').click();
   await page.locator('tr[data-compact-id="a"] [data-edit-competence]').click();
   await page.locator('#umteCompWeekPicker').fill('2027-01-01');
   assert.equal(await page.locator('#accountingFrom').inputValue(),'2026-12-28');
   assert.equal(await page.locator('#accountingTo').inputValue(),'2027-01-03');
   assert.deepEqual(await page.evaluate(()=>window.events),['a','filter']);
   await page.evaluate(()=>window.makeRows());
   await page.waitForSelector('[data-week-header]');
   assert.equal(await page.locator('[data-week-header]').count(),2);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'horizontal overflow');
  }finally{await browser.close();}
 });
}
test('mobile menu contains authorized destinations, bottom bar has four quick actions',async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage({viewport:{width:390,height:900}});
  await page.setContent('<aside class="sidebar"><nav>'+['dashboard','shifts','activities','reports','competencies','administration'].map(v=>'<button class="nav-item'+(v==='dashboard'?' active':'')+'" data-view="'+v+'" '+(v==='administration'?'hidden':'')+'>'+v+'</button>').join('')+'</nav></aside><header class="topbar"><button class="menu-toggle">Menu</button></header><nav class="umte-mobilebar">'+['dashboard','turni','attivita','rapportini','altro'].map(k=>'<button data-mobile-go="'+k+'">'+k+'</button>').join('')+'</nav>');
  await page.addStyleTag({content:'.sidebar{position:absolute;left:-1000px}.menu-toggle{display:block}'});
  await page.evaluate(()=>{window.navClicks=[];document.querySelectorAll('.nav-item').forEach(n=>n.onclick=()=>window.navClicks.push(n.dataset.view));});
  await page.addScriptTag({path:path.join(__dirname,'..','mobile-navigation.js')});
  assert.equal(await page.locator('.umte-mobilebar button:visible').count(),4);
  await page.locator('.topbar .menu-toggle').click();
  assert.equal(await page.getByRole('button',{name:'Competenze',exact:true}).isVisible(),true);
  assert.equal(await page.locator('#umsItems button').count(),5);
  await page.getByRole('button',{name:'Competenze',exact:true}).click();
  assert.deepEqual(await page.evaluate(()=>window.navClicks),['competencies']);
  await page.locator('#umte-mobile-sheet').waitFor({state:'detached'});
 }finally{await browser.close();}
});
