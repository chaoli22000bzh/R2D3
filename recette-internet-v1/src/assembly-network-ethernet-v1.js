/* A2.4.2 : domaine L2 dérivé du registre, par port et VLAN local.
 * Conventions VLAN V0.1 et STP V1, sans état supplémentaire.
 */
import {createEngine} from "./r2d3-core.js?v=1.3.0";
import {addPassiveEthernetLinks} from "./ethernet-switching-v1.js";
const unknown=reason=>({status:"unavailable",success:false,reason});
const blocked=reason=>({status:"ok",success:false,reason});
const live=a=>a.status==="En service";
const eth=p=>["ethernet-rj45","ethernet-fibre"].includes(p.type);
const sw=a=>a.networkCapabilities?.includes("ethernet-switching")&&!a.boxConfig;
const managed=a=>!!a.vlanConfig;
const apTrunk=a=>!a.boxConfig&&a.networkCapabilities?.includes("wifi-ap")&&a.wifiConfig&&a.ports.filter(eth).length===1;
const apVlans=a=>[...new Set(a.wifiConfig.ssids.filter(s=>s.enabled&&Number.isInteger(s.vlanNumber)).map(s=>s.vlanNumber))];
// Gestion historique : réseau non marqué sur lien Access, VLAN 1 sur Trunk.
// Ne pas joindre les domaines des SSID au domaine de gestion sauf VLAN 1 explicite.
const apManagement=a=>domain(a,"management");
const apUntagged=a=>domain(a,"radio-untagged");
const hasUntaggedSsid=a=>a.wifiConfig.ssids.some(s=>s.enabled&&s.vlanNumber==null);
// Un SSID sans numéro VLAN transmet des trames non étiquetées. Le port
// Access du voisin impose son VLAN local ; aucun VLAN natif de Trunk inventé.
export function supportsUntaggedWifiPeer(asset,port){
 if(asset.boxConfig)return asset.boxConfig.mode==="router"&&asset.boxConfig.ports.lanPortIds.includes(port.id);
 if(sw(asset))return !managed(asset)||asset.vlanConfig.ports[port.id]?.mode==="access";
 return asset.networkCapabilities?.includes("ipv4-router")&&["lan","dmz"].includes(asset.routerConfig?.interfaces?.[port.id]?.role);
}
const frontier=a=>!!a.boxConfig||(!sw(a)&&a.networkCapabilities?.some(c=>/router|routing|wifi-ap|box/i.test(c)));
const endpoint=p=>"port:"+p;
const domain=(a,v)=>"switch:"+a.id+":"+v;
// Le chemin physique peut contenir un passage cuivre entre deux ports LC.
export function hasCompatibleEthernetPath(registry,fromPort,toPort){
 if(fromPort.type!==toPort.type)return false;
 const path=registry.explorePhysicalPath(fromPort.id,toPort.id);
 return path.connected&&path.path.every(point=>point.portType===fromPort.type);
}
export function createAssemblyLayer2Observer(registry,{describe=false}={}){
 const access=registry.getInternet?.(),physicalLinks=[];
 const assets=[...registry.listAssets(),...(access?.ports.length?[{...access,status:"En service",internet:true}]:[])],terminals=new Map(),nodes=new Map(),edges=[],uncertain=new Set(),boundaries=new Set();
 function node(id,asset=null){if(!nodes.has(id))nodes.set(id,asset);return id;}
 for(const a of assets)for(const p of a.ports.filter(eth)){
  terminals.set(p.id,{a,p});
  if(!live(a))continue;
  if(a.boxConfig){
   const c=a.boxConfig;if(c.internalPortIds.includes(p.id))continue;
   if(c.mode==="router"&&c.ports.lanPortIds.includes(p.id)){node(domain(a,"box-lan"),a);boundaries.add(domain(a,"box-lan"));}
   else if(p.id===c.ports.wanPortId||c.mode==="bridge"&&p.id===c.ports.lanPortIds[0]){node(endpoint(p.id));boundaries.add(endpoint(p.id));}
   continue;
  }
  if(apTrunk(a)){node(apManagement(a));if(hasUntaggedSsid(a))node(apUntagged(a));for(const n of apVlans(a))node(domain(a,"radio-"+n));}
  else if(!sw(a)){node(endpoint(p.id));if(a.internet||frontier(a))boundaries.add(endpoint(p.id));}
  else if(!managed(a))node(domain(a,"untagged"),a);
  else for(const v of a.vlanConfig.vlans)node(domain(a,v.id),a);
 }
 function modes(e){
  const {a,p}=e;
  if(a.boxConfig){const c=a.boxConfig;if(c.internalPortIds.includes(p.id))return {mode:"inactive",members:[]};
   if(c.mode==="router"&&c.ports.lanPortIds.includes(p.id))return {mode:"access",members:[{node:domain(a,"box-lan"),number:null}]};
   if(p.id===c.ports.wanPortId||c.mode==="bridge"&&p.id===c.ports.lanPortIds[0])return {mode:"access",members:[{node:endpoint(p.id),number:null}]};
   return {mode:"inactive",members:[]};}
  if(apTrunk(a))return {mode:"trunk",members:apVlans(a).map(number=>({node:domain(a,"radio-"+number),number}))};
  if(!sw(a))return {mode:"access",members:[{node:endpoint(p.id),number:null}]};
  if(!managed(a))return {mode:"access",members:[{node:domain(a,"untagged"),number:null}]};
  const c=a.vlanConfig.ports[p.id];
  if(!c)return {mode:"invalid",members:[]};
  const ids=c.mode==="access"?[c.vlanId]:c.allowedVlanIds??[];
  return {mode:c.mode,members:ids.map(id=>({node:domain(a,id),number:a.vlanConfig.vlans.find(v=>v.id===id)?.number}))};
 }
 // Les composants passifs sont construits une fois pour cette observation.
 const passive=new Map();
 function connect(graph,a,b){
  if(!graph.has(a))graph.set(a,[]);
  if(!graph.has(b))graph.set(b,[]);
  graph.get(a).push(b);graph.get(b).push(a);
 }
 addPassiveEthernetLinks(registry,(a,b)=>connect(passive,a,b));
 function component(graph,seed){
  const visited=new Set([seed]),queue=[seed];
  for(let i=0;i<queue.length;i++)for(const other of graph.get(queue[i])??[]){
   if(!visited.has(other)){visited.add(other);queue.push(other);}
  }
  return visited;
 }
 const list=[...terminals.values()].filter(e=>live(e.a));
 const order=new Map(list.map((e,i)=>[e.p.id,i])),groups=new Map();
 for(const x of list){
  if(!groups.has(x.p.id)){
   const group=component(passive,x.p.id);
   for(const portId of group)groups.set(portId,group);
  }
 }
 for(const [i,x] of list.entries())for(const id of groups.get(x.p.id)){
  const j=order.get(id);
  if(j===undefined||j<=i)continue;
  const y=list[j];
  if(x.p.type!==y.p.type)continue;
  const a=modes(x),b=modes(y);
  if(a.mode==="inactive"||b.mode==="inactive")continue;
  const key=[x.p.id,y.p.id].sort().join("|");
  const add=(u,v)=>edges.push({a:u.node,b:v.node,key});
  if(describe)physicalLinks.push({key,ends:[x,y].map(({a,p})=>({assetId:a.id,portId:p.id})),modes:[a,b]});
  if(apTrunk(x.a)||apTrunk(y.a)){
   if(apTrunk(x.a)&&apTrunk(y.a)){for(const m of [...a.members,...b.members])uncertain.add(m.node);uncertain.add(apManagement(x.a));uncertain.add(apManagement(y.a));continue;}
   const ap=apTrunk(x.a)?x.a:y.a,other=apTrunk(x.a)?b:a;
   const management={node:apManagement(ap),number:1};
   if(other.mode==="access"){
    if(other.members.length===1){
     add(management,other.members[0]);
     const peer=apTrunk(x.a)?y:x;
     if(hasUntaggedSsid(ap)&&supportsUntaggedWifiPeer(peer.a,peer.p))add({node:apUntagged(ap)},other.members[0]);
    }
   }
   else if(other.mode==="trunk"){
    const m=other.members.find(v=>v.number===1);if(m)add(management,m);
    for(const n of apVlans(ap)){const peer=other.members.find(v=>v.number===n);if(peer)add({node:domain(ap,"radio-"+n),number:n},peer);}
   }else uncertain.add(management.node);
   continue;
  }
  if(a.mode==="access"&&b.mode==="access")add(a.members[0],b.members[0]);
  else if(a.mode==="trunk"&&b.mode==="trunk"){
   for(const u of a.members)for(const v of b.members)if(u.number===v.number)add(u,v);
  }else for(const m of [...a.members,...b.members])uncertain.add(m.node);
 }
 if(registry.usesExplicitInternet?.())for(const a of assets){
  const c=a.boxConfig;
  if(live(a)&&c?.mode==="bridge")edges.push({
   a:endpoint(c.ports.wanPortId),b:endpoint(c.ports.lanPortIds[0]),key:a.id+"/bridge"
  });
 }
 const graph=new Map();
 for(const e of edges)connect(graph,e.a,e.b);
 const byNode=new Map();
 const getComponent=seed=>{
  if(!byNode.has(seed)){
   const group=component(graph,seed);
   for(const id of group)byNode.set(id,group);
  }
  return byNode.get(seed);
 };
 const resolve=id=>typeof id==="string"?endpoint(id):domain(id.asset,id.vlanId);
 function observe(fromPortId,toPortId){
  return compareNodes(resolve(fromPortId),resolve(toPortId));
 }
 function compareNodes(start,end){
  if(!nodes.has(start)||!nodes.has(end))return unknown("Interfaces L2 non prises en charge");
  const source=getComponent(start),target=getComponent(end),same=source===target;
  const relevant=new Set([...source,...target]);
  if([...relevant].some(n=>uncertain.has(n)))return unknown("Liaison Access/Trunk hors périmètre");
  // Une frontière L3 n'interdit pas la communication locale déjà démontrée.
  const hasBoundary=[...relevant].some(n=>boundaries.has(n));
  let loop=false,storm=false;const blockedLinks=[];
  for(const group of same?[source]:[source,target]){
   const parents=new Map([...group].map(n=>[n,n]));
   const root=n=>{while(parents.get(n)!==n)n=parents.get(n);return n;};
   const switches=[...group].map(n=>nodes.get(n)).filter(Boolean);
   const protection=switches.every(managed),unmanaged=switches.every(a=>!managed(a));
   for(const e of edges.filter(e=>group.has(e.a)&&group.has(e.b)).sort((a,b)=>a.key.localeCompare(b.key,"en"))){
    const x=root(e.a),y=root(e.b);
    if(x===y){
     loop=true;
     if(protection)blockedLinks.push(e.key);
     else if(unmanaged)storm=true;
     else return unknown("Boucle mixte hors périmètre");
    }else parents.set(x,y);
   }
  }
  if(storm)return {...blocked("Tempête de broadcast simulée"),loop,storm,blockedLinks};
  return {status:"ok",success:same,reason:same?"Domaine Ethernet commun":"Domaines Ethernet distincts",loop,storm,blockedLinks,hasBoundary,sourcePorts:[...source].filter(n=>n.startsWith("port:")).map(n=>n.slice(5)),sourceBoxes:[...source].filter(n=>nodes.get(n)?.boxConfig).map(n=>nodes.get(n).id),sourceVlans:[...source].filter(n=>nodes.get(n)?.vlanConfig).map(n=>({assetId:nodes.get(n).id,vlanId:n.slice(("switch:"+nodes.get(n).id+":").length)}))};
 }
 if(describe)observe.describe=()=>{
  const owners=new Map(),endpointDomains=new Map(),domains=[],byLink=new Map(),seen=new Set();
  for(const a of assets.filter(live)){
   for(const p of a.ports.filter(eth)){
    const local=modes({a,p});
    const ids=local.mode==="access"?local.members.map(m=>m.node):apTrunk(a)?[apManagement(a)]:[];
    for(const id of ids){
     if(!nodes.has(id))continue;
     endpointDomains.set(p.id,id);
     if(!owners.has(id))owners.set(id,{assetId:a.id,internet:!!a.internet});
    }
   }
   for(const v of a.vlanConfig?.vlans??[]){
    owners.set(domain(a,v.id),{assetId:a.id,vlanId:v.id,number:v.number,name:v.name});
   }
   if(apTrunk(a))for(const number of apVlans(a)){
    owners.set(domain(a,"radio-"+number),{assetId:a.id,number});
   }
  }
  const edgesBySource=new Map();
  for(const edge of edges){
   if(!edgesBySource.has(edge.a))edgesBySource.set(edge.a,[]);
   edgesBySource.get(edge.a).push(edge);
  }
  for(const id of nodes.keys()){
   if(seen.has(id))continue;
   const group=getComponent(id),proof=compareNodes(id,id),members=[...group];
   for(const key of members)seen.add(key);
   const idByMember=members.slice().sort()[0];
   const state=proof.success?"observed":proof.storm?"storm":"unknown";
   const domainLinks=members.flatMap(key=>edgesBySource.get(key)??[]);
   domains.push({id:idByMember,members:members.map(key=>owners.get(key)).filter(Boolean),
    state,reason:proof.reason,hasLinks:domainLinks.length>0});
   for(const key of members)endpointDomains.set(key,idByMember);
   if(!proof.success)continue;
   const blocked=new Set(proof.blockedLinks);
   for(const link of domainLinks){
    if(!byLink.has(link.key))byLink.set(link.key,[]);
    byLink.get(link.key).push({domainId:idByMember,blocked:blocked.has(link.key),
     numbers:[...new Set([owners.get(link.a)?.number,owners.get(link.b)?.number].filter(Number.isInteger))]});
   }
  }
  for(const p of terminals.keys())if(endpointDomains.has(p))endpointDomains.set(p,endpointDomains.get(endpointDomains.get(p)));
  return {domains,endpointDomains,resolve,
   links:physicalLinks.map(link=>({key:link.key,ends:link.ends,
    modes:link.modes.map(({mode,members})=>({mode,numbers:members.map(m=>m.number).filter(Number.isInteger)})),
    observed:byLink.get(link.key)??[]}))};
 };
 return observe;
}
export function observeAssemblyLayer2(registry,fromPortId,toPortId){
 return createAssemblyLayer2Observer(registry)(fromPortId,toPortId);
}
export function observeAssemblyEthernet(registry,source,target,proof){
 if(!source||!target||!["ethernet-rj45","ethernet-fibre","wifi"].includes(source.medium)||!["ethernet-rj45","ethernet-fibre","wifi"].includes(target.medium)||
    source.configurationDeferred||target.configurationDeferred||source.objectId===target.objectId)
  return unknown("Interfaces Ethernet clientes explicites requises");
 const a=registry.getAsset(source.assetId),b=registry.getAsset(target.assetId);
 if(!a||!b)return unknown("Équipement introuvable");
 if(!live(a)||!live(b))return blocked("Équipement hors service");
 const endpoints=[source,target].map(m=>registry.listAssetNetworkInterfaces(m.assetId).find(p=>p.id===m.portId));
 if(endpoints.some(p=>!p?.ipv4))return unknown("Configuration IPv4 absente");
 if(endpoints.some(p=>!p.ipv4.address))return blocked("Adresse IPv4 non attribuée");
 const l2=proof??observeAssemblyLayer2(registry,source.portId,target.portId);
 if(!l2.success)return l2;
 return observeProvenEthernetIpv4(source,target,endpoints.map(p=>p.ipv4),l2);
}
// Utilisable pour un endpoint d'infrastructure explicitement autorisé.
// L'appelant doit avoir prouvé le chemin L2 et vérifié la politique.
export function observeProvenEthernetIpv4(source,target,ips,l2){
 if(!l2.success||l2.storm)return l2;
 const objects=[source,target].map((m,i)=>({id:m.objectId,kind:"network-interface",name:m.objectId,
  ports:[{id:m.portId,type:"rj45"}],config:{ipv4:{mode:"static",interfaceId:m.portId,
   address:ips[i].address,prefix:ips[i].prefix}}}));
 const scenario={format:"r2d3-scenario",schemaVersion:1,scenarioId:"assembly-ethernet-observation",
  scenarioVersion:"1",capabilities:{network:true},objects,links:[{id:"derived-ethernet-path",connected:true,
   endpoints:objects.map(o=>({objectId:o.id,portId:o.ports[0].id}))}]};
 try{return {...createEngine(scenario).query({type:"network.ping",sourceId:source.objectId,targetId:target.objectId}),
  loop:l2.loop,storm:l2.storm,blockedLinks:l2.blockedLinks};}
 catch{return unknown("Adressage IPv4 non pris en charge");}
}
