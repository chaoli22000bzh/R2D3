import {byAssetName} from "./asset-name-order.js";
import {projectSemanticZoom,projectActivePark,physicalPath,exploreViaSwitches} from "./archir-core-v1.js";
import {glyphs} from "./archir-icons-v1.js?v=1.0.8";
import {layoutPhysicalPark,internetPlacementMetrics} from "./archir-layout-v1.js?v=1.0.8";
export const ARCHIR_UI_VERSION="1.0.8";
export function mountArchirCore({root,assembly,onOpenAsset,onOpenCable}){
 const d=root.ownerDocument,el=(tag,text)=>{const n=d.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const svg=(tag,attrs={})=>{const n=d.createElementNS("http://www.w3.org/2000/svg",tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));return n;};
 const interactive=n=>["asset","group","internet"].includes(n.kind);
 const search=el("input"),zoom=el("input"),summary=el("p"),canvas=el("div"),detail=el("section"),from=el("select"),to=el("select"),result=el("div");
 search.placeholder="Nom, profil ou lieu";search.style.cssText="width:28ch;flex:1 1 220px;max-width:380px";search.setAttribute("aria-label","Rechercher un équipement");zoom.type="range";zoom.min=50;zoom.max=150;zoom.step=5;zoom.value=100;zoom.style.width="140px";zoom.setAttribute("aria-label","Zoom graphique");
 canvas.style.cssText="overflow:auto;max-height:70vh;border:1px solid #8795a5;border-radius:12px;background:Canvas;color:CanvasText";
 const zoomLabel=el("span","100 %");zoomLabel.style.minWidth="55px";const controls=el("div");controls.className="park-fields";const fit=el("button","Vue complète");fit.type="button";controls.append(search,zoom,zoomLabel,fit);
 // Comparaison expérimentale : uniquement dans le banc de recette.
 const strategyNames=new Map([
  ["auto","Automatique"],["cloud-top","Internet en haut"],["cloud-center","Internet au centre"],
  ["hierarchical","Hiérarchique"],["radial","Radial"],
  ["internet-3","Automatique avec règle Internet ≥ 3"]
 ]);
 const strategySelect=el("select"),strategyLabel=el("label","Stratégie de placement : "),strategyInfo=el("small");
 strategySelect.setAttribute("aria-label","Stratégie de placement");
 for(const [value,name] of strategyNames)strategySelect.append(new Option(name,value));
 strategySelect.value=new URLSearchParams(d.defaultView?.location.search).get("placement")==="internet-3"?"internet-3":"auto";
 strategyLabel.append(strategySelect);
 strategyInfo.setAttribute("aria-live","polite");
 strategyInfo.style.overflowWrap="anywhere";
 controls.append(strategyLabel,strategyInfo);
 const actualNames=new Map([...strategyNames,["tracks","Voies réservées"],["branches","Branches"],["unrouted","Tracé indisponible"]]);
 let internetPeerCount=0;
 function countInternetPeers(model){
  const kinds=new Map(model.nodes.map(node=>[node.id,node.kind])),peers=new Set();
  for(const {ends:[a,b]} of model.edges){
   if(kinds.get(a.node)==="internet"&&kinds.get(b.node)==="asset")peers.add(b.node);
   if(kinds.get(b.node)==="internet"&&kinds.get(a.node)==="asset")peers.add(a.node);
  }
  return peers.size;
 }
 const ruleActive=()=>strategySelect.value==="internet-3"&&internetPeerCount>=3;
 const requestedStrategy=()=>strategySelect.value==="internet-3"?(ruleActive()?"cloud-top":"auto"):strategySelect.value;
 function reportStrategy(geometry,view){
  const actual=geometry.strategy,requested=requestedStrategy();
  const fallback=["tracks","branches","unrouted"].includes(actual);
  const name=actualNames.get(actual)??actual??"Non renseignée";
  let message="Équipements distincts raccordés directement à Internet : "+internetPeerCount+
   " · Stratégie demandée au moteur : "+requested+" · Stratégie utilisée : "+name+(actual?" ("+actual+")":"");
  if(fallback)message+=" · Placement de secours"+(actual==="unrouted"?" : aucun tracé disponible":"");
  if(ruleActive()){
   const {fullWidthTop}=internetPlacementMetrics(view,geometry);
   message+=" · "+(actual!=="unrouted"&&fullWidthTop?"Bandeau intégral en haut obtenu":"Bandeau intégral en haut non obtenu");
  }
  if(strategyInfo.textContent!==message)strategyInfo.textContent=message;
 }
 const verify=el("button","Vérifier la continuité"),via=el("button","Explorer via les switchs");verify.type=via.type="button";from.setAttribute("aria-label","Port de départ");to.setAttribute("aria-label","Port d'arrivée");result.setAttribute("role","status");
 root.replaceChildren(el("h2","ArchirCore "+ARCHIR_UI_VERSION+" • Vue physique • Recette des placements"),controls,summary,canvas,detail,el("h3","Continuité entre ports"),from,to,verify,via,result);
 const logicalButton=el("button","Afficher les VPN"),logical=el("section");
 logicalButton.type="button";logicalButton.setAttribute("aria-expanded","false");
 logical.hidden=true;controls.append(logicalButton);controls.after(logical);
 function drawLogical(){
  if(logical.hidden)return;
  const assets=new Map(assembly.query({type:"asset.list"}).assets.map(a=>[a.id,a.name]));
  const links=assembly.query({type:"network.vpn.links"}).links??[],list=el("ul");
  for(const link of links)list.append(el("li",assets.get(link.sourceId)+" ↔ "+assets.get(link.targetId)+" · VPN "+link.kind));
  logical.replaceChildren(el("h3","Vue logique des VPN"),links.length?list:el("p","Aucun tunnel actif."));
 }
 logicalButton.onclick=()=>{logical.hidden=!logical.hidden;logicalButton.setAttribute("aria-expanded",String(!logical.hidden));drawLogical();};
 let model,selected="",highlight=new Set(),leftPorts=new Set(),rightPorts=new Set(),requested=false,viaSwitches=false,graph=null;
 let automaticZoom=true,fitRequested=false;
 const layouts=new Map();
 function fitZoom(){
  const width=canvas.clientWidth||root.clientWidth||580;
  const height=Math.min(root.ownerDocument.defaultView?.innerHeight*0.7||500,700);
  const largest=Math.max(1,...model.groups.map(group=>group.length));
  const cols=Math.ceil(Math.sqrt(largest));
  const rows=Math.max(Math.ceil(largest/cols),Math.ceil(model.nodes.length/Math.max(cols,2)));
  const target=Math.min(width/(cols*250+2),height/(rows*138+2))*100;
  const preferred=Math.max(60,Math.min(150,Math.floor(target/5)*5));
  if(!fitRequested){zoom.value=String(preferred);return;}
  const levels=[["detail",100,150],["intermediate",75,95],["overview",60,70]];
  for(const [level,min,max] of levels){
   if(preferred<min)continue;
   const view=projectSemanticZoom(model,level);
   const {width:graphWidth,height:graphHeight}=geometryFor(view,level);
   const fits=Math.floor(20*Math.min((width-1)/graphWidth,(height-1)/graphHeight))*5;
   if(fits<min&&level!=="overview")continue;
   zoom.value=String(Math.max(min,Math.min(max,preferred,fits)));
   return;
  }
 }
 const compactGroups=el("section");compactGroups.setAttribute("aria-label","Groupes physiques");canvas.after(compactGroups);
 function zoomLevel(){return search.value.trim()||requested?"detail":Number(zoom.value)>=100?"detail":Number(zoom.value)>=75?"intermediate":"overview";}
 const ruler=d.createElement("canvas").getContext("2d");
 if(ruler)ruler.font="600 16px Arial";
 const measure=name=>ruler?.measureText(name).width??[...name].length*9;
 function showPassive(n){
  detail.replaceChildren();detail.hidden=!n||n.kind==="asset";
  if(detail.hidden)return;
  detail.append(el("h3",n.name),el("p",[n.profile,n.place].filter(Boolean).join(" · ")));
  for(const p of n.ports){
   if(p.displayLabel){
    detail.append(el("p",p.displayLabel));
    continue;
   }
   const edge=[...model.physicalEdges,...model.edges].find(e=>e.ends.some(end=>end.port===p.id)&&e.ends.every(end=>end.node));
   const peer=edge?.ends.find(end=>end.port!==p.id);
   const other=model.allNodes.find(node=>node.id===peer?.node);
   const text=p.label+" · "+(other?other.name+" / "+peer.label:"Libre");
   if(n.kind==="internet"&&p.radio&&peer){
    const button=el("button",text);button.type="button";button.onclick=()=>onOpenAsset?.(peer.node);detail.append(button);
   }else detail.append(el("p",text));
  }
 }
 function choose(n){selected=n.id;showPassive(n);if(n.kind==="asset")onOpenAsset?.(n.id);}

 function geometryFor(view,level){
  const topology=JSON.stringify([
   requestedStrategy(),ruleActive(),
   view.nodes.map(n=>n.id).sort(),
   view.edges.map(e=>[e.id,e.ends.map(p=>[p.node,p.port])]).sort(),
  ]);
  let cached=layouts.get(level);
  const overflows=cached&&view.nodes.some(n=>{
   const rect=cached.geometry.cards.get(n.id);
   return rect&&measure(n.name)+(n.switchLevel!=null?86:66)>rect.width;
  });
  if(cached?.topology!==topology||overflows){
   cached={topology,geometry:layoutPhysicalPark(view,{measure,strategy:requestedStrategy(),preferInternetBand:ruleActive()})};
   layouts.set(level,cached);
  }
  return cached.geometry;
 }

 function draw(){
  compactGroups.replaceChildren();compactGroups.hidden=true;canvas.hidden=false;zoomLabel.textContent=zoom.value+" %";
  const level=zoomLevel();
  zoomLabel.textContent=zoom.value+" % · "+({detail:"Détail",intermediate:"Groupes",overview:"Vue globale"}[level]);
  const view=projectSemanticZoom(model,level);
  const geometry=geometryFor(view,level);
  const {cards,links,width,height,unrouted}=geometry;
  reportStrategy(geometry,view);
  const scale=Number(zoom.value)/100;
  graph=svg("svg",{viewBox:"0 0 "+width+" "+height,width:width*scale,height:height*scale,
   role:"group","aria-label":"Cartographie physique du parc"});
  graph.style.display="block";graph.style.color="CanvasText";
  graph.setAttribute("data-zoom-level",level);const q=search.value.trim().toLocaleLowerCase("fr");
  const allNodes=new Map(model.allNodes.map(n=>[n.id,n]));
  if(model.looseCables.length){
   const section=el("section"),list=el("ul");
   section.append(el("h3","Cordons avec extrémité libre"),list);
   for(const cable of model.looseCables){
    const row=el("li"),label=cable.ends.map(end=>end.node?[allNodes.get(end.node)?.name,end.label].filter(Boolean).join(" / "):"Libre").join(" ↔ ");
    const open=el("button","Ouvrir "+cable.id);open.type="button";open.onclick=()=>onOpenCable?.(cable.id);
    row.append(open,d.createTextNode(" "+label));list.append(row);
   }
   compactGroups.append(section);compactGroups.hidden=false;
  }
  const linkedNodes=new Set(view.edges.flatMap(e=>e.ends.map(end=>end.node)));
  const byId=new Map(view.nodes.map(n=>[n.id,n]));
  const byEdge=new Map(view.edges.map(e=>[e.id,e]));
  if(unrouted?.length){
   const section=el("section"),list=el("ul");
   section.append(el("p","Le calcul n’a pas trouvé de tracés lisibles pour ce parc. Consultez les raccordements ci-dessous."),list);
   for(const edge of unrouted){
    const row=el("li",edge.ends.map(end=>[byId.get(end.node).name,end.label].filter(Boolean).join(" / ")).join(" ↔ "));
    row.append(d.createTextNode(" · "+(edge.kind??edge.medium??"câble")+" · "+(edge.aggregate?edge.count+" liaisons":edge.cableIds.join(", "))));
    if(edge.cableIds.length===1&&onOpenCable){
     const id=edge.cableIds[0],open=el("button","Ouvrir "+id);
     open.type="button";open.onclick=()=>onOpenCable(id);row.append(open);
    }
    list.append(row);
   }
   compactGroups.append(section);compactGroups.hidden=false;
  }
  const groupedLinks=el("ul");
  for(const route of links){
   const e=byEdge.get(route.edge.id),[a,b]=e.ends;
   const active=e.cableIds.some(id=>highlight.has(id));
   const left=e.ends.every(end=>end.port&&leftPorts.has(end.port));
   const right=e.ends.every(end=>end.port&&rightPorts.has(end.port));
   const medium=e.kind??e.medium??"câble";
   const support=({wifi:"Wi-Fi",cellular:"Mobile",internet:"WAN"})[medium]??medium;
   const description=e.aggregate
    ?e.count+" "+(e.count===1?"liaison":"liaisons")+" · "+support+" · "+byId.get(a.node).name+" ↔ "+byId.get(b.node).name
    :[support,...e.cableIds].join(" · ")+" : "+byId.get(a.node).name+" / "+a.label+" ↔ "+byId.get(b.node).name+" / "+b.label;
   const line=svg("path",{d:route.path,stroke:active?"#16a34a":left?"#2563eb":right?"#a855f7":"#7088a0",
    "stroke-width":active||left||right?4:2,fill:"none","data-edge-id":e.id,"data-medium":medium});
   if(e.kind==="wifi"||e.kind==="cellular")line.setAttribute("stroke-dasharray","6 4");
   if(e.aggregate){
    line.setAttribute("data-aggregate-count",e.count);
    groupedLinks.append(el("li",description));
   }
   const title=svg("title");title.textContent=description;line.append(title);graph.append(line);
   if(e.cableIds.length===1&&onOpenCable){
    const hit=svg("path",{d:route.path,stroke:"transparent","stroke-width":10,fill:"none",tabindex:0,role:"button","aria-label":"Ouvrir "+e.cableIds[0]});
    hit.style.cursor="pointer";hit.onclick=()=>onOpenCable(e.cableIds[0]);
    hit.onkeydown=ev=>{if(ev.key==="Enter"||ev.key===" "){ev.preventDefault();onOpenCable(e.cableIds[0]);}};
    graph.append(hit);
   }
  }
  for(const node of view.nodes.filter(n=>n.kind==="group")){
   const section=el("details"),members=el("ul");
   section.append(el("summary",node.name+" · "+node.internalEdges.length+" liaison(s) interne(s)"),members);
   for(const member of node.members)members.append(el("li",member.name));
   compactGroups.append(section);compactGroups.hidden=false;
  }
  if(links.some(link=>link.segments.some(segment=>segment.bridges.length))){
   const explanation="À un croisement, un arc indique qu’une liaison franchit l’autre sans connexion.";
   const description=svg("desc");description.textContent=explanation;graph.prepend(description);
   compactGroups.append(el("p",explanation));compactGroups.hidden=false;
  }
  if(groupedLinks.children.length){
   const section=el("details");section.open=true;section.append(el("summary","Liaisons regroupées ("+groupedLinks.children.length+")"),groupedLinks);
   compactGroups.append(section);compactGroups.hidden=false;
  }
  for(const n of view.nodes){const p=cards.get(n.id),w=p.width,h=p.height,match=!q||[n.name,n.profile,n.place].some(v=>String(v??"").toLocaleLowerCase("fr").includes(q));const g=svg("g",{transform:"translate("+p.x+" "+p.y+")","data-node-id":n.id,...(interactive(n)?{tabindex:0,role:"button"}:{role:"img"}),"aria-label":n.name+" "+n.profile,opacity:match?1:.2});if(interactive(n))g.style.cursor="pointer";
   const linked=linkedNodes.has(n.id), category=n.kind==="asset"?n.icon:n.kind;
   const rect=svg("rect",{width:w,height:h,rx:10,fill:"Canvas",
    stroke:n.id===selected?"#2563eb":linked?"#6885a4":"#9ca3af","stroke-width":n.id===selected?3:1.5});
   g.append(rect);
   const iconWidth=category==="switch"?42:24;
   const start=(w-iconWidth-12-measure(n.name))/2;
   const symbol=svg("g",{transform:"translate("+start+" "+(h/2-12)+")",stroke:"currentColor",
    "stroke-width":1.6,"stroke-linecap":"round","stroke-linejoin":"round",fill:"none","aria-hidden":"true","data-icon":category??"device"});
   symbol.append(svg("path",{d:glyphs[category]??glyphs.device}));
   if(category==="switch"){
    const mark=svg("text",{x:33.5,y:12,fill:"currentColor",stroke:"none","font-family":"Arial",
     "font-size":9,"font-weight":700,"dominant-baseline":"central","text-anchor":"middle","data-switch-level":n.switchLevel});
    mark.textContent=n.switchLevel;symbol.append(mark);
   }
   g.append(symbol);
   const label=svg("text",{x:start+iconWidth+12,y:h/2,fill:"currentColor","font-family":"Arial",
    "font-size":16,"font-weight":600,"dominant-baseline":"central","data-card-name":""});
   label.textContent=n.name;g.append(label);
   const title=svg("title");title.textContent=n.kind==="group"?[...n.members.map(m=>m.name),n.internalEdges.length+" liaison(s) interne(s)"].join("\n"):[n.name,n.profile,n.place,n.status].filter(Boolean).join(" · ");g.append(title);if(n.kind==="asset"||n.kind==="internet"){if(n.kind==="asset")g.setAttribute("data-asset-id",n.id);g.onclick=()=>{choose(n);draw();};g.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();choose(n);draw();}};}if(n.kind==="group"){const expand=()=>{automaticZoom=false;zoom.value=100;draw();const first=Array.from(graph.querySelectorAll("[data-asset-id]")).find(x=>x.getAttribute("data-asset-id")===n.members[0].id);first?.scrollIntoView({block:"nearest",inline:"nearest"});first?.focus();};g.onclick=expand;g.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();expand();}};}graph.append(g);
  }
  canvas.replaceChildren(graph);
 }
 function refresh(){
  drawLogical();model=projectActivePark(assembly);internetPeerCount=countInternetPeers(model);if(automaticZoom)fitZoom();
  highlight.clear();leftPorts.clear();rightPorts.clear();result.textContent="";
  const ports=[...model.allNodes].sort(byAssetName).flatMap(n=>n.ports.filter(p=>!p.radio).map(p=>[
   p.displayLabel??n.name+" / "+p.label,p.id
  ]));
  for(const select of [from,to]){
   const previous=select.value;
   select.replaceChildren(new Option("Choisir un port",""),...ports.map(([label,id])=>new Option(label,id)));
   select.value=previous;
  }
  summary.textContent=model.nodes.filter(n=>n.kind==="asset").length+" équipements • "+model.edges.length+" liaisons physiques";
  showPassive(model.nodes.find(n=>n.id===selected));
  if(requested&&from.value&&to.value)explore();else{requested=false;draw();}
 }
 function clearExploration(){requested=false;highlight.clear();leftPorts.clear();rightPorts.clear();result.textContent="";}
 strategySelect.onchange=()=>{layouts.clear();draw();};
 search.oninput=draw;
 zoom.oninput=()=>{automaticZoom=false;draw();};
 fit.onclick=()=>{automaticZoom=true;fitRequested=true;search.value="";clearExploration();fitZoom();draw();canvas.scrollTo(0,0);};
 function describePoint(p){const node=model.allNodes.find(n=>n.ports.some(port=>port.id===p.portId));return [p.assetName??node?.name,p.portName,node?.place].filter(Boolean).join(" / ");}
 function appendPoints(title,points){const section=el("section");section.append(el("h4",title));const list=el("ol");for(const p of points??[])list.append(el("li",describePoint(p)));if(!list.children.length)section.append(el("p","Aucun port terminal identifié."));else section.append(list);result.append(section);}
 function explore(){
  highlight.clear();leftPorts.clear();rightPorts.clear();
  if(!from.value||!to.value){requested=false;result.textContent="Choisissez deux ports.";draw();return;}
  requested=true;const r=(viaSwitches?exploreViaSwitches:physicalPath)(assembly,from.value,to.value);
  if(!r.success){result.textContent=r.message??"Exploration impossible.";draw();return;}
  result.replaceChildren(el("p",viaSwitches?(r.connected?"Chemin de raccordement trouvé via exploration des switchs.":"Aucun chemin de raccordement trouvé via les switchs."):(r.connected?"Continuité physique établie.":"Aucun chemin physique continu.")));if(viaSwitches)result.append(el("p","Passages conceptuels : ne prouvent ni continuité électrique, ni communication VLAN, STP ou IP."));
  if(r.connected){for(const s of r.segments??[])if(s.kind==="cable")highlight.add(s.id);appendPoints(viaSwitches?"Chemin de raccordement":"Chemin physique",r.path);if(viaSwitches){for(const s of r.segments??[])if(s.kind==="switch"){const n=model.nodes.find(n=>n.id===s.id);result.append(el("p","Passage conceptuel : "+(n?.name??s.id)+" / "+(n?.ports.find(p=>p.id===s.fromPortId)?.label??s.fromPortId)+" → "+(n?.ports.find(p=>p.id===s.toPortId)?.label??s.toPortId)));}}}
  else{
   leftPorts=new Set((r.fromReachable??[]).map(p=>p.portId));rightPorts=new Set((r.toReachable??[]).map(p=>p.portId));
   appendPoints("Depuis le départ (bleu)",r.fromReachable);appendPoints("Derniers ports accessibles depuis le départ",r.fromEnds);
   appendPoints("Depuis l'arrivée (violet)",r.toReachable);appendPoints("Derniers ports accessibles depuis l'arrivée",r.toEnds);
  }
  draw();
 }
 verify.onclick=()=>{viaSwitches=false;explore();};via.onclick=()=>{viaSwitches=true;explore();};
 from.onchange=to.onchange=()=>{clearExploration();draw();};
 const unsub=assembly.subscribe(refresh);refresh();
 const window=root.ownerDocument.defaultView;
 let observedWidth=canvas.clientWidth,observedHeight=window?.innerHeight;
 function resize(){
  const width=canvas.clientWidth,height=window?.innerHeight;
  if(!width||(width===observedWidth&&height===observedHeight))return;
  observedWidth=width;observedHeight=height;
  if(automaticZoom)fitZoom();draw();
 }
 const observer=typeof ResizeObserver==="function"?new ResizeObserver(resize):null;
 observer?.observe(canvas);window?.addEventListener("resize",resize);
 return {destroy(){observer?.disconnect();window?.removeEventListener("resize",resize);unsub();root.replaceChildren();}};
}
