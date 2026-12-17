import {ipv4ToInt} from "https://chaoli22000bzh.github.io/R2D3/distribution/portails/30.1.0/src/r2d3-core.js";
import {createAssetRegistry} from "https://chaoli22000bzh.github.io/R2D3/distribution/portails/30.1.0/src/asset-profiles.js";
import {createAssembly} from "https://chaoli22000bzh.github.io/R2D3/distribution/portails/30.1.0/src/assembly-v1.js";
import {createAssemblyAdminRegistry} from "https://chaoli22000bzh.github.io/R2D3/distribution/portails/30.1.0/src/assembly-network-admin-v1.js";
import {addSwitchVlan,setSwitchAccessPort} from "https://chaoli22000bzh.github.io/R2D3/distribution/portails/30.1.0/src/vlan-v1.js";
import {setSwitchInterVlanRouting,setSwitchVlanInterface} from "https://chaoli22000bzh.github.io/R2D3/distribution/portails/30.1.0/src/inter-vlan-routing-v1.js";
import {setVlanIpHelper} from "https://chaoli22000bzh.github.io/R2D3/distribution/portails/30.1.0/src/ip-helper-v1.js";
import {formatIpconfigAll} from "https://chaoli22000bzh.github.io/R2D3/distribution/portails/30.1.0/src/shared-ui/v1/ipconfig-all.js";
import {formatIpconfigRenew} from "https://chaoli22000bzh.github.io/R2D3/distribution/portails/30.1.0/src/shared-ui/v1/dhcp-commands.js";

