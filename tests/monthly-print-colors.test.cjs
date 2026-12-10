const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');

const app=fs.readFileSync(path.join(__dirname,'..','app.html'),'utf8');
const palette=app.match(/<style id="shiftPalette">([\s\S]*?)<\/style>/)[0];
const section=(start,end)=>{
  const first=app.indexOf(start),last=app.indexOf(end,first+start.length);
  assert.ok(first>=0&&last>first,'Sezione app non trovata: '+start);
  return app.slice(first,last);
};
const functions=[
  section('  const el=id=>','  function parseDate('),
  section('  function parseDate(','\n'),
  section('  function normalizedShiftCode(','  function shiftCodesDiffer('),
  section('  function shiftCodesDiffer(','\n'),
  section('  function weekDates(','\n'),
  section('  function escapeHtml(','\n'),
  section('  function isStandbyShift(','  function renderShiftTable('),
  section('  const monthlyPrintKey=','  function excelDownload(')
].join('\n');

test('la stampa mensile usa la palette della griglia per teorico ed effettivo',async()=>{
  const executablePath=process.env.UMTE_TEST_CHROMIUM;
  const browser=await chromium.launch(executablePath?{executablePath}:{});
  try{
    const context=await browser.newContext({timezoneId:'Europe/Rome'});
    const page=await context.newPage();
    await page.setContent(`${palette}
      <input id="monthPicker" value="2026-11"><input id="monthNucleus"><input id="monthTeam">
      <input id="monthSearch"><input id="monthPrintVariations" type="checkbox" checked>
      <button id="print">Stampa mensile</button><div id="grid"></div>`);
    await page.addScriptTag({content:`
      const workCodes=new Set(['M','N','P','MIR','M1']);
      const shifts=[
        ['2026-11-02','P','FE'],['2026-11-03','MIR'],['2026-11-04','M1'],
        ['2026-11-05','RGLSR'],['2026-11-06','RISE'],['2026-11-07','RGLS'],
        ['2026-11-08','M','FE'],['2026-11-09','M'],
        ['2026-11-10','M','P'],['2026-11-11','P','CR'],['2026-11-30','M','N'],['2026-12-01','P']
      ];
      const source={shifts:shifts.map(([date,planned,effective=planned])=>({
        date,planned,effective,nucleus:'Nucleo prova',team:'1',personId:'P1',displayName:'Persona Uno',qualification:'Tecnico'
      }))};
      const allDays=shifts.map(shift=>shift[0]);
      const effectiveRecord=record=>record;
      const comparePersonnelRows=()=>0;
      const teamLabel=team=>'Squadra '+team;
      const toast=()=>{};
      ${functions}
      el('grid').innerHTML=['P','RISE','RGLS','M','FE'].map(theoreticalShiftChip).join('')+'<span class="shift-code festive-standby">FE</span>';
      el('print').onclick=openMonthlyPrint;
    `});
    const gridColors=await page.locator('#grid span').evaluateAll(nodes=>nodes.map(node=>getComputedStyle(node).backgroundColor));
    const [standby,rise,rgls,work,absence,festiveStandby]=gridColors;
    assert.equal(new Set(gridColors).size,6);

    async function print(showVariations){
      await page.locator('#monthPrintVariations').setChecked(showVariations);
      await page.locator('#print').click();
      const [popup]=await Promise.all([page.waitForEvent('popup'),page.locator('#monthlyPrintConfirm').click()]);
      await popup.emulateMedia({media:'print'});
      const cells=await popup.locator('tbody .print-shift').evaluateAll(nodes=>nodes.map(node=>{
        const style=getComputedStyle(node);
        return {code:node.textContent,bg:style.backgroundColor,outline:style.outlineStyle,adjust:style.printColorAdjust};
      }));
      return {popup,cells};
    }

    const {popup,cells}=await print(true);
    assert.deepEqual(cells.map(({code,bg,outline})=>[code,bg,outline]),[
      ['FE',festiveStandby,'solid'],['MIR',standby,'none'],['M1',standby,'none'],
      ['RGLSR',standby,'none'],['RISE',rise,'none'],['RGLS',rgls,'none'],
      ['FE',absence,'solid'],['M',work,'none'],['P',standby,'solid'],
      ['CR',standby,'solid'],['N',work,'solid'],['P',standby,'none']
    ]);
    assert.ok(cells.every(cell=>cell.adjust==='exact'));
    assert.equal(await popup.locator('.legend .print-shift-changed').count(),1);
    assert.equal((await popup.pdf({preferCSSPageSize:true})).subarray(0,5).toString(),'%PDF-');
    await popup.close();

    const theoretical=await print(false);
    assert.deepEqual(theoretical.cells.map(({code,bg})=>[code,bg]),[
      ['P',standby],['MIR',standby],['M1',standby],['RGLSR',standby],['RISE',rise],
      ['RGLS',rgls],['M',work],['M',work],['M',work],['P',standby],['M',work],['P',standby]
    ]);
    assert.equal(await theoretical.popup.locator('.print-shift-changed').count(),0);
    await theoretical.popup.close();
  }finally{await browser.close();}
});
