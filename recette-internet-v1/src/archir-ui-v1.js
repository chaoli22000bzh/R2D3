import {byAssetName} from "./asset-name-order.js";
import {physicalEdgePoints,orderPhysicalGroup,projectSemanticZoom,projectActivePark,physicalPath,exploreViaSwitches} from "./archir-core-v1.js";
export const ARCHIR_UI_VERSION="1.0.4";
export function mountArchirCore({root,assembly,onOpenAsset,onOpenCable}){
 const d=root.ownerDocument,el=(tag,text)=>{const n=d.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const svg=(tag,attrs={})=>{const n=d.createElementNS("http://www.w3.org/2000/svg",tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));return n;};
 const interactive=n=>["asset","group","internet"].includes(n.kind);
 const search=el("input"),zoom=el("input"),summary=el("p"),canvas=el("div"),detail=el("section"),from=el("select"),to=el("select"),result=el("div");
 search.placeholder="Nom, profil ou lieu";search.style.cssText="width:28ch;flex:1 1 220px;max-width:380px";search.setAttribute("aria-label","Rechercher un équipement");zoom.type="range";zoom.min=50;zoom.max=150;zoom.step=5;zoom.value=100;zoom.style.width="140px";zoom.setAttribute("aria-label","Zoom graphique");
 canvas.style.cssText="overflow:auto;max-height:70vh;border:1px solid #8795a5;border-radius:12px;background:Canvas;color:CanvasText";
 const zoomLabel=el("span","100 %");zoomLabel.style.minWidth="55px";const controls=el("div");controls.className="park-fields";const fit=el("button","Vue complète");fit.type="button";controls.append(search,zoom,zoomLabel,fit);
 const verify=el("button","Vérifier la continuité"),via=el("button","Explorer via les switchs");verify.type=via.type="button";from.setAttribute("aria-label","Port de départ");to.setAttribute("aria-label","Port d'arrivée");result.setAttribute("role","status");
 root.replaceChildren(el("h2","ArchirCore "+ARCHIR_UI_VERSION+" • Vue physique"),controls,summary,canvas,detail,el("h3","Continuité entre ports"),from,to,verify,via,result);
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
 let automaticZoom=true;
 function fitZoom(){
  const width=canvas.clientWidth||root.clientWidth||580;
  const height=Math.min(root.ownerDocument.defaultView?.innerHeight*0.7||500,700);
  const largest=Math.max(1,...model.groups.map(group=>group.length));
  const cols=Math.ceil(Math.sqrt(largest));
  const rows=Math.max(Math.ceil(largest/cols),Math.ceil(model.nodes.length/Math.max(cols,2)));
  const target=Math.min(width/(cols*250+2),height/(rows*138+2))*100;
  zoom.value=String(Math.max(60,Math.min(150,Math.floor(target/5)*5)));
 }
 const compactGroups=el("section");compactGroups.setAttribute("aria-label","Groupes physiques");canvas.after(compactGroups);
 function zoomLevel(){return search.value.trim()||requested?"detail":Number(zoom.value)>=100?"detail":Number(zoom.value)>=75?"intermediate":"overview";}
 function iconFor(n){const p=n.profile.toLocaleLowerCase("fr");return n.kind==="group"?"group":n.kind==="internet"?"internet":n.kind==="panel"?"panel":n.kind==="outlet"?"outlet":n.switchLevel!==null||p.includes("switch")?"switch":p.includes("box")?"box":p.includes("routeur")?"router":p.includes("wi-fi")||p.includes("wifi")?"wifi":p.includes("serveur")?"server":p.includes("ordinateur")||p.includes("écran")?"computer":p.includes("imprimante")||p.includes("multifonction")?"printer":"device";}
 const glyphs={group:"M2 3H15V13H2ZM9 11H22V21H9Z",internet:"M6 19H19A4 4 0 0 0 19 11A6 6 0 0 0 8 8A5.5 5.5 0 0 0 6 19Z",computer:"M2 3H22V16H2ZM8 21H16M12 16V21",switch:"M2 6H22V18H2ZM5 10H8M10 10H13M15 10H18M5 14H8M10 14H13M15 14H18",box:"M3 10H21V19H3ZM7 10V3M17 10V3M7 15H9M12 15H14M17 15H19",router:"M12 2A10 10 0 1 0 12 22A10 10 0 1 0 12 2M10 10L6 6M6 9V6H9M14 10L18 6M15 6H18V9M10 14L6 18M6 15V18H9M14 14L18 18M15 18H18V15",wifi:"M2 8Q12 -1 22 8M5 12Q12 5 19 12M9 16Q12 13 15 16M12 20H12.1",server:"M3 2H21V10H3ZM3 14H21V22H3ZM6 6H8M6 18H8",panel:"M2 5H22V19H2ZM5 9H8V15H5ZM11 9H14V15H11ZM17 9H20V15H17Z",outlet:"M3 3H21V21H3ZM8 8H16V15H8Z",printer:"M6 8V2H18V8M6 17H2V8H22V17H18M6 14H18V22H6Z",device:"M3 3H21V21H3ZM7 7H17V13H7Z"};
 function showPassive(n){
  detail.replaceChildren();detail.hidden=!n||n.kind==="asset";
  if(detail.hidden)return;
  detail.append(el("h3",n.name),el("p",[n.profile,n.place].filter(Boolean).join(" · ")));
  for(const p of n.ports){
   const edge=model.edges.find(e=>e.ends.some(end=>end.port===p.id));
   const peer=edge?.ends.find(end=>end.node!==n.id);
   const other=model.allNodes.find(node=>node.id===peer?.node);
   const text=p.label+" · "+(other?other.name+" / "+peer.label:"Libre");
   if(n.kind==="internet"&&p.radio&&peer){
    const button=el("button",text);button.type="button";button.onclick=()=>onOpenAsset?.(peer.node);detail.append(button);
   }else detail.append(el("p",text));
  }
 }
 function choose(n){selected=n.id;showPassive(n);if(n.kind==="asset")onOpenAsset?.(n.id);}

 function draw(){
  compactGroups.replaceChildren();compactGroups.hidden=true;canvas.hidden=false;zoomLabel.textContent=zoom.value+" %";
  const level=zoomLevel(),view=projectSemanticZoom(model,level);zoomLabel.textContent=zoom.value+" % · "+({detail:"Détail",intermediate:"Groupes",overview:"Vue globale"}[level]);const positions=new Map(),padding=20,w=212,h=100,gapX=38,gapY=38;
  const scale=Number(zoom.value)/100,available=canvas.clientWidth||root.clientWidth||580;
  // Deux colonnes dès qu'un groupe doit montrer ses liens. Sur un écran étroit,
  // seul le canevas défile horizontalement, les contrôles restent accessibles.
  const minColumns=view.groups.some(group=>group.length>1)?2:1;
  const maxW=Math.max(minColumns*(w+gapX)-gapX+2*padding,Math.floor(available/scale));
  const columns=Math.max(1,Math.floor((maxW-2*padding+gapX)/(w+gapX)));
  let x=0,y=padding,rowHeight=0;
  // Chaque composante occupe un rectangle compact, les isolés partagent une rangée.
  for(const group of view.groups){
   const cols=Math.min(columns,Math.max(1,Math.ceil(Math.sqrt(group.length)))),rows=Math.ceil(group.length/cols);
   if(x+cols>columns){x=0;y+=rowHeight;rowHeight=0;}
   orderPhysicalGroup(group,view.edges,cols,w,h,gapX,gapY).forEach((id,i)=>positions.set(id,{x:padding+(x+i%cols)*(w+gapX),y:y+Math.floor(i/cols)*(h+gapY)}));
   x+=cols;rowHeight=Math.max(rowHeight,rows*(h+gapY));
  }
  const compact=level!=="detail";
  graph=svg("svg",{viewBox:"0 0 "+maxW+" "+Math.max(y+rowHeight,150),width:maxW*scale,role:"group","aria-label":"Cartographie physique du parc"});graph.style.display="block";graph.style.color="CanvasText";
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
  for(const e of view.edges){
   const [a,b]=e.ends,pa=positions.get(a.node),pb=positions.get(b.node);if(!pa&&!pb)continue;
   const p=pa??pb,t=pb&&pa?pb:{x:p.x+w+38,y:p.y+18};const x1=p.x+w/2,y1=p.y+h/2,x2=pa&&pb?t.x+w/2:t.x,y2=pa&&pb?t.y+h/2:t.y;
   const path=pa&&pb?physicalEdgePoints(pa,pb,positions,w,h,gapX,gapY):[[x1,y1],[x2,y2]];
   const active=e.cableIds.some(id=>highlight.has(id)),left=e.ends.every(x=>x.port&&leftPorts.has(x.port)),right=e.ends.every(x=>x.port&&rightPorts.has(x.port)),line=svg("path",{d:pa&&pb&&a.node===b.node?"M "+(p.x+w)+" "+(p.y+20)+" h 32 v 36 h -32":"M "+path.map(p=>p.join(" ")).join(" L "),stroke:active?"#16a34a":left?"#2563eb":right?"#a855f7":pa&&pb?"#7088a0":"#d97706","stroke-width":active||left||right?4:2,fill:"none"});
   if(e.kind==="wifi"||e.kind==="cellular"||(!pa||!pb)&&e.kind!=="internet")line.setAttribute("stroke-dasharray","6 4");line.setAttribute("data-medium",e.kind??e.medium??"wired");if(e.aggregate)line.setAttribute("data-aggregate-count",e.count);const title=svg("title");title.textContent=e.aggregate?e.count+" liaisons "+(e.kind==="wifi"?"Wi-Fi":"filaires"):e.kind==="internet"?"Accès Internet implicite":e.kind==="cellular"?a.label+" / "+b.label:e.kind==="wifi"?"Wi-Fi : "+e.ssid+" ("+e.band+" GHz)":[e.medium,...e.cableIds].filter(Boolean).join(" · ")+" : "+a.label+" / "+b.label;line.append(title);graph.append(line);if(e.cableIds.length===1&&onOpenCable){const hit=svg("path",{d:line.getAttribute("d"),stroke:"transparent","stroke-width":14,fill:"none",tabindex:0,role:"button","aria-label":"Ouvrir "+e.cableIds[0]});hit.style.cursor="pointer";hit.onclick=()=>onOpenCable(e.cableIds[0]);hit.onkeydown=ev=>{if(ev.key==="Enter"||ev.key===" "){ev.preventDefault();onOpenCable(e.cableIds[0]);}};graph.append(hit);}if(e.aggregate||e.kind==="wifi"||e.kind==="internet"){const label=svg("text",{x:(x1+x2)/2,y:(y1+y2)/2-5,"text-anchor":"middle",fill:"currentColor","font-size":11,"pointer-events":"none"});label.textContent=e.aggregate?e.count+" liaison(s)":e.kind==="wifi"?"Wi-Fi":"WAN";graph.append(label);}
  }
  for(const n of view.nodes){const p=positions.get(n.id),match=!q||[n.name,n.profile,n.place].some(v=>String(v??"").toLocaleLowerCase("fr").includes(q));const g=svg("g",{transform:"translate("+p.x+" "+p.y+")",...(interactive(n)?{tabindex:0,role:"button"}:{role:"img"}),"aria-label":n.name+" "+n.profile,opacity:match?1:.2});if(interactive(n))g.style.cursor="pointer";
   const linked=linkedNodes.has(n.id);const category=iconFor(n);const rect=svg("rect",{width:w,height:h,rx:10,fill:"Canvas",stroke:n.id===selected?"#2563eb":linked?"#6885a4":"#9ca3af","stroke-width":n.id===selected?3:1.5});g.append(rect);const symbol=svg("g",{transform:"translate(12 13)",stroke:"currentColor","stroke-width":1.8,"stroke-linecap":"round","stroke-linejoin":"round",fill:"none","aria-hidden":"true"});symbol.append(svg("path",{d:glyphs[category]}));g.append(symbol);if(n.switchLevel!==null){const mark=svg("text",{x:24,y:51,fill:"currentColor","font-size":13,"font-weight":700,"text-anchor":"middle","data-switch-level":n.switchLevel});mark.textContent=n.switchLevel;g.append(mark);}
   for(const [i,t] of (compact?[n.name,n.profile,linked?"Raccordé":"Non raccordé"]:[n.name,n.profile,linked?"Raccordé":"Non raccordé",n.status??""]).entries()){const line=svg("text",{x:45,y:22+i*21,fill:"currentColor","font-size":i===0?16:13,"font-weight":i===0?600:400});line.textContent=t.length>24?t.slice(0,23)+"…":t;g.append(line);}
   const title=svg("title");title.textContent=n.kind==="group"?n.members.map(m=>m.name).join("\n"):[n.name,n.profile,n.place,n.status].filter(Boolean).join(" · ");g.append(title);if(n.kind==="asset"||n.kind==="internet"){if(n.kind==="asset")g.setAttribute("data-asset-id",n.id);g.onclick=()=>{choose(n);draw();};g.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();choose(n);draw();}};}if(n.kind==="group"){const expand=()=>{automaticZoom=false;zoom.value=100;draw();const first=Array.from(graph.querySelectorAll("[data-asset-id]")).find(x=>x.getAttribute("data-asset-id")===n.members[0].id);first?.scrollIntoView({block:"nearest",inline:"nearest"});first?.focus();};g.onclick=expand;g.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();expand();}};}graph.append(g);
  }
  canvas.replaceChildren(graph);
 }
 function refresh(){drawLogical();model=projectActivePark(assembly);if(automaticZoom)fitZoom();highlight.clear();leftPorts.clear();rightPorts.clear();result.textContent="";const old=[from.value,to.value];for(const [i,s] of [from,to].entries()){s.replaceChildren(new Option("Choisir un port",""),...[...model.allNodes].sort(byAssetName).flatMap(n=>n.ports.filter(p=>!p.radio).map(p=>new Option(n.name+" / "+p.label,p.id))));s.value=old[i];}summary.textContent=model.nodes.filter(n=>n.kind==="asset").length+" équipements • "+model.edges.length+" liaisons physiques";const n=model.nodes.find(n=>n.id===selected);showPassive(n);if(requested&&from.value&&to.value)explore();else{requested=false;draw();}}
 function clearExploration(){requested=false;highlight.clear();leftPorts.clear();rightPorts.clear();result.textContent="";}
 search.oninput=draw;
 zoom.oninput=()=>{automaticZoom=false;draw();};
 fit.onclick=()=>{automaticZoom=true;search.value="";clearExploration();fitZoom();draw();canvas.scrollTo(0,0);};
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
 const unsub=assembly.subscribe(refresh);refresh();let observedWidth=canvas.clientWidth;const observer=typeof ResizeObserver==="function"?new ResizeObserver(()=>{const width=canvas.clientWidth;if(model&&width>0&&width!==observedWidth){observedWidth=width;if(automaticZoom)fitZoom();draw();}}):null;observer?.observe(canvas);return {destroy(){observer?.disconnect();unsub();root.replaceChildren();}};
}