const ok=r=>{if(r?.success!==true)throw Error(r?.message??r?.reason??r?.code??"Opération refusée");return r;};
const applied=r=>{if(r?.status!=="applied")throw Error(r?.message??r?.code??"Commande refusée");return r.result;};
const terminal=text=>({type:"command",text});
const input=Object.freeze({serverAddress:"10.99.0.10",vlans:[10,30,99]});
const pool=n=>({id:"v"+n,start:"10."+n+".0.100",end:"10."+n+".0.199",prefix:24,gateway:"10."+n+".0.1",dns:[],leaseSeconds:86400,exclusions:[],reservations:[]});
// Construction d'une topologie native, pas d'allocateur ni de moteur de relais local.
export function makeDhcpFixture(){
 const r=createAssetRegistry();
 const profile=(name,count,caps)=>{const p=ok(r.createProfile(name)).profile;ok(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count}));for(const c of caps)ok(r.setProfileNetworkCapability(p.id,c,true));return p;};
 const pp=profile("Poste client DHCP",1,[]),sp=profile("Switch L3",5,["ethernet-switching","vlan","inter-vlan-routing","ip-helper"]),dp=profile("Serveur DHCP",1,["dhcp-server"]);
 const asset=(p,name)=>ok(r.createAsset(p.id,{name})).asset;
 const pc30=asset(pp,"REN-PC-01"),pc30b=asset(pp,"REN-PC-02"),pc10=asset(pp,"REN-PC-03"),pc10b=asset(pp,"REN-PC-04"),sw=asset(sp,"Switch L3"),srv=asset(dp,"SRV-DHCP");
 const port=(a,i=0)=>a.ports[i].id;
 for(const p of [pc30,pc30b,pc10,pc10b])ok(r.setAssetInterfaceIpv4(p.id,port(p),{mode:"dhcp",status:"disconnected",address:null,prefix:null,gateway:null,dns:[]}));
 ok(r.setAssetInterfaceIpv4(srv.id,port(srv),{mode:"static",status:"connected",address:input.serverAddress,prefix:24,gateway:"10.99.0.1",dns:[]}));
 ok(r.setAssetDhcpServerConfig(srv.id,{assetId:srv.id,enabled:true,pools:[pool(10),pool(30)]}));
 for(const n of input.vlans){ok(addSwitchVlan(r,sw.id,n,"VLAN "+n));ok(setSwitchVlanInterface(r,sw.id,n,"10."+n+".0.1",24));}
 ok(setSwitchInterVlanRouting(r,sw.id,true));ok(setVlanIpHelper(r,sw.id,10,input.serverAddress,true));
 for(const [i,n] of [30,30,10,10,99].entries())ok(setSwitchAccessPort(r,sw.id,port(sw,i),n));
 const room=ok(r.createPlace({name:"Salle informatique"})).place,closet=ok(r.createPlace({name:"Baie réseau"})).place;
 const outlet=ok(r.createWallOutlet({name:"RJ45-01",placeId:room.id})).outlet,panel=ok(r.createPanel({name:"Panneau",placeId:closet.id,count:1,start:1,prefix:"P"})).panel;
 const wire=(a,b)=>{const c=ok(r.createCable()).cable;ok(r.connectCableEnd(c.id,0,a));ok(r.connectCableEnd(c.id,1,b));};
 const pcCord=[port(pc30),outlet.ports[0].front.id],permanent=[outlet.ports[0].back.id,panel.ports[0].back.id],patchCord=[panel.ports[0].front.id,port(sw)];
 for(const ends of [pcCord,permanent,patchCord,[port(pc30b),port(sw,1)],[port(pc10),port(sw,2)],[port(pc10b),port(sw,3)],[port(srv),port(sw,4)]])wire(...ends);
 return {scenario:{format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"v31-m01b-dhcp-pro",scenarioVersion:"1.0.0",registry:r.exportState()},
  pc30,pc30b,pc10,pc10b,sw,srv,pcCord,patchCord,permanent};
}
export function createDhcpModel(f=makeDhcpFixture()){
 let assembly,serial=0;
 const commandId=()=>"dhcp-pro-"+(++serial);
 const query=(type,args={})=>assembly.query({type,...args});
 const send=(type,targetId,params={})=>assembly.dispatch({commandVersion:1,id:commandId(),type,targetId,params,expectedRevision:assembly.getSnapshot().revision});
 const command=(type,targetId,params={})=>applied(send(type,targetId,params));
 const port=p=>p.ports[0].id;
 const read=p=>query("network.snapshot").state.objectsById[p.id+"/interface/"+port(p)];
 const asset=p=>query("asset.get",{targetId:p.id}).asset;
 const request=p=>command("network.dhcp.request",p.id,{portId:port(p)});
 const reset=()=>{
  assembly=createAssembly({scenario:f.scenario});serial=0;
  for(const p of [f.pc10,f.pc10b,f.pc30,f.pc30b])request(p);
 };
 const path=(a,b)=>query("cable.path",{fromPortId:a,toPortId:b});
 const connected=()=>path(port(f.pc30),port(f.sw)).connected===true&&query("asset.power",{targetId:f.sw.id}).available===true&&query("asset.power",{targetId:f.pc30.id}).available===true;
 const ipconfig=()=>{
  const o=read(f.pc30),c=o.config,v=c.ipv4;
  return formatIpconfigAll({ipv4:v,hostname:f.pc30.name,dhcp:v.mode==="dhcp",connected:connected(),mac:c.macAddress,
   gateway:c.networkOptions?.gateway,dns:c.networkOptions?.dns??[],dhcpServer:v.lease?.serverId===f.srv.id+"/dhcp-service"?read(f.srv).config.ipv4.address:undefined,
   leaseStart:v.lease?v.lease.start+" s (temps simulé)":undefined,leaseEnd:v.lease?v.lease.expires+" s (temps simulé)":undefined,compact:typeof matchMedia==="function"&&matchMedia("(max-width: 600px)").matches});
 };
 const renew=()=>{
  const response=send("network.dhcp.request",f.pc30.id,{portId:port(f.pc30)});
  if(response.status!=="applied")return {executed:false,passed:false,code:response.code,status:response.status,observation:terminal("Renouvellement refusé par R2D3 : "+(response.message??response.code??"commande refusée")+"\n\n"+ipconfig())};
  const r=response.result,o=read(f.pc30),c=o.config;
  return {executed:true,passed:validLease(),observation:terminal(formatIpconfigRenew({ipv4:c.ipv4,status:r.dhcpStatus,gateway:c.networkOptions?.gateway})+"\n\n"+ipconfig())};
 };
 const helper=()=>asset(f.sw).ipHelperConfig.helpers["vlan:30"];
 const repair=()=>{const before=helper();ok(setVlanIpHelper(createAssemblyAdminRegistry({assembly,commandId}),f.sw.id,30,read(f.srv).config.ipv4.address,true));return {executed:true,changed:before?.enabled!==true||before.serverAddress!==helper().serverAddress,observation:terminal(helperText())};};
 const helperText=()=>{const h=helper(),svi=asset(f.sw).routingConfig.interfaces["30"];return ["VLAN 30 : "+svi.address+"/"+svi.prefix,"Relais DHCP (IP Helper) : "+(h?.enabled?h.serverAddress:"non configuré ou désactivé")].join("\n");};
 const validLease=()=>{
  const v=read(f.pc30).config,ip=v.ipv4,l=ip.lease,p=asset(f.srv).dhcpServerConfig.pools.find(x=>x.id==="v30");
  const peer=read(f.pc10).config.ipv4;
  const status=query("network.snapshot").state.runtime[f.pc30.id+"/interface/"+port(f.pc30)]?.dhcpStatus;
  return Boolean(connected()&&query("asset.power",{targetId:f.srv.id}).available===true&&asset(f.srv).dhcpServerConfig.enabled&&status==="lease"&&l&&l.serverId===f.srv.id+"/dhcp-service"&&l.poolId===p.id&&ip.prefix===p.prefix&&ipv4ToInt(ip.address)!==null&&ipv4ToInt(ip.address)>=ipv4ToInt(p.start)&&ipv4ToInt(ip.address)<=ipv4ToInt(p.end)&&v.networkOptions.gateway===p.gateway&&helper()?.enabled&&helper().serverAddress===read(f.srv).config.ipv4.address&&peer.lease?.serverId===l.serverId&&peer.address?.startsWith("10.10.0."));
 };
 const cord=(ends,replace)=>{
  const cable=query("cable.list").cables.find(c=>ends.every(x=>c.ends.some(e=>e?.portId===x)));
  if(!cable)throw Error("Cordon introuvable");
  const actual=cable.ends.map(e=>e.portId);
  command("cable.detach",cable.id,{end:0});command("cable.detach",cable.id,{end:1});
  if(replace){command("cable.remove",cable.id);command("cable.connect","registry",{fromPortId:actual[0],toPortId:actual[1]});}
  else {command("cable.attach",cable.id,{end:0,portId:actual[0]});command("cable.attach",cable.id,{end:1,portId:actual[1]});}
  return {executed:true,observation:"Liaison physique "+(path(...ends).connected?"rétablie.":"non rétablie.")+" Le PC "+(read(f.pc30).config.ipv4.lease?"dispose d’un bail DHCP.":"ne dispose pas de bail DHCP.")};
 };
 const power=p=>{const r=query("asset.power",{targetId:p.id});return p.name+" : "+(r.poweredOn?"allumé":"éteint")+(r.available?" et disponible.":" et indisponible.");};
 const vlan=()=>{const c=asset(f.sw).vlanConfig,v=c.ports[port(f.sw)];return "Port "+f.sw.ports[0].name+" : "+v.mode+", VLAN "+c.vlans.find(x=>x.id===v.vlanId)?.number;};
 const service=()=>{const s=asset(f.srv).dhcpServerConfig;return terminal("Service DHCP : "+(s.enabled&&query("asset.power",{targetId:f.srv.id}).available?"démarré":"arrêté")+"\nPostes du VLAN 10 : "+[f.pc10,f.pc10b].map(p=>p.name+" : "+(read(p).config.ipv4.lease?read(p).config.ipv4.address+" (bail actif)":"aucun bail")).join(", "));};
 const scope=()=>{const s=asset(f.srv).dhcpServerConfig,p=s.pools.find(x=>x.id==="v30");return terminal("Étendue VLAN 30 : "+(s.enabled&&p&&query("asset.power",{targetId:f.srv.id}).available?"active":"indisponible")+"\nPlage : "+p.start+" à "+p.end+" /"+p.prefix+"\nPasserelle : "+p.gateway);};
 reset();
 return {f,query,command,read,asset,request,reset,connected,ipconfig,renew,helper,repair,helperText,validLease,cord,power,vlan,service,scope,exportState:()=>assembly.exportState(),revision:()=>assembly.getSnapshot().revision};
}
export function createDhcpDiagnostic(){
 const m=createDhcpModel(),f=m.f;
 const link=()=>m.connected()?"La liaison Ethernet PC-switch est active.":"La liaison Ethernet PC-switch est interrompue.";
 const scenario={
 title:"Où veux-tu intervenir ?",minimumChecks:2,groupPicker:true,hideHypothesisUntilReady:true,
 hypothesisLabel:"Mon diagnostic",hypothesisTitle:"Quelle est la cause de la panne ?",backLabel:"Continuer mes vérifications",
 workTitle:"Intervenir ou vérifier",workPrompt:"Configure le relais DHCP puis renouvelle le bail du PC.",interventionTitle:"Quelle correction proposes-tu ?",closeLabel:"Terminer le diagnostic",
 getRevision:m.revision,
 groups:[
 {title:"PC",checks:[
 {id:"ip",label:"Exécuter ipconfig /all",observe:()=>terminal(m.ipconfig())},
 {id:"renew",label:"Exécuter ipconfig /renew",observe:m.renew},
 {id:"cable",label:"Observer les voyants réseau du PC",observe:link}]},
 {title:"Câblage",checks:[
 {id:"replugpc",label:"Débrancher et rebrancher le cordon RJ45 entre le PC et la prise murale",observe:()=>m.cord(f.pcCord,false)},
 {id:"replugswitch",label:"Débrancher et rebrancher le cordon RJ45 entre le panneau de brassage et le switch",observe:()=>m.cord(f.patchCord,false)},
 {id:"swapcable",label:"Remplacer le cordon RJ45 entre le PC et la prise murale",observe:()=>m.cord(f.pcCord,true)},
 {id:"swappatch",label:"Remplacer le cordon RJ45 entre le panneau de brassage et le switch",observe:()=>m.cord(f.patchCord,true)}]},
 {title:"Switch",checks:[
 {id:"switchpower",label:"Vérifier l’alimentation du switch",observe:()=>m.power(f.sw)},
 {id:"switchport",label:"Contrôler les voyants du port RJ45",observe:link},
 {id:"switchvlan",label:"Vérifier l’affectation du port au VLAN 30",observe:()=>terminal(m.vlan())},
 {id:"relay",label:"Vérifier le relais DHCP du VLAN 30",observe:()=>terminal(m.helperText())}]},
 {title:"Serveur DHCP",checks:[
 {id:"serverpower",label:"Vérifier si le serveur est allumé",observe:()=>m.power(f.srv)},
 {id:"server",label:"Contrôler le service DHCP",observe:m.service},
 {id:"scope",label:"Vérifier l’étendue DHCP du VLAN 30",observe:m.scope}]}
 ],
 hypotheses:[
 {label:'Le relais DHCP du VLAN 30 est absent',correct:true,requiredChecks:['relay','server'],feedback:'Hypothèse confirmée par les contrôles.',prematureFeedback:'Cette piste est possible, mais il faut vérifier le relais du VLAN 30 et le service DHCP avant d’intervenir.'},
 {label:'Le serveur DNS est arrêté',correct:false,feedback:'Les éléments relevés ne confirment pas cette hypothèse.'},
 {label:'Tous les câbles des PC sont débranchés',correct:false,feedback:'Les éléments relevés ne confirment pas cette hypothèse.'}
 ],
 interventions:[
 {id:"helper",label:"Configurer le relais DHCP sur le VLAN 30",execute:m.repair},
 {id:"renew-final",label:"Exécuter ipconfig /renew sur un PC du VLAN 30",execute:()=>{
  if(!m.helper()?.enabled)return {executed:false,observation:"Configure d’abord le relais DHCP."};
  return m.renew();
 }}],
 canClose:({revision,interventions,verifications})=>({allowed:m.validLease()&&(interventions.some(x=>x.id==="renew-final"&&x.executed&&x.revision===revision)||verifications.some(x=>x.id==="renew"&&x.passed&&x.revision===revision)),feedback:"Vérifie le bail DHCP reçu après la correction."}),
 success:"Le PC a reçu un bail DHCP. Incident résolu."
 };
 return {scenario,reset:m.reset};
}
