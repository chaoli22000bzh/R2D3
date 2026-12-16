import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {chromium} from "playwright";
const browser=await chromium.launch();
const sourceDir=join(process.env.RUNNER_TEMP,"bk-accepted");
const functional=raw=>{
  assert.equal(raw?.format,"r2d3-functional-state");
  return raw;
};
const autonomous=raw=>{
  assert.equal(raw.format,"r2d3-functional-state");
  assert.equal(raw.version,2);
  assert.equal(raw.autonomous?.version,1);
  const d=raw.autonomous.definition;
  assert.equal(d.format,"r2d3-assembly-scenario");
  assert.equal(d.scenarioId,raw.assembly.scenarioId);
  assert.equal(d.scenarioVersion,raw.assembly.scenarioVersion);
  assert.equal(!!d.storage,!!raw.assembly.modules.storage);
  assert.deepEqual(raw.scope,raw.d3.scope);
  assert.ok(!Object.hasOwn(raw.autonomous,"permissions")&&!Object.hasOwn(raw.autonomous,"policy"));
  return raw;
};
const native=raw=>raw?.format==="r2d3-assembly-state"?raw:functional(raw).assembly;
const reg=raw=>native(raw).modules.registry;
const assets=s=>reg(s).assets.map(a=>[a.id,a.name]).sort((a,b)=>a[0].localeCompare(b[0]));
try {
  for (const colorScheme of ["light","dark"]) for (const viewport of [{width:1440,height:900},{width:390,height:844}]) {
    const page=await browser.newPage({colorScheme,viewport,acceptDownloads:true});
    const errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    const base="http://127.0.0.1:3000/"+process.env.PRODUCT_PATH;
    const nav=()=>page.getByRole("navigation",{name:"Navigation principale"}).getByRole("button",{name:"Sauvegardes",exact:true}).click();
    const save=async()=>{
      await nav();
      const download=page.waitForEvent("download");
      await page.getByRole("button",{name:"Exporter la sauvegarde",exact:true}).click();
      return autonomous(JSON.parse(await readFile(await (await download).path(),"utf8")));
    };
    const restore=async(name,buffer,expectedName)=>{
      await nav();
      const old=await page.locator("#parc").elementHandle();assert.ok(old);
      await page.locator('input[type="file"]').setInputFiles({name,mimeType:"application/json",buffer});
      const dialog=page.getByRole("dialog");
      await dialog.getByRole("button",{name:"Restaurer",exact:true}).click();
      await dialog.waitFor({state:"detached"});
      await page.waitForFunction(node=>!node.isConnected,old);await old.dispose();
      await page.getByRole("link",{name:expectedName,exact:true}).waitFor();
    };
    for(const suffix of ["","?parc=burger-king"]){
      assert.equal((await page.goto(base+suffix)).status(),200);
      const state=functional(await save());
      assert.equal(state.format,"r2d3-functional-state");
      assert.deepEqual(reg(state).assets,[],"Matériels préchargés");
      assert.deepEqual(state.users.users,[],"Utilisateurs préchargés");
      assert.deepEqual(state.users.services,[],"Services Users préchargés");
      assert.deepEqual(state.d3.tickets,[],"Tickets préchargés");
      const usb=state.assembly.modules.storage;
      assert.equal(usb.spaces.length,1,"ST-A01 : une réserve unique");
      assert.equal(usb.spaces[0].type,"usb");
      assert.ok(usb.usbReserveId);
      assert.equal(usb.spaces[0].id,usb.usbReserveId);
      assert.deepEqual(usb.spaces[0].files,[]);
      assert.deepEqual(usb.mounts,[]);
      assert.deepEqual(state.autonomous.definition.storage.spaces,usb.spaces);
      assert.equal(await page.getByRole("button",{name:"Parc Burger King",exact:true}).count(),0);
      assert.equal(await page.getByRole("button",{name:"Parc de référence",exact:true}).count(),0);
    }
    for(const [which,count,mode] of [["Avant",19,"router"],["Apres",24,"bridge"]]){
      const name="R2-10-BurgerKing-"+which+".json";
      const bytes=await readFile(join(sourceDir,name));
      const reference=JSON.parse(bytes);
      await restore(name,bytes,"BK-PC-Dirigeant");
      const actual=await save();
      assert.equal(reg(actual).assets.length,count);
      assert.deepEqual(assets(actual),assets(reference),"Identités et noms importés");
      const boxes=reg(actual).assets.filter(a=>a.boxConfig);
      assert.equal(boxes.length,3);
      for(const box of boxes)assert.equal(box.boxConfig.mode,reg(reference).assets.find(a=>a.id===box.id).boxConfig.mode);
      await restore("cycle-v28.json",Buffer.from(JSON.stringify(actual)),"BK-PC-Dirigeant");
      assert.deepEqual(await save(),actual,"Réexport après cycle V28");
      console.log("PASS import produit",which,colorScheme,viewport.width);
    }
    for(const name of ["general-v27","convergence-v26","parc-v26","remote-v27"]){
      const bytes=await readFile(join(process.env.RUNNER_TEMP,"legacy-v28",name+".json"));
      const reference=JSON.parse(bytes),expectedName=reg(reference).assets[0].name;
      await restore(name+".json",bytes,expectedName);
      const actual=await save();
      assert.deepEqual(assets(actual),assets(reference),"Actifs historiques conservés "+name);
      const ports=s=>reg(s).assets.flatMap(a=>a.ports.map(p=>[a.id,p.id,p.name,p.type])).sort((a,b)=>a[1].localeCompare(b[1]));
      assert.deepEqual(ports(actual),ports(reference),"Interfaces historiques conservées "+name);
      assert.deepEqual(reg(actual).cables.map(c=>[c.id,c.ends]).sort(),reg(reference).cables.map(c=>[c.id,c.ends]).sort(),"Câbles historiques conservés "+name);
      await restore("cycle-legacy.json",Buffer.from(JSON.stringify(actual)),expectedName);
      assert.deepEqual(await save(),actual,"Réexport après cycle historique "+name);
      console.log("PASS import historique",name,colorScheme,viewport.width);
    }
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"Débordement global");
    assert.deepEqual(errors,[]);
    await page.close();
    console.log("PASS entrée autonome",colorScheme,viewport.width);
  }
} finally {await browser.close();}
