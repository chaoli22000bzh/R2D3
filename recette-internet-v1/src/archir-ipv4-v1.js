import {describeNetwork} from "../vendor/ipcalc/ipv4.js";
import {ipv4ToInt} from "./r2d3-core.js?v=1.3.0";
import {assemblyInterfaceIp} from "./assembly-internet-transport-v1.js";
import {layoutPhysicalPark} from "./archir-layout-v1.js?v=1.0.9";
import {observeArchirEthernet} from "./archir-ethernet-v1.js";

function cidr(ip){
 const value=typeof ip?.address==="string"?ipv4ToInt(ip.address):null;
 if(value===null||!Number.isInteger(ip.prefix)||ip.prefix<0||ip.prefix>32)return null;
 return describeNetwork(value,ip.prefix).address+"/"+ip.prefix;
}

const internetId="archir:internet";
const pairKey=(a,b)=>JSON.stringify([a,b].sort());

export function observeArchirIpv4(registry,vpnLinks){
 const ethernet=observeArchirEthernet(registry);
 const assets=registry.listAssets(),assetById=new Map(assets.map(a=>[a.id,a]));
 const domains=new Map(ethernet.domains.map(d=>[d.id,d]));
 const wanPorts=new Set(registry.getInternet().ports.map(p=>p.id));
 const wanDomains=new Set(ethernet.links.flatMap(link=>link.ends.filter(end=>wanPorts.has(end.portId))
  .map(end=>ethernet.endpointDomains.get(end.portId)).filter(Boolean)));
 const nodes=new Map(),edges=new Map(),byInterface=new Map(),identifiedScopes=new Set();
 function addEdge(a,b,kind,label){
  const id=JSON.stringify([pairKey(a,b),kind,label]);
  edges.set(id,{id,kind,label,ends:[{node:a,label},{node:b,label}]});
 }
 function addAsset(a){
  nodes.set(a.id,{id:a.id,name:a.name,kind:"asset"});
 }
 function addInternet(){
  nodes.set(internetId,{id:internetId,name:"Internet",kind:"external",icon:"internet"});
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
  if(wan){
   addInternet();
   addEdge(id,internetId,"internet","Accès Internet");
  }
  if(portId)byInterface.set(portId,id);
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
   const mobile=port.type==="cellular"&&a.cellularConfig?.[port.id]?.active&&a.status==="En service";
   const implicit=!!box&&!registry.usesExplicitInternet()&&port.id===box.ports.wanPortId;
   const wan=!!mobile||implicit||wanDomains.has(domainId);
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
 const site=assets.filter(a=>a.routerConfig?.siteVpn);
 const activePairs=new Set(vpnLinks.filter(link=>link.kind==="site à site").map(link=>pairKey(link.sourceId,link.targetId)));
 const tunnels=new Map(),unresolved=[];
 for(const a of site){
  const cfg=a.routerConfig.siteVpn;
  const candidates=site.filter(b=>b!==a&&assemblyInterfaceIp(registry,{
   assetId:b.id,portId:b.routerConfig.siteVpn.wanPortId,
  })?.address===cfg.peerAddress);
  const name=cidr({address:cfg.remoteNetwork,prefix:cfg.remotePrefix});
  if(candidates.length!==1){
   unresolved.push({assetId:a.id,network:name,state:cfg.enabled?"configuré":"désactivé"});
   continue;
  }
  const b=candidates[0],key=pairKey(a.id,b.id),peer=b.routerConfig.siteVpn;
  const state=activePairs.has(key)?"opérationnel":cfg.enabled&&peer.enabled?"configuré":"désactivé";
  tunnels.set(key,{a:a.id,b:b.id,state,kind:"site à site"});
  const attached=nodes.get(byInterface.get(peer.lanPortId));
  if(name&&attached?.name!==name)addNetwork({ip:{address:cfg.remoteNetwork,prefix:cfg.remotePrefix},
   a,portId:a.id+"/remote",role:"Distant déclaré",router:true,source:"distant déclaré"});
 }
 for(const link of vpnLinks)if(link.kind==="nomade"){
  const a=assetById.get(link.sourceId),b=assetById.get(link.targetId);
  if(!a||!b)continue;
  addAsset(a);addAsset(b);
  tunnels.set(pairKey(a.id,b.id),{a:a.id,b:b.id,kind:"nomade",state:link.active?"opérationnel":"interrompu"});
 }
 for(const a of assets)if(a.routerConfig?.remoteVpn){
  const cfg=a.routerConfig.remoteVpn;
  addNetwork({ip:{address:cfg.vpnNetwork,prefix:cfg.vpnPrefix},a,portId:a.id+"/vpn",
   role:cfg.enabled?"VPN nomade":"VPN nomade désactivé",router:true,source:"VPN nomade"});
 }
 for(const tunnel of tunnels.values()){
  addEdge(tunnel.a,tunnel.b,"vpn","VPN "+tunnel.kind+" · "+tunnel.state);
 }
 return {nodes:[...nodes.values()].map(n=>{
  if(n.kind!=="network")return n;
  const {roles,vlans,routers,...rest}=n;
  const role=routers.size>1&&!roles.has("WAN")&&!roles.has("DMZ")?"Transit":[...roles].join(" / ");
  return {...rest,role,vlans:[...vlans].sort((a,b)=>a-b)};
 }),edges:[...edges.values()],unresolved};
}

export function projectIpv4(assembly){
 return assembly.query({type:"archir.ipv4"});
}

const layouts=new WeakMap();

export function renderIpv4(container,{model,svg,drawCard,measure,assetName,scale}){
 const d=container.ownerDocument;
 const {nodes,edges}=model;
 if(!nodes.length){container.textContent="Aucun réseau IPv4 ni équipement de routage à afficher.";return;}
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
  for(const n of drawingNodes)widths.set(n.name,Math.max(widths.get(n.name)??0,measure(n.name)+35,measure(n.profile??"")*.8));
  const geometry=layoutPhysicalPark({nodes:drawingNodes,edges,groups},{measure:name=>widths.get(name)});
  cached={drawingNodes,geometry,byId:new Map(drawingNodes.map(n=>[n.id,n]))};
  layouts.set(model,cached);
 }
 const {drawingNodes,geometry,byId}=cached;
 const graph=svg("svg",{viewBox:"0 0 "+geometry.width+" "+geometry.height,width:geometry.width*scale,height:geometry.height*scale,
  role:"group","aria-label":"Cartographie IPv4 du parc"});
 graph.style.display="block";
 const links=new Map(edges.map(e=>[e.id,e]));
 for(const route of geometry.links){
  const edge=links.get(route.edge.id);
  const path=svg("path",{d:route.path,fill:"none",stroke:edge.kind==="vpn"?"#a855f7":"#7088a0","stroke-width":edge.kind==="vpn"?3:2,
   "data-ipv4-edge":edge.kind});
  if(edge.kind==="vpn")path.setAttribute("stroke-dasharray",edge.label.endsWith("opérationnel")?"9 4":"2 5");
  const title=svg("title");
  title.textContent=edge.label;
  path.append(title);graph.append(path);
 }
 for(const n of drawingNodes)graph.append(drawCard(n,geometry.cards.get(n.id)));
 if(!edges.length&&!model.unresolved.length){container.replaceChildren(graph);return;}
 const notes=d.createElement("details"),title=d.createElement("summary"),list=d.createElement("ul");
 title.textContent=geometry.unrouted?.length?"Relations IPv4 · Tracé incomplet":"Relations IPv4 et état des VPN";
 notes.open=!!geometry.unrouted?.length||edges.some(e=>e.kind==="vpn")||!!model.unresolved.length;
 for(const edge of edges){
  const row=d.createElement("li");
  row.textContent=edge.ends.map(({node})=>byId.get(node).name).join(" ↔ ")+" · "+edge.label;
  list.append(row);
 }
 for(const vpn of model.unresolved){
  const row=d.createElement("li");
  row.textContent=[assetName(vpn.assetId),"VPN site à site "+vpn.state,"Pair indéterminé",vpn.network].filter(Boolean).join(" · ");
  list.append(row);
 }
 notes.append(title,list);
 const legend=d.createElement("div");
 if(edges.some(e=>e.kind==="vpn")){
  legend.className="park-fields";
  legend.style.margin="0";
  for(const [text,pattern] of [["VPN opérationnel","9 4"],["VPN configuré, désactivé ou interrompu","2 5"]]){
   const line=svg("svg",{width:28,height:10,"aria-hidden":"true"});
   line.append(svg("path",{d:"M 1 5 L 27 5",stroke:"#a855f7","stroke-width":3,"stroke-dasharray":pattern}));
   const item=d.createElement("span");
   item.append(line," "+text);
   legend.append(item);
  }
  container.replaceChildren(legend,graph,notes);
 }else container.replaceChildren(graph,notes);
}
