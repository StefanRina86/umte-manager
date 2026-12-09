// Verifica statica e funzionale dell'escaping in app.html (nessun browser necessario).
// Uso: node --test tests/xss-escape.test.cjs        (UMTE_ROOT=<cartella> per un'altra posizione di app.html)
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=process.env.UMTE_ROOT||path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'app.html'),'utf8');
const inline=[...html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g)].filter(m=>!/type="application\/x-umte-deferred"/.test(m[1]));

test('tutti gli script inline di app.html sono sintatticamente validi',()=>{
 assert.ok(inline.length>5);
 inline.forEach((m,i)=>{ if(/type="(?!text\/javascript|module)[^"]+"/.test(m[1]))return; assert.doesNotThrow(()=>new vm.Script(m[2],{filename:'inline-'+i}),'blocco '+i); });
});

test('nessuna interpolazione HTML non protetta su campi anagrafici',()=>{
 const forbidden=['${rs[0].displayName}','${rs[0].qualification}','${first.displayName}','${first.qualification}',
  '${p.displayName}','${p.nucleus}</td>','${p.nucleus}</option>','${record.person.displayName}','${record.person.qualification}','${record.person.nucleus}',
  '${nucleusName}','${teamName}','<span>${memberNames}</span>','<option>${n}</option>','Turno ${rotations[0]}','<strong>${e.title}</strong>','="${o.number}"','="${p.id}"','<td>${p.id}</td>'];
 for(const f of forbidden)assert.equal(html.includes(f),false,'interpolazione non protetta: '+f);
});

test('attributi con id/codici di dati non protetti',()=>{
 const re=/="\$\{(?:record\.id|record\.person\.id|rule\.id|rule\.code|event\.id|entry\.id|o\.number|p\.id|person\.id|activity\.id|item\.code|record\.personId|record\.date|doc\.kind)\}"/g;
 assert.deepEqual(html.match(re)||[],[]);
});

test('escapeHtml neutralizza tag e uscita da attributo',()=>{
 const m=html.match(/function escapeHtml\(s\)\{[^\n]*\}/);
 assert.ok(m,'escapeHtml non trovata');
 const escapeHtml=vm.runInNewContext('('+m[0].replace(/^function escapeHtml/,'function')+')');
 const out=escapeHtml('"><img src=x onerror=alert(1)>&');
 assert.equal(/[<>"]/.test(out),false);
 assert.match(out,/&amp;$/);
});