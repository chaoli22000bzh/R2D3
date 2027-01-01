import {secureDriver,colorDriver} from "./windows-spool-v1.js";
// Les fenêtres utilisent le bureau commun. Aucun état de file ne vit dans le DOM.
const esc=v=>String(v??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const button=(label,action,off=false)=>'<button type="button" data-spool="'+action+'" '+(off?'disabled':'')+'>'+esc(label)+'</button>';
const css=':host{display:flex;height:100%;min-height:0;flex-direction:column;container-type:inline-size;font:14px "Segoe UI",Arial,sans-serif;--bg:#f4f6fa;--card:#fff;--line:#d6dbe2;--ink:#20252b;--blue:#0067b6;--sub:#505c68;color:var(--ink);background:var(--bg)}'+
 ':host([dark]){color-scheme:dark;--bg:#1a222e;--card:#252f3d;--ink:#f2f6fc;--line:#415063;--blue:#8dceff;--sub:#bbcadb}'+
 '*{box-sizing:border-box;min-width:0;overflow-wrap:anywhere}button,input,select{font:inherit;color:inherit;background:var(--card);border:1px solid var(--line);border-radius:5px;padding:7px 12px;max-width:100%}button:enabled{cursor:pointer}button:enabled:hover,button:focus-visible{border-color:var(--blue)}button:disabled{opacity:.55}main{overflow:auto;flex:1;padding:12px}small{display:block;color:var(--sub);margin-top:5px}h2{font-size:17px}p{line-height:1.5}.tools,footer{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.grow{flex:1}.tools{margin:0 0 14px}.tools button{background:transparent}.items{width:min(96%,1000px);margin:18px auto}.job{display:grid;grid-template-columns:145px 1fr;gap:15px;padding:12px;background:var(--card);border:1px solid var(--line);border-radius:7px;margin:9px 0}.job:focus{outline:2px solid var(--blue)}.mini{height:145px;display:grid;place-content:center;justify-items:center;gap:9px;text-align:center;border:1px solid var(--line);border-radius:5px;padding:10px;background:var(--bg);color:var(--sub);font-size:12px}.mini svg{width:44px}.bar{height:3px;margin:24px 0;background:var(--line);overflow:hidden}.paused .bar{background:#a36705}.blocked .bar{background:#bc3025}.processing .bar:after{content:"";display:block;width:15%;height:100%;background:var(--blue);animation:move 1.65s linear infinite}@keyframes move{from{transform:translateX(-100%)}to{transform:translateX(670%)}}.meta{font-size:12px;line-height:1.4}.menu{position:fixed;z-index:10;padding:4px;background:var(--card);border:1px solid var(--line);box-shadow:0 6px 24px #0003;border-radius:8px;max-height:90%;overflow:auto}.menu button{display:block;border:0;text-align:left;width:100%}.menu button:hover{background:var(--bg)}.notice:not(:empty){padding:8px 12px;border-left:3px solid var(--blue);background:var(--card)}'+
 '.console{border:1px solid var(--line);font-size:12px;background:var(--card);display:flex;flex-direction:column;height:100%}.console nav{padding:6px;border-bottom:1px solid var(--line)}.area{display:grid;grid-template-columns:125px 1fr;flex:1;min-height:0}.area aside{padding:6px;border-right:3px double var(--line)}.grid{overflow:auto}.grid button,.cols{display:grid;grid-template-columns:2fr 1.05fr .85fr 1.1fr 1fr;gap:5px;width:100%;min-width:530px;text-align:left;padding:4px;border:0;border-radius:0}.grid span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.cols{position:sticky;top:0;background:var(--bg);z-index:1}.grid button:hover{background:var(--bg)}.grid button.selected{background:#0067b6;color:white}.console nav button{border:0;padding:2px 6px}.dialog{width:min(100%,440px);padding:9px;background:var(--bg);border:1px solid var(--line);margin:auto;font-size:12px}.dialog h2{font-size:13px;font-weight:500}.dialog button{font-size:12px;padding:5px 8px}.panel{padding:14px;background:var(--card);border:1px solid var(--line)}.line{display:grid;grid-template-columns:32% auto;gap:8px;margin:12px 0}footer{justify-content:flex-end;margin-top:12px}.dialog hr{margin:24px 0 10px;border:0;border-top:1px solid var(--line)}@container(max-width:620px){.area{display:block;overflow:auto}.area aside{display:none}.job{grid-template-columns:74px 1fr;padding:8px;gap:8px}.mini{font-size:11px;height:120px;padding:4px}.bar{margin:12px 0}.items{width:100%}.line{grid-template-columns:1fr}main{padding:6px}}';
const names=["Service hôte WDIServiceHost","Service Initiateur iSCSI de Microsoft","Service Interface du magasin réseau","Service de profil utilisateur","Service de stratégie de diagnostic","Shared PC Account Manager","SMP de l’espace de stockage Microsoft","Spouleur d’impression","Station de travail","Stockage des données utilisateur","Stratégie de retrait de la carte à puce","SysMain","Téléphonie","Temps Windows","Thèmes","Windows Audio","Windows Installer","Windows Update"];
const modes={auto:"Automatique",delayed:"Automatique (début différé)",manual:"Manuel",disabled:"Désactivé"};
const labels={queued:"En attente",processing:"Impression",paused:"En pause",blocked:"Impression, Erreur"};
const reasons={paper_empty:"Bac à papier vide",printer_busy:"Imprimante occupée",consumable_empty:"Vérifiez les consommables",color_toner_empty:"Toner couleur épuisé",incompatible_driver:"Pilote incompatible",service_disabled:"Service d’impression indisponible"};
const fileIcon='<svg viewBox="0 0 42 50" fill="none" stroke="currentColor" stroke-width="2.8" stroke-dasharray="11 5"><path d="M5 46V5Q5 2 9 2H23L37 16V44Q37 47 34 47H5Z"/><path stroke-dasharray="none" d="M22 2V17H37"/></svg>';
function frame(root){
 const doc=root.ownerDocument,host=doc.createElement("div");
 root.replaceChildren(host);
 const shadow=host.attachShadow({mode:"open"});
 const sheet=new doc.defaultView.CSSStyleSheet();sheet.replaceSync(css);shadow.adoptedStyleSheets=[sheet];
 shadow.innerHTML='<div class="notice" role="status"></div><main></main><div class="menu" hidden></div>';
 const theme=()=>host.toggleAttribute("dark",!!host.closest('[data-ctp-theme="dark"]'));
 const observer=new MutationObserver(theme);
 for(let n=host.parentElement;n;n=n.parentElement)observer.observe(n,{attributes:true,attributeFilter:["data-ctp-theme"]});
 theme();
 return {host,shadow,main:shadow.querySelector("main"),menu:shadow.querySelector(".menu"),notice:shadow.querySelector(".notice"),destroy(){observer.disconnect();host.remove()}};
}
export function mountSpool({root,assembly,assetId,commandId,kind,initialId,open}){
 const frameUI=frame(root),{shadow,main,menu,notice,host}=frameUI;
 let id=initialId,properties=false,selected=-1,confirm=null,draft,expanded=false;
 const read=()=>assembly.query({type:"winprint.state",targetId:assetId});
 const send=(op,params)=>{
  const r=assembly.dispatch({commandVersion:1,id:commandId(),targetId:assetId,type:"winprint."+op,params});
  notice.textContent=r.result?.success?"":r.result?.message||"Commande indisponible ou droits insuffisants.";
  return r.result?.success;
 };
 function inspect(page){send("inspect",{page,...(page==="queue"?{id}:{})})}
 function queue(q){
  const devices=q.state.devices;
  const d=devices.find(x=>x.id===id);
  if(!d)return "<p>Imprimante indisponible.</p>";
  const s=q.spool,paused=s.paused.includes(id);
  const items=s.jobs.filter(j=>j.id===id&&labels[j.status]);
  const top='<div class="tools">'+button("Imprimantes　⌄","choose")+'<span class="grow"></span>'+button("⟳","refresh")+'</div>';
  if(!s.running)return top+"<p>Le service Spouleur d’impression local n’est pas en cours d’exécution.</p>";
  return top+'<div class="items"><div class="tools"><b class="grow">'+esc(d.name)+(paused?" · En pause":"")+'</b>'+button("•••","batch",!items.length)+'</div>'+
   (items.map(j=>{
    const status=paused?"paused":j.status;
    return '<div class="job '+status+'" data-job="'+j.jobId+'" tabindex="0"><div class="mini">'+fileIcon+'Aucun aperçu n’est disponible.</div><div><b>'+esc(j.name)+'</b><div class="bar"></div><div class="meta">'+esc(d.name)+', tâche '+j.jobId+'<br>'+labels[status]+(status==="blocked"?" · "+(reasons[j.reason]??"Imprimante hors connexion"):"")+'<br>'+j.pages+' page'+(j.pages>1?"s":"")+'<br>'+new Date(j.sent).toLocaleString("fr-FR")+'</div></div></div>';
   }).join("")||"<p>Aucun document dans la file d’attente.</p>")+"</div>";
 }
 function serviceButtons(s){
  return button("Démarrer","start",s.running||s.startup==="disabled")+button("Arrêter","stop",!s.running)+button("Suspendre","none",true)+button("Reprendre","none",true);
 }
 function services(s){
  const status=s.running?"En cours d’exécution":"Arrêté";
  if(properties)return '<div class="dialog"><h2>Propriétés de Spouleur d’impression (Ordinateur local)</h2>'+
   button("Général","general")+["Connexion","Récupération","Dépendances"].map(t=>button(t,"none",true)).join("")+
   '<div class="panel"><div class="line">Nom du service : <span>Spooler</span></div><div class="line">Nom complet : <span>Spouleur d’impression</span></div><div class="line">Description : <span>Ce service met en spoule les travaux d’impression et gère l’interaction avec les imprimantes.</span></div>Chemin d’accès des fichiers exécutables :<br>C:&#92;Windows&#92;System32&#92;spoolsv.exe<label class="line">Type de démarrage :<select id="startup">'+
   Object.entries(modes).map(([v,t])=>'<option value="'+v+'" '+(v===draft?'selected':'')+'>'+t+'</option>').join("")+'</select></label><hr><p>État du service :　'+status+'</p><div class="tools">'+serviceButtons(s)+'</div>Vous pouvez spécifier les paramètres qui s’appliquent au démarrage du service.<p>Paramètres de démarrage : <input disabled></p></div><footer>'+button("OK","ok")+button("Annuler","back")+button("Appliquer","apply",s.startup===draft)+'</footer></div>';
  return '<div class="console"><nav>Fichier　　 '+button("Action","serviceMenu",selected!==7)+'　 Affichage　　 ?</nav><nav>←　→　 │ '+button("⟳","refresh")+(selected===7?serviceButtons(s)+button("Redémarrer","restart",!s.running||s.startup==="disabled"):"")+'</nav><div class="area"><aside>⚙ Services (local)'+(expanded&&selected===7?'<p>Spouleur d’impression</p>'+button(s.running?"Arrêter":"Démarrer",s.running?"stop":"start"):"")+'</aside><div class="grid"><div class="cols"><span>Nom　⌃</span><span>Description</span><span>État</span><span>Type de démarrage</span><span>Ouvrir une session en tant que</span></div>'+
   names.map((n,i)=>'<button class="'+(selected===i?'selected':'')+'" data-service="'+i+'"><span title="'+n+'">⚙ '+n+'</span><span>'+(i===7?'Ce service met en spoule les travaux':'')+'</span><span>'+(i===7?(s.running?status:""):i%3?"En cours":"")+'</span><span>'+(i===7?modes[s.startup]:i%3?"Automatique":"Manuel")+'</span><span>Système local</span></button>').join("")+'</div></div><nav>'+button("Étendu","extended")+button("Standard","standard")+'</nav></div>';
 }
 function render(){
  const q=read();
  if(q.status!=="ok"){main.textContent="Poste indisponible.";return}
  if(confirm){main.innerHTML='<div class="dialog"><h2>Annuler '+(confirm.op==="all"?"tous les documents":"ce document")+' ?</h2><footer>'+button("Non","back")+button("Oui, annuler","yes")+'</footer></div>';return}
  if(kind==="run"){
   if(!main.querySelector("input"))main.innerHTML='<div class="dialog"><p>Entrez le nom d’un programme, dossier, document ou ressource Internet, et Windows l’ouvrira pour vous.</p><label>Ouvrir　<input id="command"></label><footer>'+button("OK","run")+button("Annuler","close")+'</footer></div>';
   return;
  }
  main.innerHTML=kind==="queue"?queue(q):services(q.spool);
 }
 const hide=()=>menu.hidden=true;
 function show(e,body){
  e.preventDefault();
  const box=host.getBoundingClientRect(),at=e.target.getBoundingClientRect();
  menu.innerHTML=body;menu.hidden=false;
  menu.style.left=Math.max(0,Math.min(box.width-menu.offsetWidth,(e.clientX||at.left)-box.left))+"px";
  menu.style.top=Math.max(0,Math.min(box.height-menu.offsetHeight,(e.clientY||at.bottom)-box.top))+"px";
  menu.querySelector("button:enabled")?.focus();
 }
 function context(e){
  const row=e.target.closest("[data-job],[data-service]");
  if(!row)return;
  const s=read().spool;
  if(row.dataset.service!==undefined){
   if(row.dataset.service!=="7")return;
   selected=7;show(e,serviceButtons(s)+button("Redémarrer","restart",!s.running||s.startup==="disabled")+button("Propriétés","props"));
  }else{
   const j=s.jobs.find(x=>x.jobId===Number(row.dataset.job));
   if(!j)return;
   const paused=j.status==="paused";
   show(e,button(paused?"▷  Reprendre":"Ⅱ  Mettre en pause",(paused?"resume":"pause")+":"+j.jobId)+button("⟳  Redémarrer","restart:"+j.jobId)+button("×  Annuler","cancel:"+j.jobId));
  }
 }
 function edit(){properties=true;draft=read().spool.startup;inspect("spooler");render()}
 shadow.addEventListener("contextmenu",context);
 shadow.addEventListener("dblclick",e=>{if(e.target.closest('[data-service="7"]'))edit()});
 shadow.addEventListener("keydown",e=>{
  if(e.key==="Escape")hide();
  if(e.key==="ContextMenu"||e.shiftKey&&e.key==="F10")context(e);
  if(e.key==="Enter"&&kind==="run")main.querySelector('[data-spool="run"]').click();
 });
 shadow.addEventListener("change",e=>{if(e.target.id==="startup"){draft=e.target.value;shadow.querySelector('[data-spool="apply"]').disabled=draft===read().spool.startup}});
 shadow.addEventListener("click",e=>{
  const b=e.target.closest("button");hide();
  if(!b)return;
  if(b.dataset.service!==undefined){
   selected=Number(b.dataset.service);
   const grid=b.parentElement,top=grid.scrollTop,left=grid.scrollLeft;
   if(!b.classList.contains("selected")){render();const next=main.querySelector(".grid");next.scrollTop=top;next.scrollLeft=left}
   return;
  }
  if(!b.dataset.spool)return;
  const [op,n]=b.dataset.spool.split(":");
  if(op==="close")return open("close");
  if(op==="run"){
   if(shadow.getElementById("command").value.trim().toLowerCase()!=="services.msc"){notice.textContent="Commande indisponible.";return}
   if(send("inspect",{page:"run"}))open("services");
   return;
  }
  if(op==="back"){confirm=null;properties=false}
  else if(op==="yes"){const c=confirm;confirm=null;send(c.op,c.params)}
  else if(op==="refresh")inspect(kind==="queue"?"queue":"services");
  else if(kind==="queue"){
   if(op==="choose")return show(e,read().state.devices.map(d=>button((d.id===id?"✓ ":"")+d.name,"select:"+d.id)).join(""));
   if(op==="batch")return show(e,button("Ⅱ  Mettre tout en pause","pause:all")+button("▷  Reprendre tout","resume:all")+button("×  Annuler tout","cancel:all"));
   if(op==="select"){id=Number(n);inspect("queue")}
   else{
    const c={op:n==="all"?"all":"job",params:{id,action:op,...(n==="all"?{}:{jobId:Number(n)})}};
    if(op==="cancel")confirm=c;else send(c.op,c.params);
   }
  }else if(op==="serviceMenu")return show(e,serviceButtons(read().spool)+button("Redémarrer","restart")+button("Propriétés","props"));
  else if(op==="props")return edit();
  else if(op==="extended"||op==="standard")expanded=op==="extended";
  else if(op==="ok"||op==="apply"){
   if(draft!==read().spool.startup&&!send("service",{action:"startup",mode:draft}))return;
   if(op==="ok")properties=false;
  }else if(["stop","start","restart"].includes(op))send("service",{action:op});
  render();
 });
 if(kind!=="run")inspect(kind==="queue"?"queue":"services");
 render();
 const unsub=assembly.subscribe(e=>{if(e.targetId===assetId&&e.type.startsWith("winprint.")&&(kind==="queue"||e.type==="winprint.service"))render()});
 return {destroy(){unsub();frameUI.destroy()}};
}

function pageOf(job,local=false){
 const r=job.receipt;
 const rows=list=>list.map(([name,value])=>'<div style="display:grid;grid-template-columns:32% auto;gap:8px"><span>'+name+' :</span><span>'+esc(value)+'</span></div>').join("");
 const date=new Date(job.sent);
 return '<article style="box-sizing:border-box;margin:12px auto;width:min(100%,560px);aspect-ratio:210/297;background:white;color:#191919;box-shadow:0 2px 9px #0003;padding:6%;font:11px/1.26 Arial,sans-serif;overflow-wrap:anywhere">'+
  '<div style="width:48px;height:48px;background:#444;color:white;margin-left:auto;display:grid;place-items:center"><svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2"><path d="M6 8V3h12v5 M6 17H3V8h18v9h-3 M6 14h12v7H6z M17 11h1 M9 17h6"/></svg></div>'+
  '<div style="font-size:16px;font-weight:bold;border-bottom:1px solid">Page de test d’imprimante Windows</div>Votre '+esc(r.installation)+' est installé correctement'+(local?'':' sur '+esc(r.computer))+'.<p><b>PROPRIÉTÉS DE L’IMPRIMANTE</b></p>'+
  rows([["Heure d’envoi",date.toLocaleTimeString("fr-FR")],["Date",date.toLocaleDateString("fr-FR")],...(local?[]:[["Nom de l’ordinateur",r.computer]]),["Nom de l’imprimante",r.installation],["Modèle d’imprimante",r.model],["Nom(s) de port",r.endpoint.name],["Format de données","RAW"],["Nom de partage de l’imprimante",""],["Emplacement de l’imprimante",""],["Processeur d’impression","winprint"],["Commentaire",""],["Emplacement de la page de séparation",""],["Environnement du système d’exploitation","Windows x64"]])+
  '<p><b>PROPRIÉTÉS DU PILOTE D’IMPRESSION</b></p>'+rows([["Nom du pilote",r.driver],["Type de pilote","Type 3 - Mode utilisateur"]])+
  '<p><b>FICHIERS SUPPLÉMENTAIRES UTILISÉS PAR CE PILOTE</b></p>'+["UNIDRV.DLL","UNIDRVUI.DLL","STDNAMES.GPD","UNIRES.DLL"].map(f=>"C:\\Windows\\System32\\spool\\DRIVERS\\x64\\3\\"+f).join("<br>")+"</article>";
}
export function mountOutput({root,read,send,layout}){
 const doc=root.ownerDocument;
 const toolbar=doc.createElement("div"),status=doc.createElement("p"),jobs=doc.createElement("div"),paper=doc.createElement("div");
 if(layout){
  layout.tray.append(root);
  root.append(status,jobs);
 }else root.append(toolbar,status,jobs,paper);
 function refresh(){
  const q=read();
  if(q?.status!=="ok"){root.hidden=true;return}
  root.hidden=false;
  toolbar.innerHTML=button("Configuration réseau","network")+" "+button(q.paper?"Retirer le papier":"Ajouter du papier","paper");
  jobs.innerHTML="<h3>Bac de sortie</h3>"+(q.jobs.length?q.jobs.slice().reverse().map(j=>'<p>'+esc(j.name)+(layout?'':' · '+esc(j.receipt.computer))+' · '+new Date(j.receipt.completed).toLocaleString("fr-FR")+' '+(j.test?button("Voir la page","preview:"+j.pc+":"+j.jobId):"")+"</p>").join(""):"Aucun document Windows imprimé.");
 }
 root.onclick=e=>{
  const action=e.target.closest("[data-spool]")?.dataset.spool;
  if(!action)return;
  const [op,pc,n]=action.split(":");
  if(op==="close"){paper.replaceChildren();return}
  const q=read();
  const r=send("winprint."+op,op==="preview"?{pc,jobId:Number(n)}:op==="paper"?{available:!q.paper}:{});
  if(!r.success){status.textContent=r.message||"Action indisponible.";return}
  status.textContent="";
  if(op==="network")status.textContent="Adresse IPv4 · "+(r.detail033.addresses.join(", ")||"Non configurée");
  if(op==="preview"){
   const j=q.jobs.find(x=>x.pc===pc&&x.jobId===Number(n));
   if(j&&layout)layout.preview(pageOf(j,true));
   else if(j)paper.innerHTML=button("Fermer","close")+pageOf(j);
  }
  refresh();
 };
 refresh();
 return {refresh};
}

export function mountDocument({root,assembly,assetId,commandId,name,close,show}){
 const frameUI=frame(root),{shadow,main,notice}=frameUI;
 const q=assembly.query({type:"winprint.state",targetId:assetId});
 if(!q.state?.devices.length){notice.textContent="Aucune imprimante installée.";return frameUI}
 const devices=q.state.devices;
 let device=devices.find(d=>d.id===q.state.defaultId)??devices[0],ticket={},draft={};
 const get=id=>shadow.getElementById(id);
 const dialog=(title,body,buttons)=>{
  notice.textContent="";
  main.innerHTML='<section class="dialog"><h2>'+esc(title)+'</h2>'+body+'<footer>'+buttons+'</footer></section>';
 };
 function print(){
  dialog(name,'<label>Imprimante　<select id="destination">'+devices.map(d=>'<option value="'+d.id+'" '+(device.id===d.id?'selected':'')+'>'+esc(d.name)+'</option>').join("")+
   '</select></label> '+button("Propriétés","properties",!secureDriver(device.driver)&&!colorDriver(device.driver))+
   '<p>Pages à imprimer　 Tout</p>'+(ticket.mode?'<p>Mode couleur　'+(ticket.mode==="color"?"Couleur":"Noir et blanc")+'</p>':'')+
   (ticket.secure?'<p>Impression sécurisée</p>':''),button("Imprimer","print")+button("Annuler","back"));
  get("destination").onchange=e=>{device=devices.find(d=>d.id===Number(e.target.value));ticket={};draft={};print()};
 }
 function properties(advanced=false){
  const color=colorDriver(device.driver),secure=secureDriver(device.driver);
  const tabs='<div class="tools">'+button("Élémentaire","basic",!advanced)+(secure?button("Avancé","advanced",advanced):"")+'</div>';
  const content=advanced?'<h3>Impression sécurisée</h3>'+button("Paramètres…","settings")+' '+(draft.secure?"Activée":"Désactivée"):
   '<label>Mode couleur　<select id="mode" '+(color?'':'disabled')+'><option value="mono">Noir et blanc</option>'+(color?'<option value="color">Couleur</option>':'')+'</select></label>';
  dialog("Propriétés de "+device.driver,tabs+content,button("OK","accept")+button("Annuler","discard"));
  if(!advanced){
   get("mode").value=draft.mode??(device.prefs.mode==="Couleur"?"color":"mono");
   get("mode").onchange=e=>{draft.mode=e.target.value};
  }
 }
 function settings(){
  dialog("Impression sécurisée",'<label><input id="secure" type="checkbox"> Impression sécurisée</label><p><label>Mot de passe　<input id="pin" type="password" maxlength="4" inputmode="numeric" autocomplete="off"></label></p>'+
   '<label>Confirmer le mot de passe　<input id="confirm" type="password" maxlength="4" inputmode="numeric" autocomplete="off"></label>',button("OK","saveSecure")+button("Annuler","advanced"));
  get("secure").checked=!!draft.secure;
  get("pin").value=get("confirm").value=draft.pin??"";
  const update=()=>{get("pin").disabled=get("confirm").disabled=!get("secure").checked};
  get("secure").onchange=update;update();
 }
 shadow.addEventListener("click",e=>{
  switch(e.target.dataset.spool){
   case "back":ticket={};draft={};return close();
   case "properties":draft={...ticket};return properties();
   case "basic":return properties();
   case "advanced":return properties(true);
   case "settings":return settings();
   case "saveSecure":{
    const pin=get("pin").value;
    if(get("secure").checked){
     if(!/^\d{4}$/.test(pin)||pin!==get("confirm").value){notice.textContent="Saisissez deux fois le même mot de passe à quatre chiffres.";return}
     Object.assign(draft,{secure:true,pin});
    }else{delete draft.pin;delete draft.secure}
    return properties(true);
   }
   case "accept":ticket={...draft};draft={};return print();
   case "discard":draft={};return print();
   case "print":{
    const id=device.id,current=assembly.query({type:"winprint.state",targetId:assetId}).state?.devices.find(d=>d.id===id);
    if(!current||current.driver!==device.driver){notice.textContent="Le pilote a changé. Rouvrez la fenêtre d’impression.";return}
    const r=assembly.dispatch({type:"winprint.document",commandVersion:1,id:commandId(),targetId:assetId,params:{id,name,pages:1,...ticket}});
    if(!r.result?.success){notice.textContent=r.result?.message||"Impression impossible.";return}
    ticket={};draft={};close();show(id);
   }
  }
 });
 print();return frameUI;
}
