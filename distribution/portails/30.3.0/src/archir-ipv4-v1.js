import {internetAttachments} from "./archir-core-v1.js";
import {describeNetwork} from "../vendor/ipcalc/ipv4.js";
import {ipv4ToInt} from "./r2d3-core.js?v=1.3.0";
import {assemblyInterfaceIp} from "./assembly-internet-transport-v1.js";
import {layoutPhysicalPark} from "./archir-layout-v1.js?v=1.0.10";
import {observeArchirEthernet} from "./archir-ethernet-v1.js";

function cidr(ip){
 const value=typeof ip?.address==="string"?ipv4ToInt(ip.address):null;
 if(value===null||!Number.isInteger(ip.prefix)||ip.prefix<0||ip.prefix>32)return null;
 return describeNetwork(value,ip.prefix).address+"/"+ip.prefix;
}

const internetId="archir:internet";
const pairKey=(a,b)=>JSON.stringify([a,b].sort());

export function observeArchirIpv4(registry,vpnLinks,physical){
 const ethernet=observeArchirEthernet(registry);
 const assets=registry.listAssets(),assetById=new Map(assets.map(a=>[a.id,a]));
 const domains=new Map(ethernet.domains.map(d=>[d.id,d]));
 const attachments=internetAttachments(physical.nodes,physical.edges);
 const attachedPorts=new Set(attachments.map(([,peer])=>peer.port));
 const internetAssetCount=new Set(attachments.map(([,peer])=>peer.node)).size;
 const wanPorts=new Set(attachments.map(([access])=>access.port));
 const wanDomains=new Set(ethernet.links.flatMap(link=>link.ends.filter(end=>wanPorts.has(end.portId))
  .map(end=>ethernet.endpointDomains.get(end.portId)).filter(Boolean)));
 const nodes=new Map(),edges=new Map(),identifiedScopes=new Set();
 function addEdge(a,b,kind,label,identity,details={}){
  const id=JSON.stringify([pairKey(a,b),kind,identity??label]);
  edges.set(id,{id,kind,label,...details,ends:[{node:a,label},{node:b,label}]});
 }
 function addAsset(a){
  nodes.set(a.id,{id:a.id,name:a.name,kind:"asset"});
 }
 function addInternet(){
  nodes.set(internetId,{id:internetId,name:"Internet",kind:"internet",icon:"internet"});
 }
 function addNetwork({ip,a,portId,domainId,role,wan=false,router,vlan,source="interface"}){
  const name=cidr(ip),scope=domainId&&domains.get(domainId);
  const proven=scope?.state==="observed";
  if(!name)return null;
  if(domainId)identifiedScopes.add(domainId);
  const id="archir:ipv4:"+JSON.stringify([proven?domainId:portId,name,source]);
  let network=nodes.get(id);
  if(!network){
   network={id,name,kind:"network",roles:new Set(),vlans:new Set(),routers:new Set(),observed:!!(proven&&scope.hasLinks)||wan};
   nodes.set(id,network);
  }
  if(role)network.roles.add(role);
  if(Number.isInteger(vlan))network.vlans.add(vlan);
  if(proven)for(const member of scope.members)if(Number.isInteger(member.number))network.vlans.add(member.number);
  if(router){
   addAsset(a);
   network.routers.add(a.id);
   addEdge(a.id,id,"ipv4",source==="interface"?"Interface IPv4":"Réseau "+source);
  }
  if(wan&&internetAssetCount){
   addInternet();
   addEdge(id,internetId,"internet","Accès Internet");
  }
  return network;
 }
 for(const a of assets){
  const cap=a.networkCapabilities??[],box=a.boxConfig;
  const router=cap.includes("ipv4-router")&&!!a.routerConfig;
  const l3=cap.includes("inter-vlan-routing")&&a.routingConfig?.routingEnabled;
  if(router||l3||box?.mode==="router")addAsset(a);
  for(const port of registry.listAssetNetworkInterfaces(a.id)){
   if(box?.internalPortIds.includes(port.id)||box&&port.id!==box.ports.wanPortId)continue;
   const iface=a.routerConfig?.interfaces?.[port.id];
   const domainId=ethernet.endpointDomains.get(port.id);
   const wan=attachedPorts.has(port.id)||wanDomains.has(domainId);
   if(wan)addInternet();
   const ip=box&&port.id===box.ports.wanPortId&&box.mode==="bridge"?null:assemblyInterfaceIp(registry,{assetId:a.id,portId:port.id});
   addNetwork({ip,a,domainId,portId:port.id,role:wan?"WAN":iface?.role==="dmz"?"DMZ":iface?.role==="lan"?"LAN":null,wan,
    router:box?.mode==="router"||router&&!!iface});
  }
  if(box?.mode==="router"){
   const portId=box.components.router.lanPortId;
   const domainId=ethernet.endpointDomains.get(ethernet.resolve({asset:a,vlanId:"box-lan"}));
   addNetwork({ip:box.lan,a,portId,domainId,role:"LAN",router:true});
  }
  if(l3)for(const vlan of a.vlanConfig?.vlans??[]){
   const ip=a.routingConfig.interfaces[vlan.number];
   if(!ip?.enabled)continue;
   const domainId=ethernet.endpointDomains.get(ethernet.resolve({asset:a,vlanId:vlan.id}));
   addNetwork({ip,a,portId:a.id+"/svi/"+vlan.id,domainId,vlan:vlan.number,role:"LAN",router:true});
  }
 }
 // Un port Internet connecté peut fournir un plan DHCP avant l’attribution du bail.
 for(const port of registry.getInternet().ports){
  const domainId=ethernet.endpointDomains.get(port.id);
  if(!wanDomains.has(domainId))continue;
  if(!identifiedScopes.has(domainId))addNetwork({ip:{address:port.network,prefix:port.prefix},portId:port.id,domainId,role:"WAN",wan:true});
 }
 const pairs=new Map(),unresolved=[];
 const selector=({network,prefix})=>network+"/"+prefix;
 for(const link of vpnLinks){
  const source=assetById.get(link.sourceId),target=assetById.get(link.targetId);
  if(link.kind==="nomade"){
   if(!source||!target)continue;
   addAsset(source);addAsset(target);
   const state=link.active?"opérationnel":"interrompu";
   addEdge(source.id,target.id,"vpn","VPN nomade · "+link.vpnAddress+" · "+state,link.sessionId,
    {active:link.active,observations:[link]});
   continue;
  }
  if(!source||!target||!link.peerTunnelId){
   unresolved.push({assetId:link.sourceId,network:link.remoteNetworks.map(selector).join(", "),
    state:link.enabled?"configuré":"désactivé",reason:link.reason});
   continue;
  }
  const key=pairKey(JSON.stringify([link.sourceId,link.tunnelId]),JSON.stringify([link.targetId,link.peerTunnelId]));
  if(!pairs.has(key))pairs.set(key,[]);
  pairs.get(key).push(link);
 }
 for(const [key,observations] of pairs){
  const first=observations[0],active=observations.length===2&&observations.every(link=>link.active);
  const state=active?"opérationnel":observations.some(link=>!link.enabled)?"désactivé":observations.length===2?"interrompu":"configuré";
  addAsset(assetById.get(first.sourceId));addAsset(assetById.get(first.targetId));
  addEdge(first.sourceId,first.targetId,"vpn","VPN site à site · "+state,key,{active,observations});
 }
 for(const a of assets)if(a.routerConfig?.remoteVpn){
  const cfg=a.routerConfig.remoteVpn;
  addNetwork({ip:{address:cfg.vpnNetwork,prefix:cfg.vpnPrefix},a,portId:a.id+"/vpn",
   role:cfg.enabled?"VPN nomade":"VPN nomade désactivé",router:true,source:"VPN nomade"});
 }
 return {nodes:[...nodes.values()].map(n=>{
  if(n.kind!=="network")return n;
  const {roles,vlans,routers,...rest}=n;
  const role=routers.size>1&&!roles.has("WAN")&&!roles.has("DMZ")?"Transit":[...roles].join(" / ");
  return {...rest,role,vlans:[...vlans].sort((a,b)=>a-b)};
 }),edges:[...edges.values()],unresolved,internetAssetCount};
}

