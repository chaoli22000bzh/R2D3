/* Import simultané des trois modules dans le produit, sans accès privé au navigateur. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {chromium} from "playwright";
import {wifiV29Fixture} from "../recette-wifi-v29/fixture.js";
import {independent,engines} from "./fixtures/diagnostic-product-v29.mjs";
import {exportAutonomousPark} from "../src/general-park-v28.js";

const url=process.env.PRODUCT_URL;
assert.ok(url&&new URL(url).pathname.endsWith("/index.html"));
function fixture(){
 const f=wifiV29Fixture({hostOptions:{storageV29:true,diagnosticOptions:{engines:engines()}}});
 const scenario={...f.scenario,diagnosticDefinitions:[{
  id:independent.scenarioId,version:independent.scenarioVersion,ticketId:null,label:"Accueil",
  chat:{clientName:"Client",greeting:"Bonjour",messages:[{id:"hello",text:"Bonjour",answer:"Merci pour votre aide."}]}
 }]};
 const bank=f.newHost(scenario);
 try{
  f.setup();assert.equal(f.connect().status,"applied");assert.equal(f.request().status,"applied");
  const spaceId=f.save().assembly.modules.storage.usbReserveId;
  const portId=f.pc.ports.find(p=>p.type==="usb-a").id;
  assert.equal(f.command(f.pc.id,"storage.usb.mount",{spaceId,portId}).status,"applied");
  const letter=f.save().assembly.modules.storage.mounts[0].letter;
  assert.equal(f.command(f.pc.id,"storage.file.write",{letter,file:"preuve.txt"}).status,"applied");
  bank.restore(f.save());assert.equal(bank.diagnostic.open(independent).source.send("hello"),true);
  return JSON.parse(JSON.stringify(exportAutonomousPark(bank,scenario)));
 }finally{bank.destroy();f.bank.destroy();}
}
const source=fixture();
const browser=await chromium.launch();
try{
 for(const [colorScheme,viewport] of [["light",{width:1440,height:900}],["dark",{width:390,height:844}]]){
  const page=await browser.newPage({colorScheme,viewport,acceptDownloads:true}),errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  const nav=name=>page.getByRole("navigation",{name:"Navigation principale"}).getByRole("button",{name,exact:true}).click();
  assert.equal((await page.goto(url)).status(),200);
  let raw=source;
  for(let i=0;i<2;i++){
   await nav("Sauvegardes");
   const old=await page.locator("#parc").elementHandle();
   await page.locator('input[type="file"]').setInputFiles({name:"commun.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(raw))});
   await page.getByRole("dialog").getByRole("button",{name:"Restaurer",exact:true}).click();
   await page.waitForFunction(el=>!el.isConnected,old);await old.dispose();
   await nav("Diagnostic");await page.getByText("Merci pour votre aide.",{exact:true}).waitFor();
   await nav("Parc");await page.getByRole("link",{name:"PC-WIFI",exact:true}).click();
   const summary=page.locator("summary").filter({hasText:/^Stockage$/});
   await summary.click();
   const storage=page.locator(".storage-panel-v29:visible");
   await storage.locator('[name="usb-space"]').selectOption(raw.assembly.modules.storage.mounts[0].spaceId);
   await storage.getByText("preuve.txt",{exact:true}).waitFor();
   await nav("Architecture");
   await page.getByRole("button",{name:"Couverture Wi-Fi",exact:true}).click();
   const view=page.locator(".wifi-coverage-v29");
   await view.locator("[data-equipment]").selectOption(raw.assembly.modules.registry.assets.find(a=>a.name==="PC-WIFI").id);
   await view.getByText(/Borne associée : AP-A · BSSID : /).waitFor();
   await nav("Sauvegardes");
   const download=page.waitForEvent("download");
   await page.getByRole("button",{name:"Exporter la sauvegarde",exact:true}).click();
   raw=JSON.parse(await readFile(await (await download).path(),"utf8"));
   assert.deepEqual(raw,source);
  }
  assert.deepEqual(errors,[]);await page.close();
  console.log("OK deux cycles Diagnostic + USB + Wi-Fi",colorScheme,viewport.width);
 }
}finally{await browser.close();}
