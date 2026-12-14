/* Adaptateur de commandes de l'assemblage. Le registre conserve toutes les règles métier.
 * Les fonctions retournent une requête ou une closure, sans exécuter de mutation
 * avant la transaction commune assembly-v1.
 */
const id=x=>typeof x==="string"&&x.length>0&&x.trim()===x;
const exact=(p,keys)=>p&&typeof p==="object"&&!Array.isArray(p)&&Object.keys(p).length===keys.length&&keys.every(k=>Object.hasOwn(p,k));
export function queryStorageV29(registry,q){
 switch(q.type){
  case "storage.disk.detached.list":return q.targetId==="registry"?{status:"ok",disks:registry.listDetachedDisks()}:{status:"unavailable",code:"not_found"};
  case "storage.raid.list":return registry.getAsset(q.targetId)?{status:"ok",raids:registry.listAssetRaids(q.targetId)}:{status:"unavailable",code:"not_found"};
  default:return null;
 }
}
export function prepareStorageCommandV29(registry,type,target,p){
 switch(type){
  case "storage.disk.attach":
   return exact(p,["diskId"])&&id(p.diskId)?()=>registry.attachPhysicalDisk(target,p.diskId):null;
  case "storage.raid.create":
   return exact(p,["level","members"])&&typeof p.level==="string"&&Array.isArray(p.members)&&p.members.every(m=>exact(m,["diskId","role"])&&id(m.diskId)&&["active","spare"].includes(m.role))?()=>registry.createAssetRaid(target,p.level,p.members):null;
  case "storage.raid.remove":
   return exact(p,["raidId","confirmLoss"])&&id(p.raidId)&&typeof p.confirmLoss==="boolean"?()=>registry.removeAssetRaid(target,p.raidId,{confirmLoss:p.confirmLoss}):null;
  case "storage.raid.spare.add":
   return exact(p,["raidId","diskId"])&&id(p.raidId)&&id(p.diskId)?()=>registry.addRaidSpare(target,p.raidId,p.diskId):null;
  case "storage.raid.rebuild.tick":
   return exact(p,["raidId","step"])&&id(p.raidId)&&p.step===2?()=>registry.advanceRaidRebuild(target,p.raidId,p.step):null;
  default:return null;
 }
}
