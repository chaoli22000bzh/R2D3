/* Banc indépendant des finitions. Registre, réseau et Identity Access réels. */
import {createAssetRegistry,installDesktopProfile} from "../src/asset-profiles.js";
import {createAssembly} from "../src/assembly-v1.js";
import {createAssemblyRemoteAccess} from "../src/assembly-remote-access-v1.js";
import * as identityModule from "../vendor/identity-access-v1/identity-access-core.js";
export const teamviewer=Object.freeze({partnerId:"847216390",password:"683512"});
const must=r=>{if(!r?.success)throw Error(r?.message??JSON.stringify(r));return r;};
export function makeRemoteScenario(template){
 const r=createAssetRegistry();
 const computer=must(installDesktopProfile(r)).profile,sw=must(r.createProfile("Switch L2")).profile;
 must(r.addPortGroup(computer.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}));
 must(r.addPortGroup(sw.id,{type:"ethernet-rj45",prefix:"GE",start:1,count:5}));
 must(r.setProfileNetworkCapability(sw.id,"ethernet-switching",true));
 must(r.setProfileNetworkCapability(sw.id,"vlan",true));
 const switchAsset=must(r.createAsset(sw.id,{name:"SW01"})).asset;
 const names=[["asset-pc01","PC01","computer"],["asset-pc02","PC02","computer"],["asset-files","SRV-FICHIERS","server"],["asset-dc01","DC01","server"],["asset-dc02","DC02","server"]];
 const machines=[],ids=new Map();
 for(const [index,[original,name,kind]] of names.entries()){
  const a=must(r.createAsset(computer.id,{name})).asset,portId=a.ports[0].id;
  must(r.setAssetField(a.id,"type_ordinateur",kind==="server"?"Serveur":"PC fixe"));
  must(r.setAssetInterfaceIpv4(a.id,portId,{mode:"static",status:"connected",address:"192.168.10."+(20+index),prefix:24,gateway:null,dns:[]}));
  const cable=must(r.createCable()).cable;
  must(r.connectCableEnd(cable.id,0,portId));must(r.connectCableEnd(cable.id,1,switchAsset.ports[index].id));
  ids.set(original,a.id);machines.push({assetId:a.id,portId,kind});
 }
 const identity=JSON.parse(JSON.stringify(template),(_k,v)=>ids.get(v)??v),state=identity.state;
 // Réutiliser le véritable annuaire de recette CyberNet. Ajouter au scénario
 // Identity un compte professionnel ordinaire et le groupe local RDS.
 // Aucun compte dans le contrôleur d'accès.
 state.sessions[0].accountId="account-2";state.profiles.find(p=>p.id===state.sessions[0].profileId).accountId="account-2";
 state.nextIds.account++;const technician="account-"+state.nextIds.account;
 state.accounts.push({id:technician,kind:"domain",ownerId:state.domain.id,login:"technicien",displayName:"Technicien fictif",enabled:true,locked:false,credentialRevision:1,ouId:null});
 state.nextIds.group++;const rdsGroupId="group-"+state.nextIds.group,server=ids.get("asset-files");
 state.groups.push({id:rdsGroupId,kind:"machine-local",ownerId:server,name:"Utilisateurs du Bureau à distance",ouId:null});
 state.groupMemberships.push({groupId:rdsGroupId,memberType:"account",memberId:technician},{groupId:rdsGroupId,memberType:"account",memberId:"account-5"});
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"acces-distant-v27",scenarioVersion:"1.0.0",registry:r.exportState(),storage:{spaces:[]},identity:{scenario:identity,machines,servers:{"SRV-FICHIERS":server},scanPaths:{}}};
 const [pc,source,srv,dc1,dc2]=machines;
 return {scenario,pc,source,srv,dc1,dc2,technician,rdsGroupId,userSessionId:state.sessions[0].id};
}
export function createRemoteBank(template,savedState,{can=()=>true}={}){
 const fixture=makeRemoteScenario(template),{scenario,pc,source,srv,dc1,dc2,technician,rdsGroupId,userSessionId}=fixture;
 const assembly=createAssembly({scenario,savedState,identityModule,resolveSmbCredential:()=>null});
 // Révision et préfixe garantissent l'unicité après restauration.
 let seq=0;const commandId=()=> "remote-bank-"+assembly.getSnapshot().revision+"-"+(++seq);
 const dispatch=(type,targetId,params)=>assembly.dispatch({commandVersion:1,id:commandId(),type,targetId,params});
 if(savedState===undefined){
  for(const dc of [dc1,dc2]){
   const r=dispatch("network.setApplicationService",dc.assetId,{portId:dc.portId,service:"ad-ds",enabled:true});
   if(r.status!=="applied")throw Error("Service AD DS : "+JSON.stringify(r));
  }
  const r=dispatch("network.setApplicationService",srv.assetId,{portId:srv.portId,service:"smb",enabled:true});
  if(r.status!=="applied")throw Error("Service SMB : "+JSON.stringify(r));
 }
 const targets=[{...pc,modes:["teamviewer","local"],userSessionId,teamviewer},{...srv,modes:["rds"],rdsGroupIds:[rdsGroupId]}];
 const controller=createAssemblyRemoteAccess({assembly,commandId,source,targets,can});
 return {...fixture,assembly,controller,commandId,dispatch,targets,
  cableFor(assetId){const ports=new Set(assembly.query({type:"asset.get",targetId:assetId}).asset.ports.map(p=>p.id));return assembly.query({type:"cable.list"}).cables.find(c=>c.ends.some(e=>ports.has(e?.portId)))??scenario.registry.cables.find(c=>c.ends.some(e=>ports.has(e?.portId)));},
  destroy(){controller.destroy();}};
}
