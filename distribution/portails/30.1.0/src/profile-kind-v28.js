// Les anciens JSON ne portent que le nom initial. Conserver la famille native
// dès qu'une copie ou un renommage la dissocie du libellé visible.
const families=new Set(["Ordinateur","Serveur DHCP","Serveur DNS",
 "Imprimante laser monochrome","Imprimante laser couleur","Photocopieur multifonction laser couleur"]);

export function nativeProfileName(profile){
 if(!profile)return undefined;
 if(families.has(profile.nativeFamily))return profile.nativeFamily;
 if(profile.processorInventory&&profile.fields?.some(f=>f.key==="type_ordinateur"))return "Ordinateur";
 return profile.name;
}

export function retainFamily(source,target){
 const family=nativeProfileName(source);
 if(families.has(family))target.nativeFamily=family;
}

export function serviceTargets(asset,profile){
 const family=nativeProfileName(profile),type=asset.values?.type_ordinateur;
 return {
  server:type==="Serveur"||["Serveur DHCP","Serveur DNS"].includes(family),
  computer:family==="Ordinateur"&&!["Serveur","Smartphone","Tablette"].includes(type),
  mfc:family==="Photocopieur multifonction laser couleur"
 };
}
