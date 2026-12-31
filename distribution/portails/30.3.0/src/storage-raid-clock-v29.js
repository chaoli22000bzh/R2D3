/* Cadence historique : 2 points par seconde, 50 secondes pour 0 à 100.
 * Pas de mutation directe du registre, ni de minuterie par fenêtre.
 * Le host appelle tick sur son instance native courante et dispose l'horloge.
 */
export const RAID_REBUILD_INTERVAL_MS=1000;
export const RAID_REBUILD_STEP=2;
export function tickStorageRaidRebuilds(assembly){
 const pending=(assembly.getSnapshot().registry.raids??[]).filter(g=>!g.failed&&g.rebuild).map(g=>({assetId:g.assetId,raidId:g.id,target:g.rebuild.target,spare:g.rebuild.spare,progress:g.rebuild.progress}));
 const results=[];
 for(const item of pending){
  const snapshot=assembly.getSnapshot();
  const g=(snapshot.registry.raids??[]).find(x=>x.id===item.raidId&&x.assetId===item.assetId);
  if(!g?.rebuild||g.failed||g.rebuild.target!==item.target||g.rebuild.spare!==item.spare||g.rebuild.progress!==item.progress)continue;
  const r=assembly.dispatch({commandVersion:1,id:"raid-tick/"+g.assetId+"/"+g.id+"/"+snapshot.revision,type:"storage.raid.rebuild.tick",targetId:g.assetId,params:{raidId:g.id,step:RAID_REBUILD_STEP},expectedRevision:snapshot.revision});
  results.push(r);
 }
 return results;
}
export function startStorageRaidClock({getAssembly,onTick=()=>{},setTimer=setInterval,clearTimer=clearInterval}){
 let disposed=false;
 const timer=setTimer(()=>{
  if(disposed)return;
  const native=getAssembly();
  if(!native)return;
  const results=tickStorageRaidRebuilds(native);
  if(results.length)onTick(results);
 },RAID_REBUILD_INTERVAL_MS);
 timer?.unref?.();
 return ()=>{if(!disposed){disposed=true;clearTimer(timer);}};
}
