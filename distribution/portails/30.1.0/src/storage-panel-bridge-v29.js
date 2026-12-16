/* Adaptateur de présentation uniquement. Toute mutation passe par l'assemblage V28.
 * Les nouvelles commandes doivent être raccordées après concertation du coordinateur.
 */
export function createStoragePanelBridge({assembly,commandId}){
 const query=(type,targetId)=>assembly.query({type,targetId});
 const mutate=(type,targetId,params)=>{
  const reply=assembly.dispatch({commandVersion:1,id:commandId(),type,targetId,params,expectedRevision:assembly.getSnapshot().revision});
  return reply.status==="applied"?reply.result:{success:false,code:reply.code,message:reply.message??reply.code};
 };
 const registry={
  getAsset:assetId=>assembly.getSnapshot().registry.assets.find(a=>a.id===assetId),
  listDetachedDisks:()=>query("storage.disk.detached.list","registry").disks??[],
  listAssetRaids:assetId=>query("storage.raid.list",assetId).raids??[],
  inspectStorageLayout:assetId=>query("storage.layout",assetId),
  listVolumeReaders:assetId=>(query("storage.readers",assetId).readers??[]).filter(r=>r.type==="local").map(r=>({...r,volumeId:r.spaceId,letter:r.letter.slice(0,1)})),
  addAssetComponent:(assetId,kind,info)=>mutate("component.add",assetId,{kind,info}),
  updateAssetComponent:(assetId,kind,componentId,info)=>mutate("component.update",assetId,{kind,componentId,info}),
  detachPhysicalDisk:(assetId,componentId)=>mutate("component.remove",assetId,{kind:"disk",componentId}),
  attachPhysicalDisk:(assetId,diskId)=>mutate("storage.disk.attach",assetId,{diskId}),
  createAssetRaid:(assetId,level,members)=>mutate("storage.raid.create",assetId,{level,members}),
  removeAssetRaid:(assetId,raidId,{confirmLoss=false}={})=>mutate("storage.raid.remove",assetId,{raidId,confirmLoss}),
  addRaidSpare:(assetId,raidId,diskId)=>mutate("storage.raid.spare.add",assetId,{raidId,diskId}),
  applyStorageLayout:(assetId,action,info)=>mutate("storage.volume.layout",assetId,{action,info})
 };
 return {registry,storage:{setVolumeReader:(assetId,volumeId,letter)=>mutate("storage.volume.setReader",assetId,{volumeId,letter})}};
}
