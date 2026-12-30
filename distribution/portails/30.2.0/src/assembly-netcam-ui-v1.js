/* Adaptateur NetCam historique vers le registre et le Core de l'assemblage.
 * Aucun état réseau local : les écritures passent par les commandes autorisées.
 */
import {mountNetCamAdmin} from "./netcam-admin-ui-v1.js";
import {createAssemblyAdminRegistry} from "./assembly-network-admin-v1.js";
export function createAssemblyNetCamRegistry({assembly,commandId}){
 const base=createAssemblyAdminRegistry({assembly,commandId});
 function send(type,targetId,params){
  const r=assembly.dispatch({commandVersion:1,id:commandId(),type,targetId,params,expectedRevision:assembly.getSnapshot().revision});
  return r.status==="applied"?r.result:{success:false,code:r.code,message:r.message};
 }
 const registry={...base,
  setAssetInterfaceIpv4(id,portId,configuration){
   // La fenêtre historique peut renvoyer le bail actuellement affiché : le
   // Core reste propriétaire du bail, ne pas réinjecter ses valeurs en écriture.
   const previous=base.listAssetNetworkInterfaces(id).find(p=>p.id===portId)?.ipv4;
   if(configuration?.mode==="dhcp"&&previous?.mode==="dhcp")return {success:true,code:"unchanged"};
   const next=configuration?.mode==="dhcp"?{mode:"dhcp",status:"disconnected",address:null,prefix:null,gateway:null,dns:[]}:configuration;
   return send("network.ipv4.set",id,{portId,configuration:next});
  },
  setAssetClientWifi:(id,portId,configuration)=>send("network.wifi.set",id,{portId,configuration}),
  updateAssetComponent:(id,kind,componentId,info)=>send("component.update",id,{kind,componentId,info}),
  setAssetField:(id,key,value)=>send("asset.field",id,{key,value})
 };
 const requestDhcp=({assetId,portId})=>{
  const previous=base.listAssetNetworkInterfaces(assetId).find(p=>p.id===portId)?.ipv4;
  if(!previous){
   const set=registry.setAssetInterfaceIpv4(assetId,portId,{mode:"dhcp"});
   if(!set.success)return set;
  }
  const r=send("network.dhcp.request",assetId,{portId});
  if(!r.success)return r;
  return {...r,...r.configuration,code:r.dhcpStatus,message:r.dhcpStatus==="apipa"?"Adresse APIPA attribuée.":r.message};
 };
 return {registry,requestDhcp};
}
export function mountAssemblyNetCam({root,assembly,assetId,commandId}){
 const {registry,requestDhcp}=createAssemblyNetCamRegistry({assembly,commandId});
 return mountNetCamAdmin({root,registry,assetId,requestDhcp,
  observeWifi:portId=>assembly.query({type:"network.wifi.association",targetId:assetId,portId})});
}
