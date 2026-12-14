/* Recette de l'entrée générale réelle, sans instrumentation de son moteur.
 * Exécution uniquement sur autorisation de recette/CI. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createRequire} from "node:module";
import {wifiV29Fixture} from "../recette-wifi-v29/fixture.js";
const {chromium}=createRequire(import.meta.url)("playwright");
const base=process.env.PRODUCT_URL??"http://127.0.0.1:8766/index.html";
const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:["--no-sandbox"]});
const json=raw=>({name:"wifi-v29.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(raw))});
try{
 for(const colorScheme of ["light","dark"])for(const viewport of [{width:1280,height:850},{width:390,height:844}]){
  const f=wifiV29Fixture(),legacy=f.save();f.setup();const planned=f.save();
  const page=await browser.newPage({colorScheme,viewport,acceptDownloads:true});
  const errors=[],external=[];page.on("pageerror",e=>errors.push(e.message));
  const origin=new URL(base).origin;
  await page.route("**/*",route=>{if(new URL(route.request().url()).origin!==origin){external.push(route.request().url());return route.abort();}return route.continue();});
  const button=(root,name)=>root.getByRole("button",{name,exact:true}).filter({visible:true});
  const close=async()=>{const d=page.locator(".r2-admin-window:visible");if(await d.count()){await button(d,"Fermer l’administration").click();await d.waitFor({state:"detached"});}};
  const nav=async name=>{await close();await button(page.getByRole("navigation",{name:"Navigation principale"}),name).click();};
  const restore=async raw=>{
   await nav("Sauvegardes");const old=await page.locator("#parc").elementHandle();assert.ok(old);
   await page.getByLabel("Restaurer un JSON").setInputFiles(json(raw));
   const dialog=page.getByRole("dialog");await button(dialog,"Restaurer").click();
   await page.waitForFunction(n=>!n.isConnected,old);await old.dispose();
   await page.getByRole("link",{name:"PC-WIFI",exact:true}).waitFor();
  };
  const save=async()=>{
   await nav("Sauvegardes");const download=page.waitForEvent("download");
   await button(page,"Exporter la sauvegarde").click();return JSON.parse(await readFile(await (await download).path(),"utf8"));
  };
  const network=async()=>{
   await nav("Parc");await page.getByRole("link",{name:"PC-WIFI",exact:true}).click();
   await button(page.locator(".r2-detail-header"),"Administration").click();
   const d=page.locator(".r2-admin-window:visible");await d.waitFor();
   await d.locator('[data-computer-admin="network"]').click();
   const p=d.locator('[data-computer-admin-panel="network"]:visible');await p.waitFor();
   await p.locator('[name="network-port"]').selectOption(f.port.id);return p;
  };
  const archir=async()=>{
   await nav("Architecture");const n=page.getByRole("navigation",{name:"Vues ArchirCore"});
   assert.deepEqual(await n.getByRole("button").allTextContents(),["Physique","Géographique","VLAN","IPv4","VPN","Couverture Wi-Fi"]);
   await button(n,"Couverture Wi-Fi").click();
   return page.locator(".wifi-coverage-v29");
  };
  assert.equal((await page.goto(base)).status(),200);
  // Ancien JSON : le parcours manuel est conservé et l'export n'ajoute aucun bloc.
  await restore(legacy);
  let p=await network();assert.equal(await p.locator('[name="network-ap"]').count(),1);
  let old=await save();assert.equal(Object.hasOwn(old,"wifiRadio"),false);
  let view=await archir();assert.match(await view.locator("[data-status]").innerText(),/Aucun plan radio/);
  // Préparation par l'enseignant sur un lieu existant, sans créer d'actif.
  await view.locator("[data-building]").selectOption(f.place.id);
  await button(view,"Associer un plan").click();
  const editor=view.locator("[data-plan-editor]");
  await editor.getByLabel("Environnement").selectOption("workshop");
  await editor.getByLabel("RDC").selectOption(f.place.id);
  await button(editor,"Enregistrer").click();
  await view.locator("[data-equipment]").selectOption(f.aps[0].id);
  await button(view,"+ Ajouter une borne").click();
  const initialPanel=view.locator("#plan"),bounds=await initialPanel.boundingBox();assert.ok(bounds?.width&&bounds.height);
  await initialPanel.click({position:{x:bounds.width*24/120,y:bounds.height*25/65}});
  assert.equal(await initialPanel.locator("[data-asset-id]").count(),1);
  const prepared=await save();
  assert.equal(prepared.wifiRadio.radio.positions.length,1);
  assert.deepEqual(prepared.assembly.modules.registry,legacy.assembly.modules.registry);
  // Parc radio : le même bouton Connecter passe par le raccordement natif.
  await restore(planned);p=await network();
  assert.equal(await p.locator('[name="network-ap"]').count(),0);
  await button(p,"Connecter").click();
  await p.getByText(/Borne associée : AP-A · BSSID : /).waitFor();
  const first=(await p.innerText()).match(/BSSID : ([\da-f:]+)/i)?.[1];assert.ok(first);
  await button(p,"Demander / renouveler le bail").click();
  await p.locator("[name=network-address]").waitFor();
  assert.equal(await p.locator("[name=network-address]").inputValue(),"192.168.10.100");
  view=await archir();
  await view.locator("[data-equipment]").selectOption(f.pc.id);
  const panel=view.locator("#plan");await panel.locator("canvas").waitFor();
  const channels=await view.locator("[data-diagnostic]").innerText();
  assert.ok(channels.includes("AP-A : Automatique (1)"));
  assert.ok(channels.includes("AP-B : Automatique (6)"));
  assert.ok(channels.includes("AP-A / AP-B : Les canaux sont différents"));
  await button(view,"Déplacer l’équipement").click();
  const rect=await panel.boundingBox();assert.ok(rect?.width&&rect.height);
  await panel.click({position:{x:rect.width*95/120,y:rect.height*35/65}});
  await view.getByText(/Borne associée : AP-B · BSSID : /).waitFor();
  const second=(await view.locator("[data-diagnostic]").innerText()).match(/BSSID : ([\da-f:]+)/i)?.[1];assert.ok(second&&second!==first);
  const saved=await save(),asset=saved.assembly.modules.registry.assets.find(a=>a.id===f.pc.id);
  assert.equal(asset.clientWifi[f.port.id].association.apId,f.aps[1].id);
  assert.equal(saved.assembly.modules.network.objectsById[f.pc.id+"/interface/"+f.port.id].config.ipv4.address,"192.168.10.100");
  assert.equal(saved.wifiRadio.radio.positions.length,3);
  assert.equal(saved.wifiRadio.radio.plans[0].planId,"workshop");
  await restore(saved);view=await archir();
  assert.equal(await view.locator("#plan [data-asset-id]").count(),3);
  await view.locator("[data-equipment]").selectOption(f.pc.id);
  assert.match(await view.locator("[data-diagnostic]").innerText(),new RegExp("BSSID : "+second));
  assert.deepEqual(await save(),saved);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),"Débordement horizontal produit");
  await page.close();
 }
}finally{await browser.close();}
