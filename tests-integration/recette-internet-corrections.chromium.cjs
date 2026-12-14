const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {readFile}=require('node:fs/promises');
const base=process.env.RECETTE_URL??'http://127.0.0.1:3000';
const collator=new Intl.Collator('fr',{sensitivity:'base'});
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
 try{
 for(const park of ['A','B','C']){
  const page=await browser.newPage({viewport:{width:390,height:844},colorScheme:park==='B'?'light':'dark'});
  const faults=[];
  page.on('pageerror',e=>faults.push(e.message));
  page.on('response',r=>{if(r.status()>=400)faults.push(r.status()+' '+r.url());});
  await page.goto(new URL('/recette-internet-v1/assembly-park-demo/?internet=1&parc='+park,base).href);
  const diagnostic=page.locator('#internet-diagnostic');
  await diagnostic.getByRole('heading').waitFor({timeout:8000});
  const source=diagnostic.locator('select').nth(0),dest=diagnostic.locator('select').nth(1),result=diagnostic.locator('pre');
  const options=await source.locator('option').allTextContents();
  const names=options.slice(1).map(s=>s.split(' / ')[0]);
  assert.deepEqual(names,[...names].sort(collator.compare));
  const select=async (locator,name)=>locator.selectOption({label:(await locator.locator('option').allTextContents()).find(s=>s.startsWith(name+' / '))});
  if(park==='A'){
   await select(source,'PC-CUIVRE');await select(dest,'SRV-FIBRE');
   await diagnostic.getByRole('button',{name:'Ping entre interfaces'}).click();assert.match(await result.innerText(),/^SUCCÈS/);
   await diagnostic.locator('input').nth(0).fill('94.81.10.20');
   await diagnostic.getByRole('button',{name:'Tester HTTP'}).click();assert.match(await result.innerText(),/^SUCCÈS/);
   await diagnostic.getByRole('button',{name:'Arrêter HTTP sur destination'}).click();
   await diagnostic.getByRole('button',{name:'Tester HTTP'}).click();assert.match(await result.innerText(),/^ÉCHEC/);
   await diagnostic.getByRole('button',{name:'Activer HTTP sur destination'}).click();
   await diagnostic.getByRole('button',{name:'Tester HTTP'}).click();assert.match(await result.innerText(),/^SUCCÈS/);
   const admin=page.locator('#admin select[name="admin-asset"]');
   const router=(await admin.locator('option').allTextContents()).find(s=>/RTR|Routeur/i.test(s));
   await admin.selectOption({label:router});
   assert.match(await page.locator('#admin table').innerText(),/92\.(?:6[4-9]|7[0-9])\.\d+\.\d+\/\d+/);
   assert.match(await page.locator('#admin table').innerText(),/80\.10\.246\.2/);
   const wanRow=page.locator('#admin tbody tr').filter({has:page.getByRole('cell',{name:'WAN',exact:true})});
   const cells=await wanRow.locator('td').allTextContents();
   assert.equal(cells.length,7);
   const expected=[...cells[3].split('/'),cells[4],...cells[5].split(', ')];
   assert.equal(expected.length,5);
   assert.ok(expected.every(value=>/^[0-9.]+$/.test(value)));
   await page.locator('#admin').getByRole('button',{name:'Ports et IPv4'}).click();
   const wan=page.locator('#admin form[data-form="router-port"]');
   assert.equal(await wan.locator('[name=mode]').inputValue(),'dhcp');
   for(const [index,name] of ['address','prefix','gateway','wanDns1','wanDns2'].entries()){
    const field=wan.locator('[name='+name+']');
    assert.equal(await field.inputValue(),expected[index],name);
    assert.equal(await field.isDisabled(),true,name);
   }
   const inventory=page.locator('#inventory');
   const originalId=await source.inputValue();
   await inventory.getByRole('button',{name:'PC-CUIVRE · En service',exact:true}).click();
   await inventory.locator('[name=asset-name]').fill('AAA-CUIVRE');
   await inventory.getByRole('button',{name:'Enregistrer',exact:true}).click();
   assert.equal(await source.inputValue(),originalId);
   assert.match((await source.locator('option').allTextContents())[1],/^AAA-CUIVRE/);
  }
  if(park==='B'){
   await select(source,'PC-EXTERNE');
   await diagnostic.locator('input').nth(0).fill('94.81.10.20');
   await diagnostic.locator('input').nth(1).fill('6500');
   await diagnostic.getByRole('button',{name:'Tester HTTP'}).click();assert.match(await result.innerText(),/^SUCCÈS/);
   await diagnostic.locator('input').nth(1).fill('6501');
   await diagnostic.getByRole('button',{name:'Tester HTTP'}).click();assert.match(await result.innerText(),/^ÉCHEC/);
   await select(source,'PC01');await select(dest,'SRV-WEB');
   await diagnostic.getByRole('button',{name:'Ping entre interfaces'}).click();
   assert.match(await result.innerText(),/^SUCCÈS/);
  }
  if(park==='C'){
   const network=page.locator('#network');
   await network.locator('[name=network-asset]').selectOption({label:'SMARTPHONE'});
   const iface=network.locator('[name=network-port]');
   await iface.selectOption({index:1});
   for(const generation of ['4G','6G','5G']){
    await network.locator('[name=network-mobile-sim]').selectOption(generation);
    await network.getByLabel('Connexion mobile').check();
    await network.getByRole('button',{name:'Appliquer',exact:true}).click();
    await page.locator('path[data-medium=cellular]').waitFor({state:'attached'});
   }
   assert.equal(await page.locator('path[data-medium=cellular]').getAttribute('stroke-dasharray'),'6 4');
   const port=network.locator('[name=network-vpn-port]');
   for(const value of ['37114','37115','65535']){
    await port.fill(value);
    assert.equal(await port.inputValue(),value);
    assert.ok((await port.boundingBox()).width>65);
   }
   await page.locator('#admin select[name="admin-asset"]').selectOption({label:'BOX01'});
   const wan=await page.locator('#admin dl div').filter({has:page.getByText('IPv4 WAN de la box',{exact:true})}).locator('dd').innerText();
   assert.match(wan,/^\d{1,3}(?:\.\d{1,3}){3}\/\d{1,2}$/,"IPv4 WAN effective de BOX01");
   await network.locator('[name=network-vpn-router]').selectOption({label:'VPN-INTERNE'});
   await network.locator('[name=network-vpn-ip]').fill(wan.split('/')[0]);
   await network.locator('[name=network-vpn-user]').fill('user');
   await network.locator('[name=network-vpn-password]').fill('fictif');
   await port.fill('37114');
   const connect=network.getByRole('button',{name:'Connecter le VPN',exact:true});
   await connect.click();
   assert.equal(await network.getByRole('status').getAttribute('data-success'),'false');
   // Un refus garde le formulaire et les identifiants saisis.
   await port.fill('37115');
   await connect.click();
   await network.getByRole('button',{name:'Déconnecter le VPN',exact:true}).waitFor({timeout:5000});
  }
  const archir=page.locator('#archir'),zoom=archir.getByLabel('Zoom graphique');
  const narrow=Number(await zoom.inputValue());
  await page.setViewportSize({width:1280,height:900});
  await page.waitForTimeout(100);
  await archir.getByRole('button',{name:'Vue complète'}).click();
  assert.ok(Number(await zoom.inputValue())>=narrow);
  const dl=page.waitForEvent('download');await page.getByRole('button',{name:'Exporter le parc'}).click();
  const data=await readFile(await (await dl).path());
  await page.reload();
  page.once('dialog',dialog=>dialog.accept());
  await page.locator('#restore-file').setInputFiles({name:'parc.json',mimeType:'application/json',buffer:data});
  await page.locator('#save-status[data-success=true]').getByText('Restauration réussie.').waitFor({timeout:5000});
  if(park==='A')assert.match((await source.locator('option').allTextContents())[1],/^AAA-CUIVRE/);
  if(park==='C')assert.equal(await page.locator('path[data-medium=cellular]').count(),1);
  assert.deepEqual(faults,[]);
  console.log(park,'diagnostic, tri, zoom et restauration OK');
  await page.close();
 }
 const dense=await browser.newPage({viewport:{width:800,height:900}});
 await dense.goto(new URL('/assembly-park-demo/?multicable=1&dense=1',base).href);
 const view=dense.getByRole('group',{name:'Cartographie physique du parc'});
 await view.waitFor({timeout:8000});
 const slider=dense.getByLabel('Zoom graphique');
 const automatic=Number(await slider.inputValue());
 assert.ok(automatic<100);
 await slider.fill('125');
 await dense.setViewportSize({width:390,height:844});
 assert.equal(await slider.inputValue(),'125');
 await dense.getByRole('button',{name:'Vue complète'}).click();
 assert.ok(Number(await slider.inputValue())<=automatic);
 await dense.close();
 console.log('ArchirCore dense, tablette et smartphone OK');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
