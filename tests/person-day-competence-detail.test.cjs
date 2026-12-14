const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const root=path.join(__dirname,'..');
const detail=fs.readFileSync(path.join(root,'person-day-competences.js'),'utf8');
const bootstrap=fs.readFileSync(path.join(root,'cloud-bootstrap.js'),'utf8');
const index=fs.readFileSync(path.join(root,'index.html'),'utf8');

test('la finestra della giornata mostra il dettaglio delle competenze registrate',()=>{
  assert.match(detail,/document\.getElementById\('dayDialog'\)/);
  assert.match(detail,/modal\.dataset\.personId/);
  assert.match(detail,/modal\.querySelector\('\.day-actions'\)/);
  for(const label of ['Chiamata','Straordinario','Reperibilità','Trasferta','Indennità linea','Cantiere notturno','Galleria','Mansione superiore']){
    assert.ok(detail.includes(label),`tipologia visibile: ${label}`);
  }
  assert.match(detail,/fieldLabels/);
  assert.match(detail,/r\.status==='approved'\?'Certificata'/);
});

test('i browser scaricano la nuova versione senza riutilizzare la cache precedente',()=>{
  assert.match(bootstrap,/person-day-competences\.js\?v=dettaglio-giornata-20261214/);
  assert.match(index,/cloud-bootstrap\.js\?v=20261214-dettaglio-competenze/);
});
