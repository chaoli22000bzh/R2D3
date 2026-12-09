/* R2 V1: projection du registre unique, sans stockage métier. */
import {warrantyEndDate} from "./asset-profiles.js";
import {networkFamily} from "./network-library-v1.js";
export const categories=Object.freeze(["Ordinateurs","Smartphones","Matériels réseau","Imprimantes","Caméras IP","Équipements passifs","Câbles","Architecture"]);
export const generalColumns=Object.freeze([
 ["name","Nom"],["type","Type"],["status","Statut"],["manufacturer","Fabricant"],["model","Modèle"],["serialNumber","N° de série"],["place","Lieu"],["users","Utilisateur"]
]);
export function categoryOf(asset,profile){
 const n=profile?.name??"",t=asset.values?.type_ordinateur;
 if(networkFamily(asset))return "Matériels réseau";
 if(t==="Smartphone"||n==="Smartphone")return "Smartphones";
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
export function createParc({assembly,users,can=()=>false,commandId=()=>globalThis.crypto.randomUUID()}){
 if(!assembly?.query||!assembly?.dispatch)throw Error("Assemblage requis.");
 const query=(type,params={})=>assembly.query({type,...params});
 const send=(type,targetId,params={})=>{
 if(!can(type,targetId))return {status:"rejected",code:"forbidden",message:"Action non autorisée."};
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
 return [{id:a.id,name:a.name,type:a.values?.type_ordinateur??p?.name,status:a.status,manufacturer:a.manufacturer,model:a.model,serialNumber:a.serialNumber,place:placeName(a.placeId,ls)||a.location,users:(users?.listForAsset(a.id)??[]).map(u=>[u.firstName,u.lastName].filter(Boolean).join(" ")||u.name||u.id),category:c}];
 });
 }
 function detail(id){
 const a=query("asset.get",{targetId:id}).asset;if(!a)return null;
 return {asset:a,profile:profiles().find(p=>p.id===a.profileId),places:places(),warrantyTypes:warrantyTypes(),warrantyEnd:a.purchaseDate!=null&&a.warrantyMonths!=null?warrantyEndDate(a.purchaseDate,a.warrantyMonths):null,users:users?.listForAsset(id)??[],interfaces:query("network.interfaces",{targetId:id})?.interfaces??[],cables:query("cable.list").cables.filter(c=>c.ends.some(e=>a.ports.some(p=>p.id===e?.portId)))};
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
