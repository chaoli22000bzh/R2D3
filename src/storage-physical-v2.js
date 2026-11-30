/* StorageCore V2 : projection en lecture seule de l'inventaire R2D3.
 * Identité locale à l'actif : composant + ordinal persistant.
 * Aucun stockage physique parallèle. Les protections contre suppression
 * de disques affectés seront traitées avec les volumes.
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
  if(!row||typeof row.id!=="string"||! /^[a-zA-Z0-9_-]+$/.test(row.id)||ids.has(row.id)||!Number.isSafeInteger(row.quantite)||row.quantite<1||row.quantite>99||!Number.isFinite(row.capaciteGo)||row.capaciteGo<=0)return fail("invalid_inventory");
  ids.add(row.id);
  const slots=row.physicalSlots??Array.from({length:row.quantite},(_,i)=>({ordinal:i+1,numeroSerie:row.quantite===1?(row.numeroSerie??""):""}));
  if(!Array.isArray(slots)||slots.length!==row.quantite||slots.some(p=>!p||!Number.isSafeInteger(p.ordinal)||p.ordinal<1||typeof p.numeroSerie!=="string")||new Set(slots.map(p=>p.ordinal)).size!==slots.length)return fail("invalid_inventory");
  for(const {ordinal,numeroSerie} of slots){
   disks.push({id:row.id+"-"+ordinal,assetId,componentId:row.id,ordinal,type:row.type??"",interface:row.interface??"",capacityGo:row.capaciteGo,numeroSerie});
  }
  totalGo+=row.quantite*row.capaciteGo;
  if(!Number.isFinite(totalGo))return fail("invalid_capacity");
 }
 return {success:true,code:"physical_disks",disks,totalGo};
}
