/* Projection physique uniquement. Les groupes d'appareils ne prouvent pas la continuité port à port. */
export function projectPhysicalPark(assembly){
 const assets=assembly.query({type:"asset.list"}).assets;
 const {panels,outlets}=assembly.query({type:"infrastructure.list"});
 const {profiles,places}=assembly.getSnapshot().registry;
 const {points}=assembly.query({type:"cable.points"});
 const {cables}=assembly.query({type:"cable.list"});
 const owner=new Map(points.map(p=>[p.portId,p.assetId??p.infrastructureId]));
 const labels=new Map(points.map(p=>[p.portId,p.portName]));
 const nodes=[...assets.map(a=>({id:a.id,name:a.name,kind:"asset",switchLevel:switchProfileLevel(a),profile:profiles.find(p=>p.id===a.profileId)?.name??"Équipement",status:a.status,place:places.find(p=>p.id===a.placeId)?.name??"",ports:points.filter(p=>p.assetId===a.id).map(p=>({id:p.portId,label:p.portName}))})),...panels.map(a=>({id:a.id,name:a.name,kind:"panel",profile:"Brassage",place:places.find(p=>p.id===a.placeId)?.name??"",ports:points.filter(p=>p.infrastructureId===a.id).map(p=>({id:p.portId,label:p.portName}))})),...outlets.map(a=>({id:a.id,name:a.name,kind:"outlet",profile:"Prise murale",place:a.location,ports:points.filter(p=>p.infrastructureId===a.id).map(p=>({id:p.portId,label:p.portName}))}))];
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

/* Exploration de raccordements : les segments passifs restent ceux de cable.path.
 * Une transition switch est conceptuelle, jamais une continuité électrique ou L2. */
export function exploreViaSwitches(assembly,fromPortId,toPortId){
 const {points}=assembly.query({type:"cable.points"});
 const byId=new Map(points.filter(p=>p.portType==="ethernet-rj45").map(p=>[p.portId,p]));
 if(!byId.has(fromPortId)||!byId.has(toPortId))return {success:false,message:"Deux ports Ethernet sont nécessaires."};
 const switchPorts=new Map();
 for(const a of assembly.query({type:"asset.list"}).assets){
  if(!a.boxConfig&&a.networkCapabilities?.includes("ethernet-switching")){
   const ids=points.filter(p=>p.assetId===a.id&&byId.has(p.portId)).map(p=>p.portId);
   for(const id of ids)switchPorts.set(id,{assetId:a.id,ids});
  }
 }
 const cache=new Map();
 function passive(a,b){const key=JSON.stringify([a,b]);if(!cache.has(key))cache.set(key,physicalPath(assembly,a,b));return cache.get(key);}
 function scan(start){
  const queue=[start],seen=new Set(queue),previous=new Map(),ends=new Map();
  function add(id,from,segments){if(!seen.has(id)){seen.add(id);queue.push(id);previous.set(id,{from,segments});}}
  for(let i=0;i<queue.length;i++){
   const id=queue[i],r=passive(id,id);
   for(const p of r.fromEnds??[])if(byId.has(p.portId))ends.set(p.portId,p);
   for(const p of r.fromReachable??[]){
    if(p.portId===id||!byId.has(p.portId)||seen.has(p.portId))continue;
    const link=passive(id,p.portId);if(link.connected)add(p.portId,id,link.segments??[]);
   }
   const sw=switchPorts.get(id);
   if(sw)for(const peer of sw.ids)if(peer!==id)add(peer,id,[{kind:"switch",id:sw.assetId,fromPortId:id,toPortId:peer}]);
  }
  return {queue,seen,previous,ends:[...ends.values()].filter(p=>!switchPorts.has(p.portId)||!p.occupied)};
 }
 const left=scan(fromPortId),right=scan(toPortId),connected=left.seen.has(toPortId);
 const segments=[];
 if(connected){let id=toPortId;while(id!==fromPortId){const step=left.previous.get(id);segments.unshift(...step.segments);id=step.from;}}
 const ids=connected?[fromPortId,...segments.map(s=>s.toPortId)]:[];
 return {success:true,connected,segments,path:ids.map(id=>byId.get(id)).filter(Boolean),
 fromReachable:left.queue.map(id=>byId.get(id)),toReachable:right.queue.map(id=>byId.get(id)),
 fromEnds:left.ends,toEnds:right.ends};
}

/* Cartographie synthétique : seuls les actifs et les parcours passifs réels sont affichés. */
export function projectActivePark(assembly){
 const full=projectPhysicalPark(assembly),nodes=full.nodes.filter(n=>n.kind==="asset"),ids=new Set(nodes.map(n=>n.id)),edges=[],seen=new Set();
 const points=nodes.flatMap(n=>n.ports.map(p=>({...p,node:n.id}))),byPort=new Map(points.map(p=>[p.id,p]));
 const direct=full.edges.filter(e=>e.ends.every(p=>ids.has(p.node)));
 for(const e of direct){edges.push({...e,cableIds:[e.id]});seen.add(JSON.stringify(e.ends.map(p=>p.port).sort()));}
 for(const a of points){
  const scan=physicalPath(assembly,a.id,a.id);
  for(const p of scan.fromReachable??[]){const b=byPort.get(p.portId);if(!b||a.id===b.id)continue;
   const key=JSON.stringify([a.id,b.id].sort());if(seen.has(key))continue;seen.add(key);
   const route=physicalPath(assembly,a.id,b.id);if(!route.connected)continue;
   const cableIds=route.segments.filter(s=>s.kind==="cable").map(s=>s.id);if(!cableIds.length)continue;
   edges.push({id:cableIds.length===1?cableIds[0]:"path:"+key,cableIds,ends:[a,b].map(p=>({port:p.id,node:p.node,label:p.label}))});
  }
 }
 // Association radio effective : aucune exigence de VLAN, DHCP ou câble montant.
 for(const a of assembly.query({type:"asset.list"}).assets)for(const p of a.ports??[]){
  if(p.type!=="wifi")continue;
  const r=assembly.query({type:"network.wifi.association",targetId:a.id,portId:p.id});
  if(!r?.success||!ids.has(r.apId)||r.apId===a.id)continue;
  edges.push({id:"wifi:"+a.id+":"+p.id,kind:"wifi",cableIds:[],ssid:r.ssid,band:r.band,ends:[{node:a.id,port:p.id,label:p.name},{node:r.apId,port:null,label:r.ssid}]});
 }
 // Le nuage est un objet de projection, jamais un actif ni un équipement de transit.
 const boxes=assembly.query({type:"asset.list"}).assets.filter(a=>a.boxConfig);
 if(boxes.length){
  const internetId="archir:internet";
  nodes.push({id:internetId,name:"Internet",kind:"internet",profile:"Réseau étendu",switchLevel:null,ports:[],place:""});
  for(const a of boxes)edges.push({id:"internet:"+a.id,kind:"internet",cableIds:[],ends:[{node:a.id,port:a.boxConfig.ports.wanPortId,label:"WAN"},{node:internetId,port:null,label:"Internet"}]});
 }
 const neighbors=new Map(nodes.map(n=>[n.id,new Set()]));for(const e of edges){const [a,b]=e.ends.map(p=>p.node);neighbors.get(a).add(b);neighbors.get(b).add(a);}
 const groups=[],visited=new Set();for(const n of nodes){if(visited.has(n.id))continue;const group=[n.id];visited.add(n.id);for(let i=0;i<group.length;i++)for(const id of neighbors.get(group[i]))if(!visited.has(id)){visited.add(id);group.push(id);}groups.push(group);}
 return {nodes,edges,groups,allNodes:full.nodes};
}

export function switchProfileLevel(a){const c=a.networkCapabilities??[];return !a.boxConfig&&c.includes("ethernet-switching")?(c.includes("inter-vlan-routing")?"L3":c.includes("vlan")?"L2":"0"):null;}
