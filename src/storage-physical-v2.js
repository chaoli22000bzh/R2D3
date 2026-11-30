/* StorageCore V2 : projection en lecture seule de l'inventaire R2D3.
 * Identité locale à l'actif : composant + rang (1..quantite).
 * Aucun stockage physique parallèle. Les références persistantes et les
 * protections contre suppression/réutilisation seront traitées avant allocation.
 */
export function inspectPhysicalDisks(registry,assetId){
 const fail=code=>({success:false,code});
 const asset=registry.getAsset(assetId);
 if(!asset)return fail("asset_not_found");
 const rows=asset.disks??[];
 if(!Array.isArray(rows))return fail("invalid_inventory");
 const ids=new Set(),disks=[];
 let totalGo=0;
 for(const row of rows){
  if(!row||typeof row.id!=="string"||! /^[a-zA-Z0-9_-]+$/.test(row.id)||ids.has(row.id)||!Number.isSafeInteger(row.quantite)||row.quantite<1||row.quantite>1024||!Number.isFinite(row.capaciteGo)||row.capaciteGo<=0)return fail("invalid_inventory");
  ids.add(row.id);
  for(let ordinal=1;ordinal<=row.quantite;ordinal++){
   disks.push({id:row.id+"-"+ordinal,assetId,componentId:row.id,ordinal,type:row.type??"",interface:row.interface??"",capacityGo:row.capaciteGo});
  }
  totalGo+=row.quantite*row.capaciteGo;
  if(!Number.isFinite(totalGo))return fail("invalid_capacity");
 }
 return {success:true,code:"physical_disks",disks,totalGo};
}
