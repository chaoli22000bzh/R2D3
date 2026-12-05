/* Projection physique uniquement. Les groupes d'appareils ne prouvent pas la continuité port à port. */
export function projectPhysicalPark(assembly){
 const assets=assembly.query({type:"asset.list"}).assets;
 const {panels,outlets}=assembly.query({type:"infrastructure.list"});
 const {profiles,places}=assembly.getSnapshot().registry;
 const {points}=assembly.query({type:"cable.points"});
 const {cables}=assembly.query({type:"cable.list"});
 const owner=new Map(points.map(p=>[p.portId,p.assetId??p.infrastructureId]));
 const labels=new Map(points.map(p=>[p.portId,p.portName]));
 const nodes=[...assets.map(a=>({id:a.id,name:a.name,kind:"asset",profile:profiles.find(p=>p.id===a.profileId)?.name??"Équipement",status:a.status,place:places.find(p=>p.id===a.placeId)?.name??"",ports:points.filter(p=>p.assetId===a.id).map(p=>({id:p.portId,label:p.portName}))})),...panels.map(a=>({id:a.id,name:a.name,kind:"panel",profile:"Brassage",place:places.find(p=>p.id===a.placeId)?.name??"",ports:points.filter(p=>p.infrastructureId===a.id).map(p=>({id:p.portId,label:p.portName}))})),...outlets.map(a=>({id:a.id,name:a.name,kind:"outlet",profile:"Prise murale",place:a.location,ports:points.filter(p=>p.infrastructureId===a.id).map(p=>({id:p.portId,label:p.portName}))}))];
 const edges=cables.filter(c=>!c.internalBoxId).map(c=>({id:c.id,ends:c.ends.map(e=>({port:e?.portId??null,node:owner.get(e?.portId)??null,label:labels.get(e?.portId)??"Libre"}))}));
 const neighbors=new Map(nodes.map(n=>[n.id,new Set()]));
 for(const e of edges){const [a,b]=e.ends.map(x=>x.node);if(a&&b&&neighbors.has(a)&&neighbors.has(b)){neighbors.get(a).add(b);neighbors.get(b).add(a);}}
 const groups=[],seen=new Set();
 for(const n of nodes){if(seen.has(n.id))continue;const group=[n.id];seen.add(n.id);for(let i=0;i<group.length;i++)for(const id of neighbors.get(group[i]))if(!seen.has(id)){seen.add(id);group.push(id);}groups.push(group);}
 return {nodes,edges,groups};
}
export function physicalPath(assembly,fromPortId,toPortId){
 return assembly.query({type:"cable.path",fromPortId,toPortId});
}
