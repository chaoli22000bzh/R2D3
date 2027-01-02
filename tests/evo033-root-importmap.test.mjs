import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
test('EVO-033 RC5 : racine de test et modules uniques versionnés',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const imports=JSON.parse(html.match(/<script type="importmap">(.*?)<\/script>/s)[1]).imports;
 const names=['assembly-desktop-ui-v1.js','assembly-network-admin-ui-v1.js','assembly-v1.js','brother-driver-ui.js','brother-driver.js','canon-hardware.js','canon-scan.js','canon-style.js','canon-ui.js','canon-view.js','functional-host-v26.js','general-park-v28.js','originals-evidence.js','pedagogical-trace-v29.js','print-kdf.js','print-service-v1.js','printer-admin-ui-v1.js','printer-window.js','scan-document.js','scan-originals-ui.js','scan-originals.js','windows-printers-ui-v1.js','windows-printers-v1.js','windows-spool-ui-v1.js','windows-spool-v1.js'];
 assert.match(html,/V29\.14 RC5/);
 assert.match(html,/printer-window\.css\?v=29\.14\.5/);
 assert.equal(imports['./src/print-kdf.js?v=1'],imports['./src/print-kdf.js']);
 for(const name of names){
  const key='./src/'+name,target=key+'?v=29.14.5';
  assert.ok(existsSync(new URL('../src/'+name,import.meta.url)),name);
  assert.equal(imports[key],target,name);
  for(const [k,v] of Object.entries(imports))if(k.split('?')[0]===key)assert.equal(v,target,k);
 }
});
