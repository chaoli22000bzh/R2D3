import {smbPath} from "./canon-scan.js";
const icons = {
  "monitor": "M2 4H22V18H2ZM8 21H16M12 18V21M6 8H10V11H6ZM14 8H18M14 11H18",
  "print": "M6 9V3H18V9M6 17H2V9H22V17H18M6 14H18V21H6ZM18 12H19",
  "hand": "M7 13V6a1.5 1.5 0 0 1 3 0v5V3a1.5 1.5 0 0 1 3 0v8V5a1.5 1.5 0 0 1 3 0v7V8a1.5 1.5 0 0 1 3 0v8q0 6-6 6h-1q-3 0-5-3l-5-7q1-3 5 1Z",
  "time": "M3 11a9 9 0 1 1 2 7M3 5V11H9M12 7V12L15 14",
  "network": "M9 2H15V8H9ZM12 8V12M4 16V12H20V16M1 16H7V22H1ZM17 16H23V22H17Z",
  "tray": "M2 14L6 4H18L22 14V20H2ZM2 14H8L10 17H14L16 14H22M9 8H15M8 11H16",
  "paper": "M5 2H15L20 7V22H5ZM14 2V8H20M8 12H16M8 16H15",
  "usb": "M7 8H17V18A5 5 0 0 1 7 18ZM9 8V2H15V8M11 5V6M13 5V6M10 17H14",
  "scan": "M3 12H21V20H3ZM4 9L18 3L20 6M6 16H8M12 16H18"
};
const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`;
const tabs = [
 ["home","Panneau de commande","monitor"],
 ["physical","Manipulations physiques","hand"],
 ["queue","File d’attente d’impression","print"],
 ["journal","Journal","time"],
 ["network","Interfaces réseau","network"]
];
const mask = n => Number.isInteger(n) ? [0,8,16,24].map(i=>256-2**(8-Math.max(0,Math.min(8,n-i)))).join(".") : "";
function node(tag,text,cls){
 const el=document.createElement(tag);
 if(cls)el.className=cls;
 if(text!=null)el.textContent=text;
 return el;
}
function action(text,run){
 const b=node("button",text);
 b.type="button";b.onclick=run;
 return b;
}
function networkCard(asset,port){
 const card=node("article",null,"pw-card"), head=node("div",null,"pw-row");
 const v=port.ipv4??{},p=asset.ports.find(x=>x.id===port.id)??port;
 head.innerHTML=icon("network");
 head.append(node("strong",asset.name+" · "+p.name),node("small",({"ethernet-rj45":"Ethernet RJ45","ethernet-fibre":"Fibre",wifi:"Wi-Fi"})[p.type]??p.type));
 if(p.type!=="wifi")head.append(node("span",p.connectedCableIds?.length?"Raccordée":"Non raccordée","pw-state"));
 const data=node("dl");
 for(const [name,value] of [["Adresse IPv4",v.address],["Masque de sous-réseau",mask(v.prefix)],["Attribution IPv4",v.mode==="dhcp"?"DHCP":v.mode==="static"?"Statique":v.mode],["Passerelle par défaut",v.gateway],["Serveur DNS",Array.isArray(v.dns)?v.dns.join(", "):v.dns],["Adresse MAC",p.macAddress]]){
  const cell=node("div");cell.append(node("dt",name),node("dd",value||"Non renseigné"));data.append(cell);
 }
 card.append(head,data);
 return card;
}

// Les vues déplacent les contrôles existants. L’assemblage reste propriétaire des états et des preuves.
export function mountPrinterWindow({host,controls,view,registry,id,query,send}){
 const asset=()=>registry.getAsset(id);
 const shell=node("div",null,"pw"), nav=node("nav"), heading=node("h2");
 nav.setAttribute("aria-label","Administration de l’imprimante");
 const model=node("small",[asset().manufacturer,asset().model].filter(Boolean).join(" "),"pw-model");
 const state=node("span",null,"pw-state");
 host.closest(".r2-admin-window")?.querySelector(".r2-admin-titlebar strong")?.after(model,state);
 const screen=node("div"),gestures=node("div",null,"pw-gestures"),storage=node("div"),extra=node("div");
 const left=node("div"),side=node("div"),grid=node("div",null,"pw-grid");
 const tray=node("article",null,"pw-card pw-tray");
 const quick=node("article",null,"pw-card"), quickTitle=node("h3");
 const network=node("div"),ports=node("div");
 const message=node("p");message.setAttribute("role","status");
 const cassette=node("article",null,"pw-card pw-row"), paper=action("",()=>{
  const r=send("winprint.paper",{available:!query("winprint.output").paper});
  message.textContent=r.success?"":r.message;
 });
 const paperLabel=node("strong");
 cassette.innerHTML=icon("tray");
 cassette.append(paperLabel,paper);
 const trays=[1,2].map(tray=>{
  const card=node("article",null,"pw-card pw-row"),label=node("strong");
  const input=node("input");
  input.type="number";input.min="0";input.step="1";input.style.width="6em";
  input.setAttribute("aria-label","Feuilles dans la cassette "+tray);
  function set(count){
   const r=send("winprint.paper",{tray,count});
   message.textContent=r.success?"":r.message;
  }
  card.append(label,input,action("Charger",()=>set(input.valueAsNumber)),action("Vider",()=>set(0)));
  return {card,label,input};
 });
 network.append(ports);
 const remote=node("section",null,"pw-remote"),features=node("section",null,"pw-card");
 const portal=remotePortal(remote,asset,query,send);
 const dialog=node("dialog",null,"pw-page");
 const preview=html=>{
  const page=node("div");page.innerHTML=html;
  dialog.replaceChildren(action("Fermer",()=>dialog.close()),page);dialog.showModal();
 };
 const all=action("Tout voir",()=>open("physical"));
 const history=action("Consulter le journal",()=>open("journal"));
 quick.append(quickTitle,gestures,storage);
 const settings=node("span");
 grid.append(left,side);
 view.className="pw-view";
 shell.append(nav,remote,features,heading,grid,network,settings,extra,view,history,message,dialog);
 controls.replaceChildren(shell);
 let active,canon,scan;
 const launch=action("Matériel · "+asset().name,reveal);launch.dataset.hardwareOpen=id;
 const canonTabs=[tabs[0],["remote","Interface distante","network"],["features","Caractéristiques","scan"],tabs[4],["queue","Exploitation","print"],tabs[3]];
 const detached=node("section",null,"pw-hardware-window");
 detached.setAttribute("popover","manual");
 detached.setAttribute("role","dialog");
 detached.setAttribute("aria-label",asset().name+" · Matériel");
 const bar=node("div",null,"pw-row");
 const close=()=>{if(detached.matches(":popover-open"))detached.hidePopover();shell.style.maxWidth=""};
 function fit(){
  if(!detached.matches(":popover-open"))return;
  const available=detached.getBoundingClientRect().left-shell.getBoundingClientRect().left-12;
  shell.style.maxWidth=available>=492?Math.floor(available)+"px":"";
 }
 const observer=new ResizeObserver(fit);
 observer.observe(detached);
 const showPanel=()=>{close();open("home")};
 bar.append(node("strong",asset().name+" · Matériel"),action("Panneau",showPanel),action("Fermer",close));
 const body=node("div");
 detached.append(bar,body);
 Object.assign(detached.style,{position:"fixed",inset:"auto",top:"6vh",right:"1vw",margin:"0",width:"min(540px,96vw,max(400px,65vh))",height:"min(820px,90vh)",maxWidth:"98vw",maxHeight:"95vh",resize:"both",overflow:"auto",boxSizing:"border-box",padding:"0 12px 12px",border:"1px solid var(--parc-line,#8392a5)",borderRadius:"10px",background:"var(--parc-surface,Canvas)",color:"var(--parc-text,CanvasText)",boxShadow:"0 12px 42px #0004"});
 Object.assign(bar.style,{display:"flex",alignItems:"center",gap:"8px",position:"sticky",top:"0",background:"inherit",zIndex:12,padding:"10px 0",cursor:"move",touchAction:"none"});
 bar.firstChild.style.flex="1";
 bar.onpointerdown=e=>{
  if(e.target.closest("button"))return;
  const r=detached.getBoundingClientRect(),dx=e.clientX-r.left,dy=e.clientY-r.top;
  bar.setPointerCapture(e.pointerId);
  bar.onpointermove=v=>{
   detached.style.left=Math.max(0,Math.min(innerWidth-detached.offsetWidth,v.clientX-dx))+"px";
   detached.style.top=Math.max(0,Math.min(innerHeight-48,v.clientY-dy))+"px";
  };
  bar.onlostpointercapture=()=>{bar.onpointermove=null;fit()};
 };
 function reveal(){
  if(!detached.matches(":popover-open")){detached.showPopover();detached.scrollTop=0;fit();}
  refresh();
 }
 function select(sub){
  if(scan)view.querySelector('[data-mfc-tab="'+sub+'"]').click();
  else view.querySelector('[data-print-action="tab-'+sub+'"]').click();
 }
 function open(key){
  if(canon&&key==="physical")return;
  active=key;shell.dataset.page=key;
  for(const b of nav.children)b.setAttribute("aria-pressed",String(b.dataset.key===key));
  heading.textContent=key==="scanner"?(canon?"Services":"Scanner"):(canon?canonTabs:tabs).find(t=>t[0]===key)[1];
  const home=key==="home",physical=key==="physical",queue=key==="queue";
  grid.style.display="";grid.hidden=!(home||physical||queue);
  network.hidden=key!=="network";
  history.hidden=!queue;
  settings.hidden=true;
  extra.hidden=!!canon||key!=="scanner";
  view.hidden=key==="network"||home||key==="remote"||key==="features";
  message.textContent="";
  remote.hidden=key!=="remote";features.hidden=key!=="features";
  if(!remote.hidden)portal();
  if(key==="network")send("winprint.network");
  quickTitle.replaceChildren(home?"Gestes rapides":"Originaux et support USB");
  if(home)quickTitle.append(all);
  storage.hidden=!canon&&!physical;
  screen.hidden=!home;
  const originals=scan||!!gestures.childElementCount;
  quick.hidden=!originals||queue;
  tray.hidden=physical;
  cassette.hidden=!canon&&!physical;
  side.hidden=queue;
  left.hidden=physical&&!originals;
  if(home){
   left.append(screen);side.append(quick,tray);
   if(canon){grid.style.display="block";quick.hidden=true;side.hidden=true;}
  }else if(physical){
   left.append(quick);side.append(cassette);
  }else if(queue)left.append(tray);
  if(physical&&originals)side.append(view);
  else shell.insertBefore(view,queue?grid:history);
  if(!view.hidden&&key!=="journal")select(key==="journal"?"journal":key==="scanner"?"scanner":"printing");
  refresh();
 }
 function refresh(){
  if(active==="journal")select("journal");
  const a=asset(),out=query("winprint.output");
  state.textContent=a.status;
  const capacity=a.values?.printer_bac1;
  if(canon){
   cassette.hidden=!!out.trays||!query("winprint.canonState").hardware?.one;
   trays.forEach(({card,label,input},i)=>{
    const bin=out.trays?.[i];
    card.hidden=!bin?.open;
    if(!bin)return;
    label.textContent="Cassette "+(i+1)+" · "+bin.count+" / "+bin.capacity+" feuilles";
    input.max=String(bin.capacity);
    if(!input.value)input.value=input.max;
   });
  }
  paperLabel.textContent="Cassette 1 · "+(out.paper?"Papier présent":"Vide")+(capacity?" · "+capacity+" feuilles max.":"");
  paper.textContent=out.paper?"Retirer le papier":"Ajouter du papier";
  if(active==="network")ports.replaceChildren(...registry.listAssetNetworkInterfaces(id).map(p=>networkCard(a,p)));

 }
 function start(){
  canon=!!screen.childElementCount;scan=!!view.querySelector(".mfc-tabs");

  storage.className="pw-usb";
  if(canon){
   shell.classList.add("pw-canon");
   // Lanceur du parc, extérieur à la navigation de l’administration.
   const owner=host.closest(".r2-admin-window")?.querySelector(".r2-admin-titlebar");
   if(owner)owner.append(launch);else host.before(launch);
   shell.before(detached);
   const a=asset(),v=a.scanner;
   features.append(node("h3",a.model),node("p",[a.serialNumber,v.type,v.format,v.resolution,query("winprint.canonState").cloud?.url,v.adfFeuilles?"Chargeur · "+v.adfFeuilles+" feuilles":"",v.rectoVerso?"Recto verso":""].filter(Boolean).join(" · ")));
   const services=action("Services",()=>open("scanner"));features.append(services);

   body.append(gestures,cassette,...trays.map(t=>t.card),storage,message);
   gestures.style.display="block";
  }
  for(const [key,label,glyph] of canon?canonTabs:tabs){
   if(!canon&&key==="home")continue;
   const b=action(label,()=>open(key));
   b.dataset.key=key;b.insertAdjacentHTML("afterbegin",icon(glyph));nav.append(b);
  }
  if(!canon&&scan){
   // Le scanner générique reste disponible sans imiter l’écran Canon.
   const b=action("Scanner",()=>open("scanner"));b.dataset.key="scanner";
   b.insertAdjacentHTML("afterbegin",icon("scan"));nav.prepend(b);
  }
  open(canon?"home":"queue");
 }
 return {start,refresh,openHardware:()=>{if(canon)reveal();return canon},showPanel,gestures,screen,storage,extra,tray,preview,destroy(){observer.disconnect();close();launch.remove();detached.remove();dialog.close();model.remove();state.remove();}};
}

// Portail de l’équipement sélectionné. Les commandes restent celles de l’assemblage.
function remotePortal(root,asset,query,send){
 let page="Portail";
 function draw(next=page){
  page=next;
  const panel=query("winprint.canonState"),config=query("scan.smtp.config").config;
  const paths=query("scan.smb.config").paths,article=node("article"),menu=node("nav");
  const title=node("h3",page),body=node("div"),error=node("p");
  const add=(name,value)=>{const line=node("div",null,"pw-row");line.append(node("strong",name),node("span",value));body.append(line)};
  const link=name=>action(name,()=>draw(name));
  for(const name of ["Portail","Suivi statut/Annulation","Réglages/Enregistrement","Carnet d’adresses"])menu.append(link(name));
  const banner=node("div",null,"pw-row");
  banner.append(node("strong","Canon"),node("span",asset().model+" · Interface utilisateur distante"));
  const grid=node("div",null,"pw-remote-grid");grid.append(menu,article);
  root.replaceChildren(banner,grid);article.append(title,body,error);
  if(page==="Portail"){
   add("Périphérique",asset().name);add("Statut",asset().status);add("N° de série",asset().serialNumber);
  }else if(page==="Suivi statut/Annulation"){
   for(const j of query("print.jobs").jobs)add(j.document,({imprime:"OK",annule:"Annulé",en_cours:"Impression",erreur:"NG",en_attente:"En attente"})[j.status]);
   for(const j of panel.jobs)add(j.name,({done:"OK",failed:"NG",pending:"En cours",cancelled:"Annulé"})[j.status]);
   if(!body.children.length)body.textContent="Aucune tâche.";
  }else if(page==="Réglages/Enregistrement"){
   add("Nom du périphérique",asset().name);
   for(const v of Object.values(asset().interfaceIpv4??{}))add("Adresse IP",v.address||"");
   if(config)add("Serveur SMTP",config.host);
  }else if(page==="Carnet d’adresses")body.append(link("Liste d’adresses 01"));
  else if(page==="Liste d’adresses 01"){
   for(const address of panel.contacts)add("E-mail",address);
   for(const path of paths??[])add("Fichier",path);
   body.append(link("Mémoriser nouveau destinataire…"));
  }else{
   const kind=node("select");kind.append(new Option("E-mail","email"));
   if(paths)kind.append(new Option("Fichier · Windows (SMB)","file"));
   const field=(title,type)=>{const label=node("label",title),input=node("input");input.type=type;label.append(input);return {input,label}};
   const mail=field("Adresse E-mail","email"),host=field("Nom d’hôte","text"),folder=field("Chemin du dossier","text");
   kind.onchange=()=>{mail.label.hidden=kind.value==="file";host.label.hidden=folder.label.hidden=!mail.label.hidden};
   kind.onchange();
   body.append(kind,mail.label,host.label,folder.label,action("Annuler",()=>draw("Liste d’adresses 01")),action("OK",()=>{
    let r;
    if(kind.value==="file"){
     const path=smbPath(host.input.value.trim(),folder.input.value.trim());
     if(!path){error.textContent="Chemin incorrect.";return}
     r=send("scan.smb.configure",{paths:[...(query("scan.smb.config").paths??[]),path]});
    }else r=send("scan.contact.add",{address:mail.input.value.trim()});
    if(r.success)draw("Liste d’adresses 01");else error.textContent=r.message||"Destination incorrecte.";
   }));
  }
 }
 return ()=>draw("Portail");
}
