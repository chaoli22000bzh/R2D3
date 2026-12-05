import {projectPhysicalPark,physicalPath,exploreViaSwitches} from "./archir-core-v1.js";
export function mountArchirCore({root,assembly,onOpenAsset,assetActions=[]}){
 const d=root.ownerDocument,el=(tag,text)=>{const n=d.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const svg=(tag,attrs={})=>{const n=d.createElementNS("http://www.w3.org/2000/svg",tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));return n;};
 const search=el("input"),zoom=el("input"),summary=el("p"),canvas=el("div"),detail=el("section"),from=el("select"),to=el("select"),result=el("div");
 search.placeholder="Nom, profil ou lieu";search.setAttribute("aria-label","Rechercher un équipement");zoom.type="range";zoom.min=50;zoom.max=150;zoom.value=100;zoom.setAttribute("aria-label","Zoom graphique");
 canvas.style.cssText="overflow:auto;max-height:70vh;border:1px solid #8795a5;border-radius:12px;background:Canvas;color:CanvasText";
 const controls=el("div");controls.className="park-fields";const fit=el("button","Vue complète");fit.type="button";controls.append(search,zoom,fit);
 const verify=el("button","Vérifier la continuité"),via=el("button","Explorer via les switchs");verify.type=via.type="button";from.setAttribute("aria-label","Port de départ");to.setAttribute("aria-label","Port d'arrivée");result.setAttribute("role","status");
 root.replaceChildren(el("h2","ArchirCore • Vue physique"),controls,summary,canvas,detail,el("h3","Continuité entre ports"),from,to,verify,via,result);
 let model,selected="",highlight=new Set(),leftPorts=new Set(),rightPorts=new Set(),requested=false,viaSwitches=false,baseWidth=1,graph=null;
 const compactGroups=el("section");compactGroups.setAttribute("aria-label","Groupes physiques");canvas.after(compactGroups);
 function zoomGroups(){return Number(zoom.value)<75&&!search.value.trim()&&!highlight.size&&!requested;}
 function choose(n){selected=n.id;detail.replaceChildren(el("h3",n.name),el("p",[n.profile,n.place,n.status].filter(Boolean).join(" · ")));if(n.kind==="asset"&&onOpenAsset){const b=el("button","Ouvrir la fiche");b.type="button";b.onclick=()=>onOpenAsset(n.id);detail.append(b);const snapshot=assembly.getSnapshot().registry;const asset=snapshot.assets.find(a=>a.id===n.id);if(asset)for(const action of assetActions.filter(a=>a.available(asset,snapshot))){const button=el("button",action.label);button.type="button";button.onclick=()=>action.open(n.id);detail.append(button);}}for(const p of n.ports){const row=el("p",p.label+" : "+(model.edges.some(e=>e.ends.some(x=>x.port===p.id))?"raccordé":"libre"));detail.append(row);}}
 function draw(){
  compactGroups.replaceChildren();compactGroups.hidden=!zoomGroups();canvas.hidden=zoomGroups();
  if(zoomGroups()){
   const byId=new Map(model.nodes.map(n=>[n.id,n]));
   model.groups.forEach((group,i)=>{const b=el("button",group.length===1?"Équipement isolé ou sans liaison complète : "+byId.get(group[0]).name:"Groupe "+(i+1)+" : "+group.length+" éléments");b.type="button";b.onclick=()=>{zoom.value=100;choose(byId.get(group[0]));draw();};const section=el("section");section.append(b,el("p",group.map(id=>byId.get(id).name).join(", ")));compactGroups.append(section);});
  }
  const nodes=new Map(model.nodes.map(n=>[n.id,n])),positions=new Map(),padding=28,w=168,h=76,gapX=75,gapY=80;
  let y=padding,maxW=580;
  for(const group of model.groups){
   const columns=Math.min(4,Math.max(1,Math.ceil(Math.sqrt(group.length))));
   group.forEach((id,i)=>positions.set(id,{x:padding+(i%columns)*(w+gapX),y:y+Math.floor(i/columns)*(h+gapY)}));
   maxW=Math.max(maxW,padding*2+columns*(w+gapX));y+=Math.ceil(group.length/columns)*(h+gapY)+28;
  }
  baseWidth=maxW;graph=svg("svg",{viewBox:"0 0 "+maxW+" "+Math.max(y,150),width:maxW*Number(zoom.value)/100,role:"group","aria-label":"Cartographie physique du parc"});graph.style.display="block";graph.style.color="CanvasText";
  const q=search.value.trim().toLocaleLowerCase("fr");
  const free=model.edges.filter(e=>e.ends.every(x=>!x.node));
  if(free.length){const section=el("section");section.append(el("h3","Cordons sans raccordement"),...free.map(e=>el("p",e.id+" : deux extrémités libres")));compactGroups.append(section);compactGroups.hidden=false;}
  for(const e of model.edges){
   const [a,b]=e.ends,pa=positions.get(a.node),pb=positions.get(b.node);if(!pa&&!pb)continue;
   const p=pa??pb,t=pb&&pa?pb:{x:p.x+w+38,y:p.y+18};const x1=p.x+w/2,y1=p.y+h/2,x2=pa&&pb?t.x+w/2:t.x,y2=pa&&pb?t.y+h/2:t.y;
   const active=highlight.has(e.id),left=e.ends.every(x=>x.port&&leftPorts.has(x.port)),right=e.ends.every(x=>x.port&&rightPorts.has(x.port)),line=svg("path",{d:pa&&pb&&a.node===b.node?"M "+(p.x+w)+" "+(p.y+20)+" h 32 v 36 h -32":"M "+x1+" "+y1+" L "+x2+" "+y2,stroke:active?"#16a34a":left?"#2563eb":right?"#a855f7":pa&&pb?"#7088a0":"#d97706","stroke-width":active||left||right?4:2,fill:"none"});
   if(!pa||!pb)line.setAttribute("stroke-dasharray","6 4");const title=svg("title");title.textContent=e.id+" : "+a.label+" / "+b.label;line.append(title);graph.append(line);
  }
  for(const n of model.nodes){const p=positions.get(n.id),match=!q||[n.name,n.profile,n.place].some(v=>String(v??"").toLocaleLowerCase("fr").includes(q));const g=svg("g",{transform:"translate("+p.x+" "+p.y+")",tabindex:0,role:"button","aria-label":n.name+" "+n.profile,opacity:match?1:.2});g.style.cursor="pointer";
   const linked=model.edges.some(e=>e.ends.some(x=>x.node===n.id));const rect=svg("rect",{width:w,height:h,rx:10,fill:"Canvas",stroke:n.id===selected?"#2563eb":linked?"#6885a4":"#9ca3af","stroke-width":n.id===selected?3:1.5});g.append(rect);
   for(const [i,t] of [n.name,n.profile,linked?"Raccordé":"Sans cordon",n.status??""].entries()){const line=svg("text",{x:12,y:17+i*17,fill:"currentColor","font-size":i===0?13:11,"font-weight":i===0?600:400});line.textContent=t.length>23?t.slice(0,22)+"…":t;g.append(line);}
   const title=svg("title");title.textContent=[n.name,n.profile,n.place,n.status].filter(Boolean).join(" · ");g.append(title);g.onclick=()=>{choose(n);draw();};g.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();choose(n);draw();}};graph.append(g);
  }
  canvas.replaceChildren(graph);
 }
 function refresh(){model=projectPhysicalPark(assembly);highlight.clear();leftPorts.clear();rightPorts.clear();result.textContent="";const old=[from.value,to.value];for(const [i,s] of [from,to].entries()){s.replaceChildren(new Option("Choisir un port",""),...model.nodes.flatMap(n=>n.ports.map(p=>new Option(n.name+" / "+p.label,p.id))));s.value=old[i];}summary.textContent=model.nodes.length+" éléments • "+model.edges.filter(e=>e.ends.every(x=>x.node)).length+" câbles raccordés • "+model.edges.filter(e=>!e.ends.every(x=>x.node)).length+" câbles incomplets ou libres";const n=model.nodes.find(n=>n.id===selected);if(n)choose(n);else detail.replaceChildren();if(requested&&from.value&&to.value)explore();else{requested=false;draw();}}
 search.oninput=draw;zoom.oninput=draw;fit.onclick=()=>{zoom.value=100;search.value="";draw();canvas.scrollTo(0,0);};
 function describePoint(p){const node=model.nodes.find(n=>n.ports.some(port=>port.id===p.portId));return [p.assetName??node?.name,p.portName,node?.place].filter(Boolean).join(" / ");}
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
 from.onchange=to.onchange=()=>{requested=false;highlight.clear();leftPorts.clear();rightPorts.clear();result.textContent="";draw();};
 const unsub=assembly.subscribe(refresh);refresh();return {destroy(){unsub();root.replaceChildren();}};
}
