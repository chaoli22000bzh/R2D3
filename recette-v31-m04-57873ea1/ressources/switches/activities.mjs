/* Adaptateur pédagogique. Câblage, registre, réseau et commandes : composants natifs R2D3. */
import {createAssetRegistry} from "https://chaoli22000bzh.github.io/R2D3/distribution/portails/30.1.0/src/asset-profiles.js";
import {createAssembly} from "https://chaoli22000bzh.github.io/R2D3/distribution/portails/30.1.0/src/assembly-v1.js";
import {createCablingAdapter} from "https://chaoli22000bzh.github.io/R2D3/distribution/portails/30.1.0/src/assembly-cabling-ui-v1.js";
import {mountCablingFrontpanel} from "https://chaoli22000bzh.github.io/R2D3/distribution/portails/30.1.0/assembly-park-demo/shared/cabling-frontpanel.js";
import {mountAssemblyWindowsNetwork,executeWindowsNetworkCommand} from "https://chaoli22000bzh.github.io/R2D3/distribution/portails/30.1.0/src/assembly-windows-network-v1.js";

const ok=result=>{if(!result?.success)throw Error(result?.message??"Action R2D3 refusée");return result;};
export function buildScenario(chapter){
 const registry=createAssetRegistry();
 const profile=(name,count,prefix,capabilities=[])=>{
   const p=ok(registry.createProfile(name)).profile;
   ok(registry.addPortGroup(p.id,{type:"ethernet-rj45",prefix,start:1,count,digits:1}));
   for(const cap of capabilities)ok(registry.setProfileNetworkCapability(p.id,cap,true));
   return p;
 };
 const host=profile("PC Ethernet",1,"LAN"),printer=profile("Imprimante réseau",1,"LAN"),sw=profile("Switch non administrable",8,"P",["ethernet-switching"]);
 const make=(p,name)=>ok(registry.createAsset(p.id,{name})).asset;
 const pc1=make(host,"PC 1"),pc2=make(host,"PC 2"),imp=make(printer,"Imprimante"),sw1=make(sw,"SW-01");
 const pc3=chapter===2?make(host,"PC 3"):null,pc4=chapter===2?make(host,"PC 4"):null,sw2=chapter===2?make(sw,"SW-02"):null;
 const pcs=[pc1,pc2,...(chapter===2?[pc3,pc4]:[])];
 const ip=(asset,last)=>ok(registry.setAssetInterfaceIpv4(asset.id,asset.ports[0].id,{mode:"static",status:"connected",address:"192.168.10."+last,prefix:24,gateway:null,dns:[]}));
 ip(pc1,10);ip(pc2,20);ip(imp,30);if(chapter===2){ip(pc3,40);ip(pc4,50);}
 const wire=(a,b)=>{const c=ok(registry.createCable()).cable;ok(registry.connectCableEnd(c.id,0,a.id));ok(registry.connectCableEnd(c.id,1,b.id));return c;};
 wire(pc1.ports[0],sw1.ports[0]);wire(imp.ports[0],sw1.ports[1]);
 if(chapter===2){wire(pc2.ports[0],sw1.ports[2]);wire(pc3.ports[0],sw2.ports[0]);wire(pc4.ports[0],sw2.ports[1]);}
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"cours-switches-ch"+chapter,scenarioVersion:"1",registry:registry.exportState()};
 const assembly=createAssembly({scenario});
 return {assembly,pcs,pc1,pc2,pc3,pc4,imp,sw1,sw2,devices:[pc1,pc2,imp,sw1,...(chapter===2?[pc3,pc4,sw2]:[])]};
}
function mountActivity(root){
 const chapter=Number(root.dataset.activity);
 const feedback=root.querySelector("[data-feedback]"),tech=root.querySelector("[data-tech-status]"),source=root.querySelector("[data-source]");
 let front=null,terminal=null,model=null,serial=0;
 const commandId=()=>"switches-ch"+chapter+"-"+(++serial);
 function mountTerminal(){
  terminal?.destroy();terminal=mountAssemblyWindowsNetwork({root:root.querySelector("[data-terminal]"),assembly:model.assembly,assetId:source.value,commandId,animatePing:true});
 }
 function reset(){
  front?.destroy();terminal?.destroy();front=null;terminal=null;model=null;tech.textContent="";feedback.textContent="";
  for(const field of root.querySelectorAll("[data-answer]")){field.value="";field.closest("label").classList.remove("correct","wrong");field.closest("label").querySelector(".answer-mark")?.remove();}
  try{
   model=buildScenario(chapter);const {assembly,pcs,devices,sw1,sw2}=model;
   const adapter=createCablingAdapter(assembly,commandId);
   const layout={};for(const device of devices)layout[device.id]={columns:device.ports.length,kindLabel:device===sw1||device===sw2?"Switch non administrable":device===model.imp?"Imprimante réseau":"Ordinateur"};
   front=mountCablingFrontpanel({root:root.querySelector("[data-cabling]"),registry:adapter,layout,devices:devices.map(d=>d.id),showCableList:true});
   source.replaceChildren(...pcs.map(pc=>new Option(pc.name,pc.id)));
   source.value=(chapter===1?model.pc2:model.pc3).id;
   mountTerminal();
  }catch(error){console.error(error);tech.textContent="R2D3 : impossible de préparer la manipulation ("+error.message+").";root.querySelector("[data-cabling]").textContent="Câblage indisponible.";root.querySelector("[data-terminal]").textContent="Invite de commandes indisponible.";source.replaceChildren();}
 }
 source.onchange=()=>{if(model)mountTerminal();};
 root.querySelector("[data-reset]").onclick=reset;
 root.querySelector("[data-check]").onclick=()=>{
  const fields=[...root.querySelectorAll("[data-answer]")];let correct=0,answered=0;
  for(const field of fields){
   const label=field.closest("label"),filled=field.value!=="",valid=filled&&field.value===field.dataset.answer;
   if(filled)answered++;if(valid)correct++;
   label.classList.toggle("correct",valid);label.classList.toggle("wrong",filled&&!valid);
   label.querySelector(".answer-mark")?.remove();const mark=document.createElement("span");mark.className="answer-mark";mark.textContent=!filled?"Réponse à compléter.":valid?"Correct.":"Vérifie ton observation et réessaie.";label.append(mark);
  }
  feedback.textContent=correct+" / "+fields.length+" réponses correctes."+(answered<fields.length?" Complète les réponses manquantes.":correct===fields.length?" Bien joué !":" Reviens aux manipulations pour vérifier les résultats.");
 };
 const panel=root.closest("details.chapter"),sub=root.closest("details.subchapter");
 const ensure=()=>{if(panel.open&&(!sub||sub.open)&&!model)reset();};panel.addEventListener("toggle",ensure);sub?.addEventListener("toggle",ensure);ensure();
}
for(const root of document.querySelectorAll("[data-activity]"))mountActivity(root);

