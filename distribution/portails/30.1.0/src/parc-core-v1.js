import {nativeProfileName} from "./profile-kind-v28.js?v=28.1";
/* R2 V1: projection du registre unique, sans stockage métier. */
import {warrantyEndDate} from "./asset-profiles.js";
import {networkFamily,profileDisplayName} from "./network-library-v1.js";
export const categories=Object.freeze(["Ordinateurs","Matériels réseau","Imprimantes","Caméras IP","Écrans","Câblage","Architecture"]);
export const generalColumns=Object.freeze([
 ["name","Nom"],["type","Type"],["manufacturer","Fabricant"],["model","Modèle"],["serialNumber","N° de série"],["ipv4","IPv4/CIDR"],["place","Lieu"],["users","Utilisateur"],["status","Statut"]
]);
// R13 : le type de l'actif, et non une duplication de profil, détermine son environnement.
export function computerEnvironment(asset,profile){
 const t=asset.values?.type_ordinateur;
 if(t==="Serveur"||["Serveur DHCP","Serveur DNS"].includes(nativeProfileName(profile)))return "windows-server";
 if(t==="Smartphone"||profile?.name==="Smartphone")return "android";
 if(t==="Tablette")return "android-tablet";
 if(["PC fixe","PC portable","Tout-en-un"].includes(t))return "windows";
 return null;
}
export function categoryOf(asset,profile){
 const n=nativeProfileName(profile)??"",t=asset.values?.type_ordinateur;
 if(networkFamily(asset))return "Matériels réseau";
 if(computerEnvironment(asset,profile))return "Ordinateurs";
 if(n==="Écran")return "Écrans";
 if(n==="Serveur DHCP"||n==="Serveur DNS")return "Ordinateurs";
 if(n==="Ordinateur"||n==="PC fixe"||["PC fixe","Serveur","PC portable","Tout-en-un","Tablette"].includes(t))return "Ordinateurs";
 if(/imprimante|photocopieur/i.test(n))return "Imprimantes";
 if(/netcam|caméra/i.test(n))return "Caméras IP";
 if(asset.networkCapabilities?.length||profile?.networkCapabilities?.length||/switch|routeur|box|firewall|borne/i.test(n))return "Matériels réseau";
 return null;
}
export function displayValue(v){return v==null?"":Array.isArray(v)?v.join(", "):typeof v==="boolean"?(v?"Oui":"Non"):String(v);}
const collator=new Intl.Collator("fr",{numeric:true,sensitivity:"base"});
export function sortRows(rows,key="name",direction=1){
 return [...rows].sort((a,b)=>{
 const x=a[key],y=b[key];if(x==null||x==="")return y==null||y===""?0:1;if(y==null||y==="")return -1;
 return direction*(typeof x==="number"&&typeof y==="number"?x-y:typeof x==="boolean"&&typeof y==="boolean"?Number(x)-Number(y):collator.compare(displayValue(x),displayValue(y)));
 });
}
export function filterRows(rows,search=""){
 const q=search.trim().toLocaleLowerCase("fr");return rows.filter(r=>!q||Object.values(r).some(v=>displayValue(v).toLocaleLowerCase("fr").includes(q)));
}
export function typedValue(field,raw){
 if(raw===""||raw==null)return null;
 if(field.type==="boolean"){if(raw===true||raw==="true")return true;if(raw===false||raw==="false")return false;throw Error("Valeur booléenne invalide.");}
 if(field.type==="number"){const n=Number(raw);if(!Number.isFinite(n))throw Error("Nombre invalide.");return n;}
 return String(raw);
}
// Projection descriptive uniquement : aucun calcul ni attribution d’adresse.
export function inventoryIpv4(asset,interfaces=[]){
 const entries=[];
 const add=(name,ip)=>entries.push([name,ip?.address&&Number.isInteger(ip.prefix)?ip.address+"/"+ip.prefix:"Non attribuée"]);
 const family=networkFamily(asset);
 if(family==="switch-simple")return "Sans objet";
 if(asset.boxConfig){
  const b=asset.boxConfig;
  if(b.mode!=="bridge"){
   add("LAN",b.lan);
   const wan=interfaces.find(p=>p.id===b.ports.wanPortId);
   add("WAN",b.wan.mode==="static"?b.wan:wan?.ipv4??b.wanDhcpLease);
  }
 }else if(asset.managementConfig){
  add("Gestion",asset.managementConfig);
 }else if(asset.routerConfig){
  for(const p of asset.ports??[]){
   const cfg=asset.routerConfig.interfaces[p.id];if(!cfg)continue;
   add(p.name+" ("+cfg.role.toUpperCase()+")",cfg.mode==="static"?cfg:interfaces.find(i=>i.id===p.id)?.ipv4);
  }
 }else{
  for(const p of interfaces)if(p.ipv4||["ethernet-rj45","ethernet-fibre","wifi","cellular"].includes(p.type))add(p.name,p.ipv4);
 }
 if(!entries.length)return "Sans objet";
 return entries.map(([name,value])=>entries.length>1?name+" : "+value:value).join("\n");
}
export function createParc({assembly,users,can=()=>false,commandId=()=>globalThis.crypto.randomUUID()}){
 if(!assembly?.query||!assembly?.dispatch)throw Error("Assemblage requis.");
 const query=(type,params={})=>assembly.query({type,...params});
 const send=(type,targetId,params={})=>{
 if(!can(type,targetId)){
  const refuse=()=>({status:"rejected",code:"forbidden",message:"Action non autorisée."});
  return assembly.traceOperation?assembly.traceOperation({source:"assembly",action:type,targetId,request:{params}},refuse):refuse();
 }
 return assembly.dispatch({commandVersion:1,id:commandId(),type,targetId,params});
 };
 const profiles=()=>query("profile.list").profiles;
 const assets=()=>query("asset.list").assets;
 const places=()=>query("place.list").places;
 const warrantyTypes=()=>query("warranty.list").types;
 const placeName=(id,all)=>{const names=[],seen=new Set();while(id&&!seen.has(id)){seen.add(id);const p=all.find(p=>p.id===id);if(!p)break;names.unshift(p.name);id=p.parentId;}return names.join(" / ");};
 function rows(category=null){
 const ps=profiles(),ls=places();
 return assets().flatMap(a=>{
 const p=ps.find(p=>p.id===a.profileId),c=categoryOf(a,p);
 if(category&&category!==c)return [];
 return [{id:a.id,name:a.name,type:a.values?.type_ordinateur??(networkFamily(a)==="router"?"Routeur":p?profileDisplayName(p):undefined),status:a.status,manufacturer:a.manufacturer,model:a.model,serialNumber:a.serialNumber,ipv4:inventoryIpv4(a,query("network.interfaces",{targetId:a.id})?.interfaces??[]),place:placeName(a.placeId,ls)||a.location,users:(users?.listForAsset(a.id)??[]).map(u=>[u.firstName,u.lastName].filter(Boolean).join(" ")||u.name||u.id),category:c}];
 });
 }
 function detail(id){
 const a=query("asset.get",{targetId:id}).asset;if(!a)return null;
 return {asset:a,profile:profiles().find(p=>p.id===a.profileId),places:places(),warrantyTypes:warrantyTypes(),warrantyEnd:a.purchaseDate!=null&&a.warrantyMonths!=null?warrantyEndDate(a.purchaseDate,a.warrantyMonths):null,users:users?.listForAsset(id)??[],interfaces:(query("network.interfaces",{targetId:id})?.interfaces??[]).filter(p=>!a.boxConfig?.internalPortIds?.includes(p.id)),cables:query("cable.list").cables.filter(c=>!c.internalBoxId&&c.ends.some(e=>a.ports.some(p=>p.id===e?.portId&&!a.boxConfig?.internalPortIds?.includes(p.id))))};
 }
 return {rows,detail,profiles,places,warrantyTypes,query,can,subscribe:fn=>assembly.subscribe(fn),
 create:(profileId,name)=>send("asset.create","registry",{profileId,info:{name}}),
 update:(id,info)=>send("asset.update",id,{info}),
 move:(id,placeId)=>send("asset.move",id,{placeId}),
 field:(id,key,value)=>send("asset.field",id,{key,value}),
 warranty:(id,info)=>send("asset.warranty",id,{info}),
 addWarranty:name=>send("warranty.create","registry",{name}),
 removeWarranty:id=>send("warranty.remove",id),
 remove:id=>send("asset.remove",id),
 setUsers:(id,ids)=>can("users.associate",id)&&users?.setForAsset?users.setForAsset(id,ids):{status:"rejected",message:"Raccordement Users indisponible."}
 };
}
