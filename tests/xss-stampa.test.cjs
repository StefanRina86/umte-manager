// XSS nelle finestre di stampa e nei messaggi: esegue nel browser le funzioni REALI estratte da app.html con payload sintetici.
// Uso: node --test tests/xss-stampa.test.cjs   (UMTE_APP_HTML=<percorso app.html> se non nella radice)
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const appPath=[process.env.UMTE_APP_HTML,path.join(process.env.UMTE_ROOT||'.','app.html'),path.join(__dirname,'..','app.html')].filter(Boolean).find(p=>fs.existsSync(p));
const app=appPath?fs.readFileSync(appPath,'utf8'):null;
function extractFn(src,name){
 const i=src.indexOf('function '+name+'(');if(i<0)throw new Error('funzione non trovata: '+name);
 let depth=0,j=src.indexOf('{',i);
 for(;j<src.length;j++){const c=src[j];if(c==='{')depth++;else if(c==='}'){depth--;if(depth===0)return src.slice(i,j+1);}}
 throw new Error('parentesi non bilanciate: '+name);
}
const PAYLOAD_TITLE='</title><img src=x onerror="document.title=\'XSS\'">Programma';
const PAYLOAD_NOTE='<script>document.title="XSS"</script>"><b>bold</b>';
async function runPrint(source){
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage();
  await page.setContent('<div id="toast"></div>');
  await page.addScriptTag({content:`${extractFn(app,'escapeHtml')}\nwindow.toast=()=>{};var weeklyPrintCss='body{font:12px sans-serif}';\n${source}\nwindow.openWeeklyPrint=openWeeklyPrint;`});
  const [popup]=await Promise.all([page.waitForEvent('popup'),page.evaluate(([t,n])=>openWeeklyPrint(t,'<section id="corpo">Corpo attendibile</section>',n),[PAYLOAD_TITLE,PAYLOAD_NOTE])]);
  await popup.waitForLoadState('domcontentloaded');
  await popup.waitForTimeout(100);
  return {title:await popup.title(),imgs:await popup.locator('img').count(),scripts:await popup.locator('script').count(),
   h1:await popup.locator('h1').innerText(),note:await popup.locator('h1 + p').innerText(),body:await popup.locator('#corpo').count()};
 }finally{await browser.close();}
}

test('stampa settimanale: titolo e nota con markup restano testo',{skip:!app},async()=>{
 const r=await runPrint(extractFn(app,'openWeeklyPrint'));
 assert.equal(r.imgs,0);assert.equal(r.scripts,0);
 assert.notEqual(r.title,'XSS');assert.equal(r.title,PAYLOAD_TITLE);
 assert.equal(r.h1,PAYLOAD_TITLE);assert.equal(r.note,PAYLOAD_NOTE);
 assert.equal(r.body,1,'il corpo composto dall\'applicazione resta intatto');
});

test('il test rileva la mancanza di escaping (versione deliberatamente difettosa)',{skip:!app},async()=>{
 const mutant=extractFn(app,'openWeeklyPrint').replace("'</title>'","'</title>'").replace("escapeHtml(title)","title").replace("escapeHtml(title)","title");
 assert.notEqual(mutant,extractFn(app,'openWeeklyPrint'));
 const r=await runPrint(mutant);
 assert.ok(r.imgs>0||r.title==='XSS','il difetto deve essere visibile al test');
});

test('toast: messaggio con markup inserito come testo',{skip:!app},async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage();await page.setContent('<div id="toast"></div>');
  await page.addScriptTag({content:`const el=id=>document.getElementById(id);${extractFn(app,'toast')}`});
  await page.evaluate(()=>toast('<img src=x onerror="window.__x=1">'));
  assert.equal(await page.locator('#toast img').count(),0);assert.equal(await page.evaluate(()=>window.__x),undefined);
 }finally{await browser.close();}
});

test('sinks HTML: nessun campo anagrafico o testo libero interpolato senza helper dentro template HTML',{skip:!app},()=>{
 const re=/\$\{(?!escapeHtml\(|safe\(|esc\(|e\()([A-Za-z_]\w*(?:\[\d+\])?(?:\.\w+)*)\.(displayName|qualification|nucleus|title|notes|note|location|reason|network|number|surname|email|phone)\}/g;
 // consentite: usi come testo (textContent), messaggi di audit/toast/confirm, chiavi di raggruppamento ed esportazioni: elencate per riga di contesto
 const allowedContext=/(safe\(|textContent|adminAudit\(|toast\(|message=|issues\.push|reason:`|notes:`|sourceLabel|\.push\(`|const label=|key=`|=`\$\{week\}|`\$\{\w+\.nucleus\}\|)/;
 const bad=[];
 for(const m of app.matchAll(re)){
  const ctx=app.slice(Math.max(0,m.index-160),m.index+m[0].length+40);
  const html=/innerHTML|insertAdjacentHTML|document\.write|<(td|th|div|span|b|strong|li|option|h\d|p)\b/.test(ctx);
  if(html&&!allowedContext.test(ctx))bad.push(app.slice(0,m.index).split('\n').length+': '+m[0]);
 }
 assert.deepEqual(bad,[],'interpolazioni HTML non protette: '+bad.join(' | '));
});