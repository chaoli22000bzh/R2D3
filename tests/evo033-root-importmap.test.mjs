import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
test('EVO-033 RC4 : racine de test et modules uniques versionnés',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const imports=JSON.parse(html.match(/<script type="importmap">(.*?)<\/script>/s)[1]).imports;
 const names=['assembly-network-admin-ui-v1.js','assembly-v1.js','canon-scan.js','canon-ui.js','canon-view.js','functional-host-v26.js','general-park-v28.js','originals-evidence.js','scan-document.js','scan-originals-ui.js','scan-originals.js'];
 assert.match(html,/V29\.14 RC4/);
 assert.match(html,/printer-window\.css\?v=29\.14\.4/);
 for(const name of names){
  const key='./src/'+name,target=key+'?v=29.14.4';
  assert.ok(existsSync(new URL('../src/'+name,import.meta.url)),name);
  assert.equal(imports[key],target,name);
  for(const [k,v] of Object.entries(imports))if(k.split('?')[0]===key)assert.equal(v,target,k);
 }
});
