/* Hébergement pédagogique : scénarios et vérifications. Aucune simulation réseau locale. */
import {createAssetRegistry} from "https://chaoli22000bzh.github.io/R2D3/distribution/portails/30.1.0/src/asset-profiles.js";
import {createAssembly} from "https://chaoli22000bzh.github.io/R2D3/distribution/portails/30.1.0/src/assembly-v1.js";
import {createCablingAdapter} from "https://chaoli22000bzh.github.io/R2D3/distribution/portails/30.1.0/src/assembly-cabling-ui-v1.js";
import {createAssemblyAdminRegistry} from "https://chaoli22000bzh.github.io/R2D3/distribution/portails/30.1.0/src/assembly-network-admin-v1.js";
import {mountCablingFrontpanel} from "https://chaoli22000bzh.github.io/R2D3/distribution/portails/30.1.0/assembly-park-demo/shared/cabling-frontpanel.js";
import {mountSwitchAdmin} from "https://chaoli22000bzh.github.io/R2D3/distribution/portails/30.1.0/src/switch-admin-ui-v1.js";
import {mountAssemblyNetwork} from "https://chaoli22000bzh.github.io/R2D3/distribution/portails/30.1.0/src/assembly-network-ui-v1.js";
import {mountAssemblyWindowsNetwork} from "https://chaoli22000bzh.github.io/R2D3/distribution/portails/30.1.0/src/assembly-windows-network-v1.js";
import {addSwitchVlan,setSwitchAccessPort,setSwitchTrunkPort} from "https://chaoli22000bzh.github.io/R2D3/distribution/portails/30.1.0/src/vlan-v1.js";
import {setSwitchInterVlanRouting,setSwitchVlanInterface} from "https://chaoli22000bzh.github.io/R2D3/distribution/portails/30.1.0/src/inter-vlan-routing-v1.js";
import {configureSwitchDhcp} from "https://chaoli22000bzh.github.io/R2D3/distribution/portails/30.1.0/src/switch-dhcp-service-v1.js";
import {projectVlans} from "https://chaoli22000bzh.github.io/R2D3/distribution/portails/30.1.0/src/archir-ethernet-v1.js";
import {renderVlans} from "https://chaoli22000bzh.github.io/R2D3/distribution/portails/30.1.0/src/archir-vlan-view-v1.js";
const ok=r=>{if(!r?.success)throw Error(r?.message??r?.reason??"Action R2D3 refusée");return r;};
const address=(v,n)=>"192.168."+v+"."+n;
const pool=v=>({id:"cours-vlan-"+v,vlanNumber:v,start:address(v,100),end:address(v,110),prefix:24,gateway:address(v,1),dns:[],leaseSeconds:28800});
export function createCourseScenario(chapter){
 if(![3,4,5,6,7].includes(chapter))throw Error("Chapitre inconnu");
 const r=createAssetRegistry(),assets={},switches=[],pcs=[];
 const profile=(name,count,prefix,caps=[])=>{const p=ok(r.createProfile(name)).profile;ok(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix,start:1,count,digits:1}));for(const c of caps)ok(r.setProfileNetworkCapability(p.id,c,true));return p;};
 const host=profile("PC Ethernet",1,"LAN"),printer=profile("Imprimante réseau",1,"LAN");
 const l2=profile("Switch administrable L2",8,"P",["ethernet-switching","vlan"]);
 const l3=chapter>=5?profile("Switch administrable L3",8,"P",["ethernet-switching","vlan","inter-vlan-routing","dhcp-server"]):null;
 const make=(key,profile,name)=>{const a=ok(r.createAsset(profile.id,{name})).asset;assets[key]=a;return a;};
 const sw1=make("sw1",l3??l2,"SW-01"),sw2=chapter>3?make("sw2",l2,"SW-02"):null;
 switches.push(sw1);if(sw2)switches.push(sw2);
 for(const n of [1,2,3,4,...(chapter===6?[5,6]:chapter===7?[7,8]:[])])pcs.push(make("pc"+n,host,"PC "+n));
 const imp=make("imp",printer,"Imprimante");
 const wire=(a,i,b,j)=>{const c=ok(r.createCable()).cable;ok(r.connectCableEnd(c.id,0,a.ports[i].id));ok(r.connectCableEnd(c.id,1,b.ports[j].id));return c;};
 const ipv4=(a,v,n,gateway=null,mode="static")=>ok(r.setAssetInterfaceIpv4(a.id,a.ports[0].id,mode==="dhcp"?{mode,status:"disconnected",address:null,prefix:null,gateway:null,dns:[]}:{mode,status:"connected",address:address(v,n),prefix:24,gateway,dns:[]}));
 const a=assets;
 const assignments=chapter===3?[[a.pc1,sw1,0,10],[imp,sw1,1,10],[a.pc2,sw1,2,10],[a.pc3,sw1,3,20],[a.pc4,sw1,4,20]]:[[a.pc1,sw1,0,10],[imp,sw1,1,10],[a.pc3,sw1,2,20],[a.pc2,sw2,0,10],[a.pc4,sw2,1,20]];
 if(chapter===6)assignments.push([a.pc5,sw2,2,10],[a.pc6,sw2,3,20]);
 if(chapter===7)assignments.push([a.pc7,sw1,3,30],[a.pc8,sw2,2,30]);
 for(const [pc,sw,i,v] of assignments){
  const n=pc===imp?30:Number(pc.name.split(" ")[1])*10+(pc===a.pc3||pc===a.pc4?10:0);
  const subnet=chapter<=4?10:v;
  // PC1 .10, PC2 .20, imprimante .30, PC3 .40, PC4 .50.
  const gateway=chapter>=5&&!(chapter===5&&(pc===a.pc1||pc===a.pc3))?address(subnet,1):null;
  ipv4(pc,subnet,n,gateway,chapter===7&&(pc===a.pc7||pc===a.pc8)?"dhcp":"static");
  if(!(chapter===7&&(pc===a.pc7||pc===a.pc8)))wire(pc,0,sw,i);
 }
 if(sw2)wire(sw1,7,sw2,7);
 if(chapter>=4){
  for(const sw of switches){ok(addSwitchVlan(r,sw.id,10,"Administration"));ok(addSwitchVlan(r,sw.id,20,"Atelier"));}
  for(const [pc,sw,i,v] of assignments)if(v!==30)ok(setSwitchAccessPort(r,sw.id,sw.ports[i].id,v));
 }
 if(chapter>=5)for(const sw of switches)ok(setSwitchTrunkPort(r,sw.id,sw.ports[7].id,[10,20]));
 if(chapter>=6){
  for(const v of [10,20])ok(setSwitchVlanInterface(r,sw1.id,v,address(v,1),24,true));
  ok(setSwitchInterVlanRouting(r,sw1.id,true));
 }
 if(chapter===7)ok(configureSwitchDhcp(r,sw1.id,{enabled:true,pools:[pool(10),pool(20)]}));
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"cours-switches-ch"+chapter,scenarioVersion:"1",registry:r.exportState()};
 return {chapter,assembly:createAssembly({scenario}),assets,switches,pcs,assignments};
}
const asset=(m,a)=>m.assembly.query({type:"asset.get",targetId:a.id}).asset;
const iface=(m,a)=>m.assembly.query({type:"network.interfaces",targetId:a.id}).interfaces.find(p=>p.id===a.ports[0].id)?.ipv4;
const ping=(m,a,b)=>m.assembly.query({type:"network.ping",sourceId:a.id,sourcePortId:a.ports[0].id,targetId:b.id,targetPortId:b.ports[0].id}).success===true;
function access(m,sw,i,v){const a=asset(m,sw),c=a.vlanConfig.ports[sw.ports[i].id];return c?.mode==="access"&&a.vlanConfig.vlans.some(x=>x.id===c.vlanId&&x.number===v);}
function trunk(m,sw,expected){const a=asset(m,sw),c=a.vlanConfig.ports[sw.ports[7].id];return c?.mode==="trunk"&&expected.every(v=>a.vlanConfig.vlans.some(x=>x.number===v&&c.allowedVlanIds.includes(x.id)))&&c.allowedVlanIds.length===expected.length;}
function svi(m,sw,v){const i=asset(m,sw).routingConfig?.interfaces?.[String(v)];return i?.enabled===true&&i.address===address(v,1)&&i.prefix===24;}
function scope(m,v){const conf=asset(m,m.assets.sw1).dhcpServerConfig;return conf?.enabled===true&&conf.pools.some(p=>p.vlanNumber===v&&p.start===address(v,100)&&p.end===address(v,110)&&p.prefix===24&&p.gateway===address(v,1)&&p.leaseSeconds===28800);}
function lease(m,pc,v){const i=iface(m,pc),last=Number(i?.address?.split(".").at(-1));return i?.mode==="dhcp"&&i.address?.startsWith("192.168."+v+".")&&last>=100&&last<=110&&i.prefix===24&&i.gateway===address(v,1);}
export function verifyCourseScenario(m){
 const {chapter,assets:a,switches,assignments}=m,checks=[];
 const add=(label,value)=>checks.push({label,ok:!!value});
 const vlan=(sw,v)=>asset(m,sw).vlanConfig.vlans.some(x=>x.number===v&&x.name===(v===10?"Administration":v===20?"Atelier":"Commercial"));
 if(chapter===3){
  for(const v of [10,20])add("VLAN "+v+" créé avec son nom",vlan(a.sw1,v));
  for(const [pc,sw,i,v] of assignments)add(sw.name+" / P"+(i+1)+" : Access VLAN "+v,access(m,sw,i,v));
  add("PC 1 communique avec PC 2",ping(m,a.pc1,a.pc2));add("PC 3 communique avec PC 4",ping(m,a.pc3,a.pc4));
  add("PC 1 ne communique pas avec PC 3",!ping(m,a.pc1,a.pc3));
 }else if(chapter===4){
  for(const sw of switches)add(sw.name+" / P8 : Trunk VLAN 10 et 20",trunk(m,sw,[10,20]));
  add("VLAN 10 : PC 1 communique avec PC 2",ping(m,a.pc1,a.pc2));add("VLAN 20 : PC 3 communique avec PC 4",ping(m,a.pc3,a.pc4));add("Les deux VLAN restent séparés",!ping(m,a.pc1,a.pc3));
 }else if(chapter===5){
  for(const v of [10,20])add("Interface VLAN "+v+" : "+address(v,1)+"/24",svi(m,a.sw1,v));
  add("Routage inter-VLAN activé",asset(m,a.sw1).routingConfig.routingEnabled);
  add("Passerelle PC 1",iface(m,a.pc1)?.gateway===address(10,1));
  add("Passerelle PC 3",iface(m,a.pc3)?.gateway===address(20,1));
  add("PC 1 communique avec PC 3",ping(m,a.pc1,a.pc3));
  add("PC 3 communique avec l'imprimante",ping(m,a.pc3,a.imp));
 }else if(chapter===6){
  for(const v of [10,20])add("Serveur DHCP : plage VLAN "+v+" conforme",scope(m,v));
  add("PC 5 : configuration DHCP VLAN 10",lease(m,a.pc5,10));add("PC 6 : configuration DHCP VLAN 20",lease(m,a.pc6,20));
  add("PC 5 communique avec PC 6",ping(m,a.pc5,a.pc6));
 }else{
  for(const sw of switches){add(sw.name+" : VLAN 30 Commercial",vlan(sw,30));add(sw.name+" : Trunk VLAN 10, 20 et 30",trunk(m,sw,[10,20,30]));}
  for(const [pc,sw,i,v] of assignments.filter(x=>x[3]===30)){
   add(pc.name+" : Access VLAN 30",access(m,sw,i,v));
   const cables=m.assembly.query({type:"cable.list"}).cables;add(pc.name+" raccordé sur "+sw.name+" P"+(i+1),cables.some(c=>c.ends.some(e=>e.portId===pc.ports[0].id)&&c.ends.some(e=>e.portId===sw.ports[i].id)));
   add(pc.name+" : configuration DHCP VLAN 30",lease(m,pc,30));
  }
  add("Interface VLAN 30 opérationnelle",svi(m,a.sw1,30));add("Plage DHCP VLAN 30 conforme",scope(m,30));
  add("Adresses DHCP distinctes",!!iface(m,a.pc7)?.address&&!!iface(m,a.pc8)?.address&&iface(m,a.pc7).address!==iface(m,a.pc8).address);
  add("PC 7 communique avec PC 8",ping(m,a.pc7,a.pc8));add("PC 7 communique avec l'imprimante",ping(m,a.pc7,a.imp));
  add("Communications existantes préservées",ping(m,a.pc1,a.pc2)&&ping(m,a.pc3,a.pc4));
 }
 return checks;
}
function mount(root){
 const chapter=Number(root.dataset.advanced),q=name=>root.querySelector("[data-advanced-"+name+"]");
 let m=null,front,admin,network,terminal,unsub,serial=0;
 const commandId=()=>"switches-advanced-"+chapter+"-"+(++serial);
 function dispose(){unsub?.();front?.destroy();admin?.destroy();network?.destroy();terminal?.destroy();unsub=front=admin=network=terminal=null;}
 function drawVlans(){
  const target=q("vlan");if(!target||!m)return;
  try{
   const names=new Map(m.assembly.query({type:"asset.list"}).assets.map(a=>[a.id,a.name]));
   renderVlans(target,{model:projectVlans(m.assembly),assetName:id=>names.get(id)??id,assetCard:id=>{const n=document.createElement("span");n.className="vlan-asset";n.textContent=names.get(id)??id;return n;}});
  }catch(e){target.textContent="Vue VLAN indisponible : "+e.message;}
 }
 function switchAdmin(){admin?.destroy();admin=mountSwitchAdmin({root:q("admin"),registry:createAssemblyAdminRegistry({assembly:m.assembly,commandId}),assetId:q("switch").value});}
 function windows(){terminal?.destroy();terminal=mountAssemblyWindowsNetwork({root:q("terminal"),assembly:m.assembly,assetId:q("source").value,commandId,animatePing:true});}
 function client(){if(!q("network"))return;network?.destroy();network=mountAssemblyNetwork({root:q("network"),assembly:m.assembly,commandId,fixedAssetId:q("client").value});}
 function reset(){
  dispose();m=null;q("results").replaceChildren();q("status").textContent="";
  try{
   m=createCourseScenario(chapter);
   const options=(select,items,preferred)=>{select.replaceChildren(...items.map(a=>new Option(a.name,a.id)));if(preferred)select.value=preferred.id;};
   const list=Object.values(m.assets);
   const layout=Object.fromEntries(list.map(a=>[a.id,{columns:a.ports.length,kindLabel:m.switches.some(s=>s.id===a.id)?a.networkCapabilities.includes("inter-vlan-routing")?"Switch L3":"Switch L2":a.id===m.assets.imp.id?"Imprimante":"Ordinateur"}]));
   const registry=createCablingAdapter(m.assembly,commandId);
   front=mountCablingFrontpanel({root:q("cabling"),registry,layout,devices:list.map(a=>a.id),showCableList:true});
   options(q("switch"),m.switches,m.assets.sw1);options(q("source"),m.pcs,chapter===6?m.assets.pc5:chapter===7?m.assets.pc7:m.assets.pc1);
   if(q("client"))options(q("client"),m.pcs,chapter===6?m.assets.pc5:chapter===7?m.assets.pc7:m.assets.pc1);
   switchAdmin();windows();client();drawVlans();
   unsub=m.assembly.subscribe(event=>{drawVlans();if(event?.type?.startsWith("cable."))admin?.refresh();});
  }catch(e){dispose();m=null;q("status").textContent="Impossible de charger R2D3 : "+e.message;console.error(e);}
 }
 q("switch").onchange=()=>{if(m)switchAdmin();};q("source").onchange=()=>{if(m)windows();};if(q("client"))q("client").onchange=()=>{if(m)client();};
 q("reset").onclick=reset;q("check").onclick=()=>{
  if(!m){q("status").textContent="La manipulation R2D3 n'est pas chargée.";return;}
  try{const checks=verifyCourseScenario(m),list=document.createElement("ul");for(const c of checks){const li=document.createElement("li");li.className=c.ok?"valid":"invalid";li.textContent=(c.ok?"✓ ":"À revoir : ")+c.label;list.append(li);}const title=document.createElement("strong");title.textContent=checks.filter(c=>c.ok).length+" / "+checks.length+" critères réussis";q("results").replaceChildren(title,list);}catch(e){q("status").textContent="Vérification indisponible : "+e.message;}
 };
 const chapterPanel=root.closest("details.chapter"),subPanel=root.closest("details.subchapter");
 const open=()=>{if(chapterPanel.open&&(!subPanel||subPanel.open)&&!m)reset();};
 chapterPanel.addEventListener("toggle",open);subPanel?.addEventListener("toggle",open);open();
}
for(const root of document.querySelectorAll("[data-advanced]"))mount(root);
