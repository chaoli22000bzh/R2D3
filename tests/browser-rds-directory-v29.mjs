import {createProductFixture} from "./fixtures/diagnostic-product-v29.mjs";
import {createRequire} from "node:module";
const {chromium}=createRequire(import.meta.url)("playwright");
const url=process.env.DIAGNOSTIC_PRODUCT_URL;
if(!url)throw Error("DIAGNOSTIC_PRODUCT_URL requis");
const fixture=createProductFixture();
fixture.start();
fixture.setActor("system-admin");
const save=JSON.parse(JSON.stringify(fixture.exportPark()));
fixture.destroy();
const s=save.assembly.modules.identity;
const tech=s.accounts.find(a=>a.login==='technicien');
const groupId=s.groupMemberships.find(m=>m.memberId===tech.id).groupId;
tech.login='marie.dupont';tech.displayName='Marie Dupont';
for(let n=1;n<=40;n++){
 const id='account-'+(++s.nextIds.account);
 s.accounts.push({...tech,id,login:'support'+n,displayName:'Agent '+n,locked:n===39,enabled:n!==38});
 if(n!==40)s.groupMemberships.push({groupId,memberType:'account',memberId:id});
}

import assert from 'node:assert/strict';
const br=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try{
const p=await br.newPage({viewport:{width:1440,height:950}});
p.setDefaultTimeout(10000);const errors=[];p.on("pageerror",e=>errors.push(e.message));
const btn=(w,name)=>w.getByRole('button',{name,exact:true});
await p.goto(url);
await btn(p,'Sauvegardes').click();
await p.locator('input[type=file]').setInputFiles({name:"domaine.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(save))});
await btn(p,'Restaurer').click();
await p.getByRole('link',{name:'PC01',exact:true}).waitFor();
await p.locator('#demo-role').selectOption('user-1');
await btn(p,'Tickets').click();await btn(p,'Incident diagnostic V29').click();
await btn(p.locator('.d3-ticket-heading'),'Diagnostic').click();
await btn(p,'SRV-FICHIERS').click();await btn(p,'Bureau à distance').click();
const input=w=>w.getByRole('combobox',{name:'Nom d’utilisateur'});
await input(p).click();
const labels=await p.locator('.rds-picker [role=option]').allTextContents();
console.log(labels.length,labels.slice(0,3),labels.at(-1));
assert.equal(labels.length,39);
assert.ok(!labels.some(t=>/support(38|39|40)$|technicien/.test(t)));
await input(p).fill('support37');await input(p).press('ArrowDown');await input(p).press('Enter');
assert.equal(await input(p).inputValue(),'Domaine : support37');
const popup=p.waitForEvent('popup');await btn(p,'Détacher').click();
const w=await popup;w.setDefaultTimeout(8000);w.on("pageerror",e=>errors.push(e.message));
await input(w).waitFor();
assert.equal(await input(w).inputValue(),'Domaine : support37');
await input(w).fill('DUPONT');
await w.getByRole('option',{name:'Domaine : marie.dupont'}).click();
assert.equal(await w.getByRole('listbox').count(),0);
await w.locator('[name=rds-password]').fill('1');await btn(w,'Connexion').click();
await btn(w,'Déconnecter').waitFor();
console.log('OK RDS domaine détaché');
await btn(w,'Déconnecter').click();await btn(w,'Bureau à distance').click();
await btn(w,'Rattacher').click();
await input(p).fill('support37');await p.locator('[name=rds-password]').fill('1');await btn(p,'Connexion').click();
await btn(p,'Déconnecter').waitFor();console.log('OK RDS domaine rattaché');
assert.deepEqual(errors,[]);
}finally{await br.close()}