export function projectIpv4(assembly){
 return assembly.query({type:"archir.ipv4"});
}
// G09 : projection strictement logique, limitée aux observations VPN natives.
export function projectVpn(assembly){
 const ipv4=projectIpv4(assembly);
 const edges=ipv4.edges.filter(e=>e.kind==="vpn");
 const unresolved=ipv4.unresolved;
 const endpoints=new Set([...edges.flatMap(e=>e.ends.map(p=>p.node)),...unresolved.map(e=>e.assetId)]);
 return {nodes:ipv4.nodes.filter(n=>n.kind==="asset"&&endpoints.has(n.id)),edges,unresolved,internetAssetCount:0};
}

const layouts=new WeakMap();

export function renderIpv4(container,{model,svg,drawCard,measure,assetName,scale,vpnOnly=false}){
 const d=container.ownerDocument;
 const {nodes,edges}=model;
 if(!nodes.length&&!model.unresolved.length){container.textContent=vpnOnly?"Aucun tunnel VPN ni session VPN nomade dans ce parc.":"Aucun réseau IPv4 ni équipement de routage à afficher.";return;}
 let cached=layouts.get(model);
 if(!cached){
  const neighbor=new Map(nodes.map(n=>[n.id,[]]));
  for(const {ends:[a,b]} of edges){neighbor.get(a.node).push(b.node);neighbor.get(b.node).push(a.node);}
  const groups=[],seen=new Set();
  for(const n of nodes){
   if(seen.has(n.id))continue;
   const group=[n.id];seen.add(n.id);
   for(const id of group)for(const peer of neighbor.get(id))if(!seen.has(peer)){seen.add(peer);group.push(peer);}
   groups.push(group);
  }
  const drawingNodes=nodes.map(n=>n.kind==="network"?{
   ...n,profile:[n.role,n.vlans.length?"VLAN "+n.vlans.join(", "):"",n.observed?"":"Déclaré"].filter(Boolean).join(" · "),
  }:n);
  const widths=new Map();
  for(const n of drawingNodes)widths.set(n.name,Math.max(widths.get(n.name)??0,measure(n.name),measure(n.profile??"")*.75));
  const geometry=layoutPhysicalPark({nodes:drawingNodes,edges,groups,internetAssetCount:model.internetAssetCount},{measure:name=>widths.get(name),...(vpnOnly?{strategy:"radial",spacious:true}:{})});
  cached={drawingNodes,geometry,byId:new Map(drawingNodes.map(n=>[n.id,n]))};
  layouts.set(model,cached);
 }
 const {drawingNodes,geometry,byId}=cached;
 const graph=svg("svg",{viewBox:"0 0 "+geometry.width+" "+geometry.height,width:geometry.width*scale,height:geometry.height*scale,
  role:"group","aria-label":vpnOnly?"Cartographie VPN du parc":"Cartographie IPv4 du parc"});
 graph.style.display="block";
 const links=new Map(edges.map(e=>[e.id,e]));
 for(const route of geometry.links){
  const edge=links.get(route.edge.id);
  const path=svg("path",{d:route.path,fill:"none",stroke:edge.kind==="vpn"?"#a855f7":"#7088a0","stroke-width":edge.kind==="vpn"?3:2,
   "data-ipv4-edge":edge.kind});
  const nomade=edge.kind==="vpn"&&edge.observations?.[0]?.kind==="nomade";
  if(edge.kind==="vpn"){
   path.setAttribute("stroke-dasharray",edge.active?"9 4":"2 5");
   path.setAttribute("data-vpn-state",edge.active?"active":"inactive");
   path.setAttribute("data-vpn-kind",nomade?"nomade":"site");
   if(nomade){path.setAttribute("stroke","#d97706");path.setAttribute("stroke-width","4");}
   if(vpnOnly)path.setAttribute("data-vpn-id",edge.id);
  }
  const title=svg("title");
  title.textContent=edge.label;
  path.append(title);graph.append(path);
  if(nomade&&route.points.length>1){
   // La légende nomade est réellement peinte, et non limitée au title du trait.
   const segments=route.points.slice(1).map((b,i)=>({a:route.points[i],b,length:Math.hypot(b[0]-route.points[i][0],b[1]-route.points[i][1])}));
   const {a,b}=segments.sort((x,y)=>y.length-x.length)[0];
   const label=svg("text",{x:(a[0]+b[0])/2,y:(a[1]+b[1])/2-7,"text-anchor":"middle",
    "font-size":15,"font-weight":700,fill:"currentColor",stroke:"Canvas","stroke-width":5,"paint-order":"stroke",
    "stroke-linejoin":"round","data-vpn-label":"nomade","pointer-events":"none"});
   label.textContent="VPN nomade";graph.append(label);
  }
 }
 for(const n of drawingNodes){
  const card=drawCard(n,geometry.cards.get(n.id));
  if(n.id===geometry.internetBar)card.setAttribute("data-internet-bar","");
  graph.append(card);
 }
 if(!edges.length&&!model.unresolved.length){container.replaceChildren(graph);return;}
 const notes=d.createElement("details"),title=d.createElement("summary"),list=d.createElement("ul");
 title.textContent=vpnOnly?(geometry.unrouted?.length?"Tunnels VPN · Tracé incomplet":"Détail des tunnels VPN"):geometry.unrouted?.length?"Relations IPv4 · Tracé incomplet":"Relations IPv4 et état des VPN";
 notes.open=vpnOnly||!!geometry.unrouted?.length||edges.some(e=>e.kind==="vpn")||!!model.unresolved.length;
 if(vpnOnly)list.className="archir-vpn-details";
 for(const edge of edges){
  const row=d.createElement("li");
  row.textContent=edge.ends.map(({node})=>byId.get(node).name).join(" ↔ ")+" · "+edge.label;
  if(vpnOnly){row.dataset.vpnState=edge.active?"active":"inactive";row.dataset.vpnId=edge.id;}
  const observations=edge.observations??[];
  const details=vpnOnly&&observations.length?d.createElement("details"):null;
  if(details){const summary=d.createElement("summary");summary.textContent="Paramètres du tunnel";details.append(summary);row.append(details);}
  for(const observation of observations){
   const detail=d.createElement("div");
   detail.textContent=observation.tunnelId?
    [assetName(observation.sourceId),observation.tunnelId,observation.localNetworks.map(n=>n.network+"/"+n.prefix).join(", ")+" → "+observation.remoteNetworks.map(n=>n.network+"/"+n.prefix).join(", "),"Métrique "+observation.metric,observation.reason].join(" · "):observation.reason;
   (details??row).append(detail);
  }
  list.append(row);
 }
 for(const vpn of model.unresolved){
  const row=d.createElement("li");
  row.textContent=[assetName(vpn.assetId),"VPN site à site "+vpn.state,"Pair indéterminé",vpn.network,vpn.reason].filter(Boolean).join(" · ");
  if(vpnOnly)row.dataset.vpnState="unresolved";
  list.append(row);
 }
 notes.append(title,list);
 const legend=d.createElement("div");
 if(edges.some(e=>e.kind==="vpn")){
  legend.className="park-fields";
  legend.style.margin="0";
  for(const [text,pattern] of [["VPN site à site opérationnel","9 4"],["VPN configuré, désactivé ou interrompu","2 5"]]){
   const line=svg("svg",{width:28,height:10,"aria-hidden":"true"});
   line.append(svg("path",{d:"M 1 5 L 27 5",stroke:"#a855f7","stroke-width":3,"stroke-dasharray":pattern}));
   const item=d.createElement("span");
   item.append(line," "+text);
   legend.append(item);
  }
  if(edges.some(e=>e.observations?.[0]?.kind==="nomade")){
   const line=svg("svg",{width:28,height:10,"aria-hidden":"true"});
   line.append(svg("path",{d:"M 1 5 L 27 5",stroke:"#d97706","stroke-width":4,"stroke-dasharray":"9 4"}));
   const item=d.createElement("span");item.append(line," VPN nomade");legend.append(item);
  }
  container.replaceChildren(legend,graph,notes);
 }else container.replaceChildren(graph,notes);
 if(vpnOnly){
  const summary=d.createElement("p");summary.className="archir-vpn-summary";
  const active=edges.filter(e=>e.active).length;
  summary.textContent=edges.length+" liaison"+(edges.length===1?"":"s")+" VPN · "+active+" opérationnelle"+(active===1?"":"s")+" · "+(edges.length-active)+" non opérationnelle"+(edges.length-active===1?"":"s")+(model.unresolved.length?" · "+model.unresolved.length+" configuration(s) à pair indéterminé":"");
  container.prepend(summary);
 }
}