/* Recette facultative, sur des instances distinctes des exercices élèves. */
export function runRecette(){
 const checks=[],expect=(label,actual,expected)=>{checks.push({label,ok:actual===expected,actual,expected});};
 let serial=0;
 function command(m,pc,address){return executeWindowsNetworkCommand({assembly:m.assembly,assetId:pc.id,portId:pc.ports[0].id,commandId:()=>"recette-"+(++serial),command:"ping "+address}).success;}
 function connect(m,a,b){const r=createCablingAdapter(m.assembly,()=>"recette-"+(++serial));return ok(r.connectNewCable(a.id,b.id)).cableId;}
 function detach(m,port){const r=createCablingAdapter(m.assembly,()=>"recette-"+(++serial));const cable=r.listCables().find(c=>c.ends.some(e=>e.portId===port.id));if(!cable)throw Error("Cordon absent");const end=cable.ends.findIndex(e=>e.portId===port.id);ok(r.disconnectCableEnd(cable.id,end));return {cableId:cable.id,end};}
 function attach(m,s,port){const r=createCablingAdapter(m.assembly,()=>"recette-"+(++serial));ok(r.connectCableEnd(s.cableId,s.end,port.id));}
 try{
 const m=buildScenario(1),printer="192.168.10.30";
 expect("Ch1 : PC 1 initial",command(m,m.pc1,printer),true);
 expect("Ch1 : PC 2 initial isolé",command(m,m.pc2,printer),false);
 connect(m,m.pc2.ports[0],m.sw1.ports[2]);
 expect("Ch1 : PC 2 après raccordement",command(m,m.pc2,printer),true);
 const end=detach(m,m.sw1.ports[2]);
 expect("Ch1 : PC 2 débranché",command(m,m.pc2,printer),false);
 expect("Ch1 : PC 1 témoin",command(m,m.pc1,printer),true);
 attach(m,end,m.sw1.ports[2]);expect("Ch1 : restauration",command(m,m.pc2,printer),true);
 const n=buildScenario(2),peer="192.168.10.50";
 expect("Ch2 : PC 4 accessible localement",command(n,n.pc3,peer),true);
 expect("Ch2 : imprimante initialement isolée",command(n,n.pc3,printer),false);
 connect(n,n.sw1.ports[7],n.sw2.ports[7]);expect("Ch2 : imprimante après raccordement",command(n,n.pc3,printer),true);
 const uplink=detach(n,n.sw2.ports[7]);expect("Ch2 : imprimante après coupure",command(n,n.pc3,printer),false);
 expect("Ch2 : PC 4 témoin",command(n,n.pc3,peer),true);
 attach(n,uplink,n.sw2.ports[7]);expect("Ch2 : restauration",command(n,n.pc3,printer),true);
 }catch(error){checks.push({label:"Erreur native : "+error.message,ok:false});}
 return checks;
}
if(new URLSearchParams(location.search).has("recette")){
 const panel=document.getElementById("recette");panel.hidden=false;const checks=runRecette();
 document.getElementById("recette-output").textContent=checks.map(c=>(c.ok?"OK ":"ÉCHEC ")+c.label).join("\n")+"\n\n"+checks.filter(c=>c.ok).length+"/"+checks.length+" contrôles réussis.";
}
