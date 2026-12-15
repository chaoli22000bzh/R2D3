import test from "node:test";
import assert from "node:assert/strict";
import {wifiV29Fixture} from "../recette-wifi-v29/fixture.js";
import {independent,engines} from "./fixtures/diagnostic-product-v29.mjs";
import {autonomousDefinition,exportAutonomousPark} from "../src/general-park-v28.js";

test("V29 : conversation, USB et itinérance dans une sauvegarde autonome atomique",()=>{
 const definition={id:independent.scenarioId,version:independent.scenarioVersion,ticketId:null,label:"Accueil",
  chat:{clientName:"Client",greeting:"Bonjour",messages:[{id:"hello",text:"Bonjour",answer:"Merci"}]}};
 const f=wifiV29Fixture({hostOptions:{storageV29:true,diagnosticOptions:{engines:engines()}}});
 const scenario={...f.scenario,diagnosticDefinitions:[definition]};
 let bank;
 try{
  f.setup();
  assert.equal(f.connect().status,"applied");
  assert.equal(f.request().status,"applied");
  const spaceId=f.save().assembly.modules.storage.usbReserveId;
  const portId=f.pc.ports.find(p=>p.type==="usb-a").id;
  assert.equal(f.command(f.pc.id,"storage.usb.mount",{spaceId,portId}).status,"applied");
  const letter=f.save().assembly.modules.storage.mounts[0].letter;
  assert.equal(f.command(f.pc.id,"storage.file.write",{letter,file:"preuve.txt"}).status,"applied");
  bank=f.newHost(scenario);
  bank.restore(f.save());
  assert.equal(bank.diagnostic.open(independent).source.send("hello"),true);
  const save=()=>JSON.parse(JSON.stringify(exportAutonomousPark(bank,scenario)));
  const saved=save();
  bank.destroy();
  bank=f.newHost(autonomousDefinition(saved));
  bank.restore(saved);
  assert.deepEqual(save(),saved);
  assert.equal(bank.diagnostic.open(independent).source.getState().history.length,3);
  assert.deepEqual(bank.assembly.query({type:"storage.files",targetId:f.pc.id,letter}).files,["preuve.txt"]);
  assert.equal(bank.assembly.query({type:"radio.client.status",targetId:f.pc.id,portId:f.port.id}).apId,f.aps[0].id);
  for(const corrupt of [s=>s.wifiRadio.radio.positions[0].assetId="absent",s=>s.diagnostic.scope.tpId="autre",s=>s.assembly.modules.storage.usbReserveId="absent"]){
   const bad=structuredClone(saved);corrupt(bad);
   assert.throws(()=>bank.restore(bad));assert.deepEqual(save(),saved);
  }
  bank.restore(saved);assert.deepEqual(save(),saved);
 }finally{bank?.destroy();f.bank.destroy();}
});
