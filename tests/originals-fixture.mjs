import {createAssetRegistry,installColorMfcProfile} from "../src/asset-profiles.js";
import {defaults} from "../src/canon-scan.js";

export function fixture(count=3, capacity=100) {
  const registry=createAssetRegistry();
  const profile=installColorMfcProfile(registry).profile;
  const asset=registry.createAsset(profile.id,{name:"MFC01"}).asset;
  const scanner=asset.id;
  registry.updateAssetComponent(scanner,"scanner","scanner-1",{
    type:"Mixte",adfFeuilles:capacity,rectoVerso:true,resolution:"600 dpi",format:"A4 et A3"
  });
  const sheets=Array.from({length:count},(_,i)=>({
    id:"s"+(i+1),size:"A4",front:"bl-"+(1042+i),back:null,opacity:0.86
  }));
  const device={scanner,sheets,initial:{plate:null,adf:sheets.map(f=>({sheet:f.id,up:"back"})),desk:[],output:[]},
    settings:{source:"adf",...defaults}};
  device.documents=sheets.map((f,i)=>({
    id:f.front,title:"BON DE LIVRAISON",issuer:"CyberNet • Rennes",date:"12/11/2026",
    recipient:"Service informatique",rows:[["SW08","Commutateur 8 ports",String(i+1)],
    ["RJ45","Cordon réseau 2 m",String(8*(i+1))],["AP02","Point d’accès",String(i+2)]]
  }));
  const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"originals",scenarioVersion:"1",
    registry:registry.exportState(),scanOriginals:{version:1,devices:[device]}};
  const mfc=scenario.registry.assets[0];
  Object.assign(mfc,{manufacturer:"Canon",model:"imageRUNNER ADVANCE DX C3826i"});
  return {scenario,scanner,device,mfc};
}
