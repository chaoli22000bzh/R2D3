import {createAssemblyAdminRegistry} from "./assembly-network-admin-v1.js?v=1.4.0";
import {mountBoxAdmin} from "./box-admin-ui-v1.js";
import {mountSwitchAdmin} from "./switch-admin-ui-v1.js?v=1.4.0";
import {mountRouterAdmin} from "./router-admin-ui-v1.js?v=1.4.0";
import {mountWifiAdmin} from "./wifi-admin-ui-v1.js?v=1.4.0";
import {mountSwitchAccessPolicy} from "./inter-vlan-policy-ui-v1.js?v=1.4.0";
export function mountAssemblyAdmin({root,assembly,commandId}){
 const registry=createAssemblyAdminRegistry({assembly,commandId});
 const title=document.createElement("h2");title.textContent="Administration réseau";
 const picker=document.createElement("select");picker.name="admin-asset";picker.setAttribute("aria-label","Équipement à administrer");
 const host=document.createElement("div"),policy=document.createElement("div");root.replaceChildren(title,picker,host,policy);
 let mounted=[],selected="";
 const eligible=a=>(a.boxConfig||a.vlanConfig||a.routerConfig||a.wifiConfig);
 function open(){
  for(const m of mounted)m?.destroy?.();mounted=[];host.replaceChildren();policy.replaceChildren();
  selected=picker.value;
  const a=registry.getAsset(selected);if(!a||!eligible(a))return;
  const options={root:host,registry,assetId:a.id};
  if(a.boxConfig)mounted.push(mountBoxAdmin(options));
  else if(a.routerConfig)mounted.push(mountRouterAdmin({...options,includeWanServices:true}));
  else if(a.wifiConfig)mounted.push(mountWifiAdmin({...options,managementDhcp:true,requestManagementDhcp:registry.requestManagementDhcp}));
  else if(a.vlanConfig){mounted.push(mountSwitchAdmin({...options,requestManagementDhcp:registry.requestManagementDhcp}));if(a.networkCapabilities.includes("inter-vlan-routing"))mounted.push(mountSwitchAccessPolicy({root:policy,registry,switchId:a.id}));}
 }
 function refresh(){
  const assets=registry.listAssets().filter(eligible),old=selected;
  picker.replaceChildren(new Option("Choisir un équipement",""),...assets.map(a=>new Option(a.name,a.id)));
  picker.value=assets.some(a=>a.id===old)?old:"";
  if(old!==picker.value)open();
 }
 picker.onchange=open;const unsub=assembly.subscribe(event=>{refresh();if(event.type==="simulation.advanceTime")for(const m of mounted)m?.refresh?.();});refresh();
 return {destroy(){unsub();for(const m of mounted)m?.destroy?.();root.replaceChildren();}};
}
