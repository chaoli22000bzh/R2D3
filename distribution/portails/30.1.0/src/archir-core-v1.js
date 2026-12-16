import {assetIcon} from "./archir-icons-v1.js?v=1.0.8";

/* Projection physique uniquement. Les groupes d'appareils ne prouvent pas la continuité port à port. */
export function projectPhysicalPark(assembly){
 const assets=assembly.query({type:"asset.list"}).assets;
 const {panels,outlets}=assembly.query({type:"infrastructure.list"});
 const {profiles,places}=assembly.getSnapshot().registry;
 const {points}=assembly.query({type:"cable.points"});
 const {cables}=assembly.query({type:"cable.list"});
 const pointById=new Map(points.map(p=>[p.portId,p]));
 const portsByOwner=new Map(),profileById=new Map(profiles.map(p=>[p.id,p])),placeById=new Map(places.map(p=>[p.id,p.name]));
 for(const p of points){
  const id=p.assetId??p.infrastructureId??p.internetId;
  if(!portsByOwner.has(id))portsByOwner.set(id,[]);
  portsByOwner.get(id).push({id:p.portId,label:p.portName,...(p.displayLabel?{displayLabel:p.displayLabel}:{})});
 }
 const ports=a=>portsByOwner.get(a.id)??[];
 const cloudPoint=points.find(p=>p.internetId);
 const nodes=[
  ...(cloudPoint?[{id:cloudPoint.internetId,name:cloudPoint.assetName,kind:"internet",profile:"Réseau étendu",switchLevel:null,ports:ports({id:cloudPoint.internetId}),place:""}]:[]),
  ...assets.map(a=>{
   const definition=profileById.get(a.profileId);
   const profile=a.boxConfig?"Box Internet":definition?.name??"Équipement";
   const icon=assetIcon(a,definition);
   const usbOnly=icon==="printer"&&a.ports.some(p=>p.type.startsWith("usb-"))&&
    !a.ports.some(p=>["ethernet-rj45","ethernet-fibre","wifi","cellular"].includes(p.type));
   return {id:a.id,name:a.name,kind:"asset",icon,usbOnly,switchLevel:switchProfileLevel(a),accessPoint:!!a.wifiConfig,
    boundary:!!a.boxConfig||a.networkCapabilities?.includes("ipv4-router")||/pare-feu|firewall/i.test(profile),
    profile,status:a.status,placeId:a.placeId,place:placeById.get(a.placeId)??"",ports:ports(a)};
  }),
  ...panels.map(a=>({id:a.id,name:a.name,kind:"panel",profile:"Brassage",place:placeById.get(a.placeId)??"",ports:ports(a)})),
  ...outlets.map(a=>({id:a.id,name:a.name,kind:"outlet",profile:"Prise murale",place:a.location,ports:ports(a)})),
 ];
 const edges=cables.filter(c=>!c.internalBoxId).map(c=>{
  const medium=c.connectors?.every(type=>type==="lc-plug")?"fibre":c.connectors?.every(type=>type==="rj45-male")?"cuivre":"câble";
  return {id:c.id,medium,ends:c.ends.map(e=>{
   const point=pointById.get(e?.portId);
   return {port:e?.portId??null,node:point?.assetId??point?.infrastructureId??point?.internetId??null,label:point?.portName??"Libre"};
  })};
 });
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
 const byId=new Map(points.filter(p=>["ethernet-rj45","ethernet-fibre"].includes(p.portType)).map(p=>[p.portId,p]));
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
 const full=projectPhysicalPark(assembly),nodes=full.nodes.filter(n=>["asset","internet"].includes(n.kind)&&!n.usbOnly),ids=new Set(nodes.map(n=>n.id)),edges=[],seen=new Set();
 const points=nodes.flatMap(n=>n.ports.map(p=>({...p,node:n.id}))),byPort=new Map(points.map(p=>[p.id,p]));
 const direct=full.edges.filter(e=>e.ends.every(p=>ids.has(p.node)));
 for(const e of direct){edges.push({...e,cableIds:[e.id]});seen.add(JSON.stringify(e.ends.map(p=>p.port).sort()));}
 const media=new Map(full.edges.map(e=>[e.id,e.medium]));
 const passiveStarts=new Set(full.edges.filter(e=>e.ends.every(p=>p.node)&&e.ends.some(p=>!ids.has(p.node))).flatMap(e=>e.ends.filter(p=>ids.has(p.node)).map(p=>p.port)));
 for(const a of points){
  if(!passiveStarts.has(a.id))continue;
  const scan=physicalPath(assembly,a.id,a.id);
  for(const p of scan.fromReachable??[]){const b=byPort.get(p.portId);if(!b||a.id===b.id)continue;
   const key=JSON.stringify([a.id,b.id].sort());if(seen.has(key))continue;seen.add(key);
   const route=physicalPath(assembly,a.id,b.id);if(!route.connected||route.segments.some(segment=>segment.kind==="passage"&&ids.has(segment.id)))continue;
   const cableIds=route.segments.filter(s=>s.kind==="cable").map(s=>s.id);if(!cableIds.length)continue;
   const medium=cableIds.every(id=>media.get(id)===media.get(cableIds[0]))?media.get(cableIds[0]):"câble";
   edges.push({id:cableIds.length===1?cableIds[0]:"path:"+key,cableIds,medium,ends:[a,b].map(p=>({port:p.id,node:p.node,label:p.label}))});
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
 const assets=assembly.query({type:"asset.list"}).assets;
 const boxes=assembly.getSnapshot().registry.explicitInternet?[]:assets.filter(a=>a.boxConfig);
 const mobile=assets.flatMap(a=>a.ports.filter(p=>p.type==="cellular"&&
  assembly.query({type:"network.cellular.status",targetId:a.id,portId:p.id})?.connected).map(p=>({a,p})));
 if(boxes.length||mobile.length){
  const internetId="archir:internet";
  if(!ids.has(internetId))nodes.push({id:internetId,name:"Internet",kind:"internet",profile:"Réseau étendu",switchLevel:null,ports:[],place:""});
  const cloud=nodes.find(n=>n.id===internetId);
  for(const {a,p} of mobile){
   const access={id:"internet-mobile:"+p.id,label:"Mobile_"+p.id.replace(/^port-/,""),radio:true};
   cloud.ports.push(access);
   const asset=nodes.find(n=>n.id===a.id);
   asset.ports.push({id:p.id,label:p.name,radio:true});
   edges.push({id:"cellular:"+p.id,kind:"cellular",cableIds:[],
    ends:[{node:a.id,port:p.id,label:p.name},{node:internetId,port:access.id,label:access.label}]});
  }
  for(const a of boxes)edges.push({id:"internet:"+a.id,kind:"internet",cableIds:[],ends:[{node:a.id,port:a.boxConfig.ports.wanPortId,label:"WAN"},{node:internetId,port:null,label:"Internet"}]});
 }
 const cloud=nodes.find(n=>n.kind==="internet");
 if(cloud&&!internetAttachments(nodes,edges).length)nodes.splice(nodes.indexOf(cloud),1);
 const neighbors=new Map(nodes.map(n=>[n.id,new Set()]));for(const e of edges){const [a,b]=e.ends.map(p=>p.node);neighbors.get(a).add(b);neighbors.get(b).add(a);}
 const groups=[],visited=new Set();for(const n of nodes){if(visited.has(n.id))continue;const group=[n.id];visited.add(n.id);for(let i=0;i<group.length;i++)for(const id of neighbors.get(group[i]))if(!visited.has(id)){visited.add(id);group.push(id);}groups.push(group);}
 return {nodes,edges,groups,physicalEdges:full.edges,allNodes:[...nodes,...(cloud&&!nodes.includes(cloud)?[cloud]:[]),...full.nodes.filter(n=>!ids.has(n.id)&&n.kind!=="internet")],looseCables:full.edges.filter(e=>e.ends.some(p=>!p.port))};
}

export function internetAttachments(nodes,edges){
 const cloud=nodes.find(n=>n.kind==="internet");
 return cloud?edges.flatMap(({ends:[a,b]})=>a.node===cloud.id&&b.node!==cloud.id?[[a,b]]:
  b.node===cloud.id&&a.node!==cloud.id?[[b,a]]:[]):[];
}

export function switchProfileLevel(a){const c=a.networkCapabilities??[];return !a.boxConfig&&c.includes("ethernet-switching")?(c.includes("inter-vlan-routing")?"L3":c.includes("vlan")?"L2":"0"):null;}

/* Zoom de présentation uniquement : conserver les membres et les liens observés. */
export function projectSemanticZoom(model,level){
 if(level==="detail")return model;
 const byId=new Map(model.nodes.map(n=>[n.id,n])),adj=new Map(model.nodes.map(n=>[n.id,new Set()]));
 for(const e of model.edges){const [a,b]=e.ends.map(p=>p.node);if(a!==b){adj.get(a).add(b);adj.get(b).add(a);}}
 const internet=new Set(model.nodes.filter(n=>n.kind==="internet").map(n=>n.id));
 const direct=new Set(model.edges.filter(e=>e.ends.some(p=>internet.has(p.node))).flatMap(e=>e.ends.map(p=>p.node).filter(id=>!internet.has(id))));
 const infrastructure=n=>direct.size>=2&&direct.has(n.id)||n.kind==="internet"||n.boundary||n.switchLevel!=null||n.accessPoint;
 const preserve=infrastructure;
 const buckets=[],seen=new Set();
 const degree=new Map(model.nodes.map(n=>[n.id,0]));
 for(const e of model.edges)for(const end of e.ends)degree.set(end.node,degree.get(end.node)+1);
 {
  const candidates=new Map();
  for(const n of model.nodes){if(infrastructure(n)||degree.get(n.id)!==1||adj.get(n.id).size!==1)continue;const peer=[...adj.get(n.id)][0];if(!infrastructure(byId.get(peer)))continue;if(!candidates.has(peer))candidates.set(peer,[]);candidates.get(peer).push(n.id);}
  for(const ids of candidates.values())if(ids.length>1){buckets.push(ids);for(const id of ids)seen.add(id);}
 }
 if(level==="overview"){
  for(const n of model.nodes){if(preserve(n)||seen.has(n.id))continue;const ids=[n.id];seen.add(n.id);for(let i=0;i<ids.length;i++)for(const p of adj.get(ids[i]))if(!seen.has(p)&&!preserve(byId.get(p))){seen.add(p);ids.push(p);}if(ids.length>1)buckets.push(ids);}
 }
 if(level==="overview"){
  const isolated=model.nodes.filter(n=>!preserve(n)&&degree.get(n.id)===0).map(n=>n.id);
  if(isolated.length>1)buckets.push(isolated);
 }
 const membership=new Map(),groups=[],groupById=new Map();
 for(const ids of buckets){const members=[...ids].sort().map(id=>byId.get(id));const id="archir:group:"+JSON.stringify([...ids].sort());for(const member of ids)membership.set(member,id);const group={id,kind:"group",name:members.length+" équipements",profile:level==="intermediate"?"Terminaux regroupés":"Groupe physique",switchLevel:null,ports:[],place:"",members,internalEdges:[]};groups.push(group);groupById.set(id,group);}
 const nodes=[...model.nodes.filter(n=>!membership.has(n.id)),...groups],edgeMap=new Map();
 for(const e of model.edges){const ends=e.ends.map(p=>({...p,node:membership.get(p.node)??p.node}));const [a,b]=ends.map(p=>p.node);if(a===b&&groupById.has(a)){groupById.get(a).internalEdges.push(e);continue;}
  const grouped=ends.some((p,i)=>p.node!==e.ends[i].node);
  if(!grouped){edgeMap.set("individual:"+e.id,e);continue;}
  const key=JSON.stringify([[a,b].sort(),e.kind??"wired",e.medium??null]);const existing=edgeMap.get(key);if(existing){existing.count++;existing.sourceEdges.push(e);continue;}
  edgeMap.set(key,{...e,id:"archir:aggregate:"+key,ends,cableIds:[],aggregate:true,count:1,sourceEdges:[e]});
 }
 const edges=[...edgeMap.values()],neighbors=new Map(nodes.map(n=>[n.id,new Set()]));
 for(const e of edges){const [a,b]=e.ends.map(p=>p.node);neighbors.get(a).add(b);neighbors.get(b).add(a);}
 const components=[],visited=new Set();for(const n of nodes){if(visited.has(n.id))continue;const g=[n.id];visited.add(n.id);for(let i=0;i<g.length;i++)for(const id of neighbors.get(g[i]))if(!visited.has(id)){visited.add(id);g.push(id);}components.push(g);}
 return {...model,nodes,edges,groups:components};
}
