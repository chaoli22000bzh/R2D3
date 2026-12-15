import {byAssetName} from "./asset-name-order.js";
import {projectSemanticZoom,projectActivePark,physicalPath,exploreViaSwitches,switchProfileLevel} from "./archir-core-v1.js";
import {assetIcon,glyphs} from "./archir-icons-v1.js?v=1.0.10";
import {layoutPhysicalPark} from "./archir-layout-v1.js?v=1.0.10";
import {projectGeography,renderGeography} from "./archir-geography-v1.js";
import {projectVlans} from "./archir-ethernet-v1.js";
import {renderVlans} from "./archir-vlan-view-v1.js";
import {projectIpv4,projectVpn,renderIpv4} from "./archir-ipv4-v1.js?v=1.0.15";
import {mountWifiCoverage} from "./wifi-radio-ui-v29.js";
export const ARCHIR_UI_VERSION="1.0.15";
export function mountArchirCore({root,assembly,onOpenAsset,onOpenCable,radio=null}){
 const d=root.ownerDocument,el=(tag,text)=>{const n=d.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const svg=(tag,attrs={})=>{const n=d.createElementNS("http://www.w3.org/2000/svg",tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));return n;};
 const interactive=n=>["asset","group","internet"].includes(n.kind);
 const search=el("input"),zoom=el("input"),summary=el("p"),canvas=el("div"),detail=el("section"),from=el("select"),to=el("select"),result=el("div");
 search.placeholder="Nom, profil ou lieu";search.style.cssText="width:28ch;flex:1 1 220px;max-width:380px";search.setAttribute("aria-label","Rechercher un équipement");zoom.type="range";zoom.min=50;zoom.max=150;zoom.step=1;zoom.value=100;zoom.style.width="140px";zoom.setAttribute("aria-label","Zoom graphique");
 canvas.style.cssText="overflow:auto;max-height:70vh;border:1px solid #8795a5;border-radius:12px;background:Canvas;color:CanvasText";
 const zoomLabel=el("span","100 %");zoomLabel.style.minWidth="55px";const controls=el("div");controls.className="park-fields";const fit=el("button","Vue complète");fit.type="button";controls.append(search,zoom,zoomLabel,fit);
 const verify=el("button","Vérifier la continuité"),via=el("button","Explorer via les switchs");verify.type=via.type="button";from.setAttribute("aria-label","Port de départ");to.setAttribute("aria-label","Port d'arrivée");result.setAttribute("role","status");
 const heading=el("h2"),navigation=el("nav"),physicalTools=el("section");
 navigation.className="park-fields archir-navigation";
 navigation.setAttribute("aria-label","Vues ArchirCore");
 physicalTools.append(el("h3","Continuité entre ports"),from,to,verify,via,result);
 const filters=el("select");
 filters.setAttribute("aria-label","Filtrer les VLAN");
 controls.append(filters);
 const alternate=el("div"),physicalContent=el("div");
 const closedPlaces=new Set();
 physicalContent.style.cssText="display:flow-root;width:max-content";
 alternate.className="archir-alternate";
 const css=el("style",`
  nav.park-fields.archir-navigation { display:flex; flex-wrap:wrap; align-items:center; gap:.45rem .65rem; margin-bottom:12px; }
  nav.park-fields.archir-navigation button { margin:0; width:auto; flex:0 0 auto; padding-inline:.85rem; }
  .archir-navigation button[aria-pressed=true] { border-color: #527eab; box-shadow: inset 0 -3px #527eab; }
  .archir-alternate { display: flow-root; box-sizing: border-box; padding: 12px; }
  .archir-geography .archir-zone > summary { cursor: pointer; font-weight: 600; margin-bottom: 6px; }
  .archir-zones { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(100%, 290px),1fr));
   align-items: start; gap: 12px; }
  .archir-vlan-links { padding: 0; list-style: none; display: grid; gap: .55rem; }
  .archir-vlan-link { display: grid; grid-template-columns: minmax(0,1fr) minmax(3.5rem,auto) minmax(0,1fr); align-items: center; gap: .4rem; }
  .archir-vlan-link > :last-child { text-align: end; }
  .archir-vlan-link small { display: block; }
  .archir-vlan-line { text-align: center; color: CanvasText; }
  .archir-vlan-line::before { content: ""; display: block; border-top: 2px solid #527eab; }
  .archir-vlan-line[data-trunk]::before { border-top: 4px double #527eab; }
  .archir-vlan-line[data-blocked]::before { border-top: 2px dashed #b65b35; }
  .archir-zones > details { grid-column: 1 / -1; }
  .archir-geography > .archir-zone { grid-column: auto; }
  .archir-zone { min-width: 0; margin: 0; border: 1px solid #8795a5; border-radius: 10px; padding: 10px; overflow-wrap: anywhere; }
  .archir-zone > header { font-weight: 600; margin-bottom: 6px; }
  .archir-zone > .archir-zone { margin-top: 8px; border-inline-start-width: 3px; }
  .archir-cards { display: flex; flex-wrap: wrap; gap: 5px; }
  .archir-cards button { display: inline-flex; align-items: center; gap: 6px; max-width: 100%; text-align: start; white-space: normal; }
  .archir-cards svg { flex: none; }
  .archir-vlan-tag { display: inline-block; border-radius: 8px; padding: 1px 5px; margin-inline: 1px;
   border: 1px solid hsl(var(--archir-hue) 65% 48%); background: color-mix(in srgb,hsl(var(--archir-hue) 68% 52%) 24%,Canvas); color: CanvasText; }
  .archir-alternate :is(ul,summary) { overflow-wrap: anywhere; }
  .archir-vpn-details { list-style:none; padding:0; display:grid; gap:.65rem; }
  .archir-vpn-details > li { padding:.65rem; border:1px solid #8795a5; border-radius:8px; }
  .archir-vpn-details details { margin-top:.4rem; font-size:.9em; }
  .archir-vpn-details details div { margin:.4rem 0; }
  .archir-vpn-geography{margin-top:12px}.archir-vpn-relation{display:grid;grid-template-columns:minmax(0,1fr) minmax(70px,1fr) minmax(0,1fr);align-items:center;gap:.45rem;margin:.75rem 0}.archir-vpn-relation>div{min-width:0}.archir-vpn-relation small{display:block;color:CanvasText;opacity:.8}.archir-vpn-relation>div:last-child{text-align:right}.archir-vpn-line{display:block;border-top:3px dashed #9560d2;padding-top:.25rem;font-size:.8rem;text-align:center;overflow-wrap:anywhere}.archir-vpn-relation[data-vpn-state=inactive] .archir-vpn-line{border-top-style:dotted}.archir-vpn-relation button{max-width:100%;white-space:normal;overflow-wrap:anywhere}
 `);
 const radioSurface=el("section");radioSurface.hidden=true;
 root.replaceChildren(css,heading,navigation,controls,summary,canvas,detail,physicalTools,radioSurface);
 const titles={physical:"Physique",geography:"Géographique",vlan:"VLAN",ipv4:"IPv4",vpn:"VPN",...(radio?{wifi:"Couverture Wi-Fi"}:{})};
 let radioView=null;
 let active="physical",alternateModel,assetCatalog=new Map();
 const buttons=new Map();
 for(const [key,title] of Object.entries(titles)){
  const button=el("button",title);
  button.type="button";
  button.onclick=()=>{
   if(active===key)return;
   canvas.after(compactGroups);
   active=key;
   fitRequested=false;
   automaticZoom=true;
   refresh();
   canvas.scrollTo(0,0);
  };
  navigation.append(button);
  buttons.set(key,button);
 }
 let model,selected="",highlight=new Set(),leftPorts=new Set(),rightPorts=new Set(),requested=false,viaSwitches=false,graph=null;
 let automaticZoom=true,fitRequested=false;
 const layouts=new Map();
 function preferredZoom(){
  if(active!=="physical"){zoom.value="100";return;}
  const width=canvas.clientWidth||root.clientWidth||580;
  const height=Math.min(root.ownerDocument.defaultView?.innerHeight*0.7||500,700);
  const largest=Math.max(1,...model.groups.map(group=>group.length));
  const cols=Math.ceil(Math.sqrt(largest));
  const rows=Math.max(Math.ceil(largest/cols),Math.ceil(model.nodes.length/Math.max(cols,2)));
  const target=Math.min(width/(cols*250+2),height/(rows*138+2))*100;
  zoom.value=String(Math.max(60,Math.min(150,Math.floor(target/5)*5)));
 }
 function fitContent(content,{reflow=false}={}){
  const minimum=Number(zoom.min),maximum=Number(zoom.max);
  const applyScale=value=>{content.style.zoom=String(value/100);};
  const fits=value=>{
   applyScale(value);
   return canvas.scrollWidth<=canvas.clientWidth&&canvas.scrollHeight<=canvas.clientHeight;
  };
  let best=minimum;
  if(reflow){
   // Une colonne de plus peut déplacer les cartes et changer la hauteur d’une rangée.
   for(let candidate=maximum;candidate>minimum;candidate--){
    if(fits(candidate)){best=candidate;break;}
   }
  }else{
   // Les schémas SVG et leurs légendes gardent les mêmes dimensions intrinsèques.
   let high=maximum;
   while(best<high){
    const candidate=Math.ceil((best+high)/2);
    if(fits(candidate))best=candidate;
    else high=candidate-1;
   }
  }
  zoom.value=String(best);
  applyScale(best);
  canvas.scrollTo(0,0);
 }
 const compactGroups=el("section");compactGroups.setAttribute("aria-label","Groupes physiques");canvas.after(compactGroups);
 function zoomLevel(){return active==="physical"&&(fitRequested||search.value.trim()||requested)?"detail":Number(zoom.value)>=100?"detail":Number(zoom.value)>=75?"intermediate":"overview";}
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
   view.nodes.map(n=>[n.id,n.placeId]).sort(),
   view.edges.map(e=>[e.id,e.ends.map(p=>[p.node,p.port])]).sort(),
  ]);
  let cached=layouts.get(level);
  const overflows=cached&&view.nodes.some(n=>{
   const rect=cached.geometry.cards.get(n.id);
   return rect&&measure(n.name)+(n.switchLevel!=null?86:66)>rect.width;
  });
  if(cached?.topology!==topology||overflows){
   cached={topology,geometry:layoutPhysicalPark(view,{measure})};
   layouts.set(level,cached);
  }
  return cached.geometry;
 }

 function icon(category,level,attributes={}){
  const symbol=svg("g",{...attributes,stroke:"currentColor","stroke-width":1.6,"stroke-linecap":"round",
   "stroke-linejoin":"round",fill:"none","aria-hidden":"true","data-icon":category??"device"});
  symbol.append(svg("path",{d:glyphs[category]??glyphs.device}));
  if(category==="switch"){
   const mark=svg("text",{x:33.5,y:12,fill:"currentColor",stroke:"none","font-family":"Arial",
    "font-size":9,"font-weight":700,"dominant-baseline":"central","text-anchor":"middle","data-switch-level":level});
   mark.textContent=level;
   symbol.append(mark);
  }
  return symbol;
 }
 const assetName=id=>assetCatalog.get(id)?.name??id;
 function assetCard(id){
  const asset=assetCatalog.get(id);
  const card=el("button");
  card.type="button";
  card.dataset.assetId=id;
  const symbol=svg("svg",{width:asset?.icon==="switch"?44:24,height:24,"aria-hidden":"true"});
  symbol.append(icon(asset?.icon,asset?.switchLevel));
  card.append(symbol,el("span",assetName(id)));
  card.onclick=()=>onOpenAsset?.(id);
  return card;
 }
 function drawLogicalCard(n,rect){
  const asset=assetCatalog.get(n.id),profile=n.kind==="network"?n.profile:"";
  const g=svg("g",{transform:"translate("+rect.x+" "+rect.y+")","data-node-id":n.id,
   "data-ipv4-node":n.kind,...(asset?{tabindex:0,role:"button","data-asset-id":n.id}:{role:"img"}),
   "aria-label":[n.name,profile].filter(Boolean).join(" · ")});
  const border=n.kind==="network"?"#527eab":"#8795a5";
  g.append(svg("rect",{width:rect.width,height:rect.height,rx:10,fill:"Canvas",stroke:border,"stroke-width":1.5}));
  if(asset||n.icon){
   g.append(icon(asset?.icon??n.icon,asset?.switchLevel,{transform:"translate(10 "+(rect.height/2-12)+")"}));
  }
  const label=svg("text",{x:rect.width/2+(asset||n.icon?12:0),y:profile?rect.height/2-8:rect.height/2,
   "text-anchor":"middle","dominant-baseline":"central",fill:"CanvasText","font-size":16,"font-weight":600,
   "data-card-name":""});
  label.textContent=n.name;
  g.append(label);
  if(profile){
   const note=svg("text",{x:rect.width/2,y:rect.height/2+12,"text-anchor":"middle",fill:"CanvasText","font-size":12});
   note.textContent=profile;
   g.append(note);
  }
  if(asset){
   g.style.cursor="pointer";
   g.onclick=()=>onOpenAsset?.(n.id);
   g.onkeydown=event=>{
    if(event.key==="Enter"||event.key===" "){event.preventDefault();g.onclick();}
   };
  }
  return g;
 }
 function drawAlternate(){
  const scale=Number(zoom.value)/100;
  const options={model:alternateModel,assetCard,assetName};
  const graphical=active==="ipv4"||active==="vpn";
  alternate.style.width=fitRequested&&graphical?"max-content":"";
  alternate.style.zoom=fitRequested||graphical?"":String(scale);
  if(active==="geography")renderGeography(alternate,{...options,closedPlaces});
  else if(active==="vlan")renderVlans(alternate,{...options,filter:filters.value});
  else renderIpv4(alternate,{...options,svg,drawCard:drawLogicalCard,measure,scale:fitRequested?1:scale,vpnOnly:active==="vpn"});
  if(canvas.firstChild!==alternate)canvas.replaceChildren(alternate);
  if(fitRequested)fitContent(alternate,{reflow:!graphical});
  zoomLabel.textContent=zoom.value+" %";
 }
 function draw(){
  compactGroups.replaceChildren();compactGroups.hidden=true;canvas.hidden=false;
  if(active==="wifi"){canvas.hidden=true;return;}
  if(active!=="physical"){drawAlternate();return;}
  const level=zoomLevel();
  zoomLabel.textContent=zoom.value+" % · "+({detail:"Détail",intermediate:"Groupes",overview:"Vue globale"}[level]);
  const view=projectSemanticZoom(model,level);
  const {cards,links,width,height,unrouted,internetBar,internetPlacementWarning}=geometryFor(view,level);
  const scale=fitRequested?1:Number(zoom.value)/100;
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
  if(internetPlacementWarning){
   compactGroups.append(el("p","La barre Internet n’a pas pu être placée en conservant des tracés lisibles."));
   compactGroups.hidden=false;
  }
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
    // Le tracé horizontal/vertical seul a une boîte SVG d'aire nulle.
    // Une cible transparente au milieu du plus long segment fournit aussi
    // un point de focus utilisable, sans changer le dessin de la liaison.
    const hit=svg("g",{tabindex:0,role:"button","aria-label":"Ouvrir "+e.cableIds[0]});
    const stroke=svg("path",{d:route.path,stroke:"transparent","stroke-width":12,fill:"none","pointer-events":"stroke"});
    let longest=-1,center=route.points[0];
    for(let i=1;i<route.points.length;i++){const [x,y]=route.points[i-1],[u,v]=route.points[i],length=Math.hypot(u-x,v-y);if(length>longest){longest=length;center=[(x+u)/2,(y+v)/2];}}
    const focusTarget=svg("circle",{cx:center[0],cy:center[1],r:6,fill:"transparent",stroke:"transparent","pointer-events":"all"});
    hit.append(stroke,focusTarget);hit.style.cursor="pointer";hit.onclick=()=>onOpenCable(e.cableIds[0]);
    hit.onfocus=()=>focusTarget.setAttribute("stroke","currentColor");hit.onblur=()=>focusTarget.setAttribute("stroke","transparent");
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
   if(n.id===internetBar)g.setAttribute("data-internet-bar","");
   g.append(rect);
   const iconWidth=category==="switch"?42:24;
   const start=(w-iconWidth-12-measure(n.name))/2;
   g.append(icon(category,n.switchLevel,{transform:"translate("+start+" "+(h/2-12)+")"}));
   const label=svg("text",{x:start+iconWidth+12,y:h/2,fill:"currentColor","font-family":"Arial",
    "font-size":16,"font-weight":600,"dominant-baseline":"central","data-card-name":""});
   label.textContent=n.name;g.append(label);
   const title=svg("title");title.textContent=n.kind==="group"?[...n.members.map(m=>m.name),n.internalEdges.length+" liaison(s) interne(s)"].join("\n"):[n.name,n.profile,n.place,n.status].filter(Boolean).join(" · ");g.append(title);if(n.kind==="asset"||n.kind==="internet"){if(n.kind==="asset")g.setAttribute("data-asset-id",n.id);g.onclick=()=>{choose(n);draw();};g.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();choose(n);draw();}};}if(n.kind==="group"){const expand=()=>{automaticZoom=false;zoom.value=100;draw();const first=Array.from(graph.querySelectorAll("[data-asset-id]")).find(x=>x.getAttribute("data-asset-id")===n.members[0].id);first?.scrollIntoView({block:"nearest",inline:"nearest"});first?.focus();};g.onclick=expand;g.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();expand();}};}graph.append(g);
  }
  if(fitRequested){
   physicalContent.replaceChildren(graph,compactGroups);
   canvas.replaceChildren(physicalContent);
   fitContent(physicalContent);
   zoomLabel.textContent=zoom.value+" % · Détail";
  }else{
   canvas.after(compactGroups);
   canvas.replaceChildren(graph);
  }
 }
 function refresh(){
  const physical=active==="physical";
  const wifi=active==="wifi";
  controls.hidden=wifi;controls.style.display=wifi?"none":"";radioSurface.hidden=!wifi;
  if(!wifi&&radioView){radioView.destroy();radioView=null;}
  if(wifi){
   heading.textContent="ArchirCore "+ARCHIR_UI_VERSION+" • Couverture Wi-Fi";
   for(const [key,button] of buttons)button.setAttribute("aria-pressed",String(key===active));
   canvas.hidden=summary.hidden=detail.hidden=physicalTools.hidden=compactGroups.hidden=true;
   if(!radioView)radioView=mountWifiCoverage({root:radioSurface,assembly,radio});
   return;
  }
  canvas.hidden=false;
  heading.textContent="ArchirCore "+ARCHIR_UI_VERSION+" • Vue "+titles[active].toLocaleLowerCase("fr");
  if(active==="ipv4"||active==="vlan"||active==="vpn")heading.textContent="ArchirCore "+ARCHIR_UI_VERSION+" • Vue "+titles[active];
  for(const [key,button] of buttons)button.setAttribute("aria-pressed",String(key===active));
  search.hidden=physicalTools.hidden=summary.hidden=!physical;
  filters.hidden=active!=="vlan";
  zoom.min=1;
  if(!physical){
   const {profiles}=assembly.getSnapshot().registry;
   const byProfile=new Map(profiles.map(profile=>[profile.id,profile]));
   assetCatalog=new Map(assembly.query({type:"asset.list"}).assets.map(a=>[a.id,
    {...a,icon:assetIcon(a,byProfile.get(a.profileId)),switchLevel:switchProfileLevel(a)}]));
   detail.hidden=true;
   alternateModel=({geography:projectGeography,vlan:projectVlans,ipv4:projectIpv4,vpn:projectVpn})[active](assembly);
   if(active==="vlan"){
    const value=filters.value;
    filters.replaceChildren(new Option("Tous les VLAN",""),...alternateModel.numbers.map(n=>new Option("VLAN "+n,n)));
    filters.value=alternateModel.numbers.includes(Number(value))?value:"";
   }
   if(automaticZoom&&!fitRequested)preferredZoom();
   draw();
   return;
  }
  model=projectActivePark(assembly);if(automaticZoom&&!fitRequested)preferredZoom();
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
 search.oninput=()=>{fitRequested=false;draw();};
 filters.onchange=draw;
 zoom.oninput=()=>{automaticZoom=false;fitRequested=false;draw();};
 let pan;
 canvas.addEventListener("pointerdown",event=>{
  if(active==="geography"||event.pointerType!=="mouse"||event.button!==0||
   event.target.closest("button,a,summary,[data-node-id],[data-ipv4-node],[data-edge-id],[data-ipv4-edge]"))return;
  if(event.target!==canvas&&!event.target.matches("svg")&&event.target!==physicalContent)return;
  pan={id:event.pointerId,x:event.clientX,y:event.clientY,left:canvas.scrollLeft,top:canvas.scrollTop,dragging:false};
  canvas.setPointerCapture(pan.id);
 });
 canvas.addEventListener("pointermove",event=>{
  if(pan?.id!==event.pointerId)return;
  if(!event.buttons){pan=undefined;return;}
  const dx=event.clientX-pan.x,dy=event.clientY-pan.y;
  if(!pan.dragging){
   if(Math.hypot(dx,dy)<5)return;
   pan.dragging=true;
   canvas.style.cursor="grabbing";
  }
  canvas.scrollTo(pan.left-dx,pan.top-dy);
 });
 for(const type of ["pointerup","pointercancel","lostpointercapture"])canvas.addEventListener(type,event=>{
  if(pan?.id!==event.pointerId)return;
  pan=undefined;
  canvas.style.cursor="";
 });
 let wheelDelta=0;
 canvas.addEventListener("wheel",event=>{
  if(event.ctrlKey||event.metaKey||!event.deltaY)return;
  event.preventDefault();
  wheelDelta+=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?canvas.clientHeight:1);
  if(Math.abs(wheelDelta)<30)return;
  const previous=Number(zoom.value);
  const next=Math.max(Number(zoom.min),Math.min(Number(zoom.max),previous-Math.sign(wheelDelta)*5));
  wheelDelta=0;
  if(next===previous)return;
  const bounds=canvas.getBoundingClientRect();
  const x=event.clientX-bounds.left,y=event.clientY-bounds.top;
  const scale=next/previous;
  const left=(canvas.scrollLeft+x)*scale-x,top=(canvas.scrollTop+y)*scale-y;
  automaticZoom=false;
  fitRequested=false;
  zoom.value=String(next);
  draw();
  canvas.scrollTo(left,top);
 },{passive:false});
 fit.onclick=()=>{
  automaticZoom=true;fitRequested=true;search.value="";clearExploration();
  if(active==="geography")closedPlaces.clear();
  if(active==="vlan")filters.value="";
  draw();
 };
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
 let observedWidth=canvas.offsetWidth,observedHeight=window?.innerHeight;
 function resize(){
  if(active==="wifi")return;
  const width=canvas.offsetWidth,height=window?.innerHeight;
  if(!width||(width===observedWidth&&height===observedHeight))return;
  observedWidth=width;observedHeight=height;
  if(automaticZoom&&!fitRequested)preferredZoom();draw();
 }
 const observer=typeof ResizeObserver==="function"?new ResizeObserver(resize):null;
 observer?.observe(canvas);window?.addEventListener("resize",resize);
 return {destroy(){radioView?.destroy();observer?.disconnect();window?.removeEventListener("resize",resize);unsub();root.replaceChildren();}};
}
