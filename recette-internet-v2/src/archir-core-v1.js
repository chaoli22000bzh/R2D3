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
  portsByOwner.get(id).push({id:p.portId,label:p.portName});
 }
 const ports=a=>portsByOwner.get(a.id)??[];
 const cloudPoint=points.find(p=>p.internetId);
 const nodes=[
  ...(cloudPoint?[{id:cloudPoint.internetId,name:cloudPoint.assetName,kind:"internet",profile:"Réseau étendu",switchLevel:null,ports:ports({id:cloudPoint.internetId}),place:""}]:[]),
  ...assets.map(a=>{
   const profile=profileById.get(a.profileId)?.name??"Équipement";
   return {id:a.id,name:a.name,kind:"asset",switchLevel:switchProfileLevel(a),accessPoint:!!a.wifiConfig,
    boundary:!!a.boxConfig||a.networkCapabilities?.includes("ipv4-router")||/pare-feu|firewall/i.test(profile),
    profile,status:a.status,place:placeById.get(a.placeId)??"",ports:ports(a)};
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
 const full=projectPhysicalPark(assembly),nodes=full.nodes.filter(n=>["asset","internet"].includes(n.kind)),ids=new Set(nodes.map(n=>n.id)),edges=[],seen=new Set();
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
 const neighbors=new Map(nodes.map(n=>[n.id,new Set()]));for(const e of edges){const [a,b]=e.ends.map(p=>p.node);neighbors.get(a).add(b);neighbors.get(b).add(a);}
 const groups=[],visited=new Set();for(const n of nodes){if(visited.has(n.id))continue;const group=[n.id];visited.add(n.id);for(let i=0;i<group.length;i++)for(const id of neighbors.get(group[i]))if(!visited.has(id)){visited.add(id);group.push(id);}groups.push(group);}
 return {nodes,edges,groups,allNodes:full.nodes,looseCables:full.edges.filter(e=>e.ends.some(p=>!p.port))};
}

export function switchProfileLevel(a){const c=a.networkCapabilities??[];return !a.boxConfig&&c.includes("ethernet-switching")?(c.includes("inter-vlan-routing")?"L3":c.includes("vlan")?"L2":"0"):null;}

/* Zoom de présentation uniquement : conserver les membres et les liens observés. */
export function projectSemanticZoom(model,level){
 if(level==="detail")return model;
 const byId=new Map(model.nodes.map(n=>[n.id,n])),adj=new Map(model.nodes.map(n=>[n.id,new Set()]));
 for(const e of model.edges){const [a,b]=e.ends.map(p=>p.node);if(a!==b){adj.get(a).add(b);adj.get(b).add(a);}}
 const preserve=n=>n.kind==="internet"||n.boundary;
 const infrastructure=n=>preserve(n)||n.switchLevel!=null||n.accessPoint;
 const buckets=[],seen=new Set();
 if(level==="intermediate"){
  const candidates=new Map();
  for(const n of model.nodes){if(infrastructure(n)||adj.get(n.id).size!==1)continue;const peer=[...adj.get(n.id)][0];if(!infrastructure(byId.get(peer)))continue;if(!candidates.has(peer))candidates.set(peer,[]);candidates.get(peer).push(n.id);}
  for(const ids of candidates.values())if(ids.length>1)buckets.push(ids);
 }else{
  for(const n of model.nodes){if(preserve(n)||seen.has(n.id))continue;const ids=[n.id];seen.add(n.id);for(let i=0;i<ids.length;i++)for(const p of adj.get(ids[i]))if(!seen.has(p)&&!preserve(byId.get(p))){seen.add(p);ids.push(p);}if(ids.length>1)buckets.push(ids);}
 }
 const membership=new Map(),groups=[];
 for(const ids of buckets){const members=ids.map(id=>byId.get(id));const id="archir:group:"+JSON.stringify([...ids].sort());for(const member of ids)membership.set(member,id);groups.push({id,kind:"group",name:members.length+" équipements",profile:level==="intermediate"?"Terminaux regroupés":"Groupe physique",switchLevel:null,ports:[],place:"",members});}
 const nodes=[...model.nodes.filter(n=>!membership.has(n.id)),...groups],edgeMap=new Map();
 for(const e of model.edges){const ends=e.ends.map(p=>({...p,node:membership.get(p.node)??p.node}));const [a,b]=ends.map(p=>p.node);if(a===b&&e.ends[0].node!==e.ends[1].node)continue;
  const grouped=ends.some((p,i)=>p.node!==e.ends[i].node);
  if(!grouped){edgeMap.set("individual:"+e.id,e);continue;}
  const key=JSON.stringify([[a,b].sort(),e.kind??"wired",e.medium??null]);const existing=edgeMap.get(key);if(existing){existing.count++;continue;}
  edgeMap.set(key,{...e,id:"archir:aggregate:"+key,ends,cableIds:[],aggregate:true,count:1});
 }
 const edges=[...edgeMap.values()],neighbors=new Map(nodes.map(n=>[n.id,new Set()]));
 for(const e of edges){const [a,b]=e.ends.map(p=>p.node);neighbors.get(a).add(b);neighbors.get(b).add(a);}
 const components=[],visited=new Set();for(const n of nodes){if(visited.has(n.id))continue;const g=[n.id];visited.add(n.id);for(let i=0;i<g.length;i++)for(const id of neighbors.get(g[i]))if(!visited.has(id)){visited.add(id);g.push(id);}components.push(g);}
 return {...model,nodes,edges,groups:components};
}

/* Placement déterministe : optimisation locale bornée sur les liaisons observées.
 * Aucun changement de topologie ni routage graphique. */
export function orderPhysicalGroup(group,edges,cols,w=212,h=100,gapX=38,gapY=38){
 if(group.length<3)return [...group];
 const n=group.length,ids=new Set(group),pairs=edges.map(e=>e.ends.map(p=>p.node)).filter(([a,b])=>a!==b&&ids.has(a)&&ids.has(b));
 if(!pairs.length)return [...group];
 const index=new Map(group.map((id,i)=>[id,i])),links=pairs.map(([a,b])=>[index.get(a),index.get(b)]);
 const adj=Array.from({length:n},()=>[]);for(const [a,b] of links){adj[a].push(b);adj[b].push(a);}
 const slots=Array.from({length:n},(_,i)=>({x:i%cols*(w+gapX),y:Math.floor(i/cols)*(h+gapY)}));
 const intersects=(a,b,c)=>{let lo=0,hi=1;for(const k of ["x","y"]){const d=b[k]-a[k],half=k==="x"?w/2:h/2;if(!d){if(Math.abs(a[k]-c[k])>half)return false;continue;}const l=(c[k]-half-a[k])/d,r=(c[k]+half-a[k])/d;lo=Math.max(lo,Math.min(l,r));hi=Math.min(hi,Math.max(l,r));if(lo>hi)return false;}return true;};
 const cross=(a,b,c,d)=>{const orient=(p,q,r)=>(q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x);return orient(a,b,c)*orient(a,b,d)<0&&orient(c,d,a)*orient(c,d,b)<0;};
 const score=order=>{const pos=[];order.forEach((v,i)=>pos[v]=slots[i]);let cost=0;
  for(let i=0;i<links.length;i++){const [a,b]=links[i],p=pos[a],q=pos[b];cost+=Math.hypot(p.x-q.x,p.y-q.y);
   for(let j=0;j<n;j++)if(j!==a&&j!==b&&intersects(p,q,pos[j]))cost+=10000;
   for(let j=0;j<i;j++){const [c,d]=links[j];if(a!==c&&a!==d&&b!==c&&b!==d&&cross(p,q,pos[c],pos[d]))cost+=1000;}
  }return cost;};
 const degree=Array.from({length:n},(_,i)=>i).sort((a,b)=>adj[b].length-adj[a].length||a-b);
 // Sur les grands parcs, parcours par voisinage linéaire plutôt qu'une recherche quadratique.
 if(n>24){const visited=new Set(),out=[];for(const seed of degree){if(visited.has(seed))continue;visited.add(seed);const queue=[seed];for(let i=0;i<queue.length;i++){const a=queue[i];out.push(a);for(const b of adj[a])if(!visited.has(b)){visited.add(b);queue.push(b);}}}const centerX=(Math.min(cols,n)-1)*(w+gapX)/2,centerY=(Math.ceil(n/cols)-1)*(h+gapY)/2;
  const center=slots.reduce((best,p,i)=>Math.hypot(p.x-centerX,p.y-centerY)<Math.hypot(slots[best].x-centerX,slots[best].y-centerY)?i:best,0);
  if(adj[out[0]].length>2)[out[0],out[center]]=[out[center],out[0]];
  return out.map(i=>group[i]);}
 let best=Array.from({length:n},(_,i)=>i),cost=score(best);
 for(let pass=0;pass<3;pass++){let improved=false;for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){const candidate=[...best];[candidate[i],candidate[j]]=[candidate[j],candidate[i]];const next=score(candidate);if(next+0.001<cost){best=candidate;cost=next;improved=true;}}if(!improved)break;}
 return best.map(i=>group[i]);
}

/* Deux sorties perpendiculaires vers les couloirs libres de la grille. */
export function physicalEdgePoints(a,b,positions,w,h,gapX,gapY){
 const start=[a.x+w/2,a.y+h/2],end=[b.x+w/2,b.y+h/2];
 const intersects=p=>{
  let low=0,high=1;
  for(const [axis,key,size] of [[0,"x",w],[1,"y",h]]){
   const delta=end[axis]-start[axis],min=p[key]-3,max=p[key]+size+3;
   if(!delta){if(start[axis]<min||start[axis]>max)return false;continue;}
   const l=(min-start[axis])/delta,r=(max-start[axis])/delta;
   low=Math.max(low,Math.min(l,r));high=Math.min(high,Math.max(l,r));
   if(low>high)return false;
  }
  return true;
 };
 if(![...positions.values()].some(p=>p!==a&&p!==b&&intersects(p)))return [start,end];
 const py=a.y+(b.y>=a.y?h+gapY/2:-gapY/2);
 const px=b.x+(a.x<=b.x?-gapX/2:w+gapX/2);
 return [start,[start[0],py],[px,py],[px,end[1]],end];
}
