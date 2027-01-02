import {brotherDialog} from "./brother-driver-ui.js";
import {profileFor} from "./brother-driver.js";
import {drivers,choices,validPort} from "./windows-printers-v1.js";

// Une vue par fenêtre hébergée. Seul le moteur possède la configuration validée.
const css=`
:host{display:flex;flex-direction:column;height:100%;min-height:0;container-type:inline-size;font:14px "Segoe UI",Arial,sans-serif;--bg:#f4f6fa;--card:white;--txt:#1c2938;--sub:#506176;--bd:#d9e0e8;--a:#065da9;--tint:#e1effe;--ok:#14765a;--btn:#0869b5;color:var(--txt);background:var(--bg)}
:host([data-dark]){color-scheme:dark;--bg:#1a222e;--card:#252f3d;--txt:#f2f6fc;--sub:#bbcadb;--bd:#415063;--a:#8dceff;--tint:#233f5c;--ok:#77dfb9;--btn:#1165aa}
*{box-sizing:border-box;min-width:0;overflow-wrap:anywhere}
button,input,select{font:inherit;color:inherit;background:var(--card);border:1px solid var(--bd);border-radius:6px;padding:7px 11px;max-width:100%}
button,select{cursor:pointer}button:enabled:hover{background:var(--tint);border-color:var(--a);color:var(--txt)}button:disabled{opacity:.55;cursor:default}
:focus-visible{outline:2px solid var(--a);outline-offset:-2px}
main{overflow:auto;padding:14px 4%;flex:1;min-height:0}
.path{display:flex;align-items:center;gap:6px;color:var(--sub);font-size:13px;flex-wrap:wrap;margin-bottom:12px}
.path button{background:none;border:none;color:var(--a);text-align:left;padding:2px}
h1{font-size:23px;margin:0;font-weight:600}h2{font-size:15px;margin:18px 0 8px}
small,.sub{color:var(--sub);font-size:13px;line-height:1.45;display:block;margin-top:3px}
.bar,.row,footer,.tabs,.actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.bar{justify-content:space-between}
.row,.panel,.toggle{width:100%;background:var(--card);padding:13px;border:1px solid var(--bd);border-radius:9px;margin:7px 0;text-align:left}
.row{gap:12px}.grow{flex:1;min-width:min(100%,130px)}.icon{background:var(--tint);color:var(--a);padding:8px;border-radius:8px;display:grid;place-items:center}
.primary{background:var(--btn);color:white;border-color:transparent}.tag{color:var(--ok);font-weight:600;font-size:13px}.arrow{font-size:22px;color:var(--sub)}
.toggle{display:flex;align-items:center;gap:8px;cursor:pointer}.toggle input{appearance:none;flex:none;width:42px;height:23px;border:1px solid var(--sub);border-radius:20px;padding:3px;margin:0}.toggle input:after{content:'';display:block;background:var(--sub);width:15px;height:15px;border-radius:50%}.toggle input:checked{background:var(--btn);border-color:transparent}.toggle input:checked:after{background:white;margin-left:19px}
.field{display:grid;grid-template-columns:34% 1fr;gap:10px;align-items:center;margin:10px 0}.field select,.field input{width:100%}
footer{justify-content:flex-end;margin-top:12px}.props{display:flex;flex-direction:column;padding:6px;overflow:hidden}.props .path{max-height:28px;overflow:auto;flex:none;margin-bottom:5px}
.classic{border:1px solid var(--bd);width:100%;max-width:760px;margin:0 auto;border-radius:7px;padding:8px;display:flex;flex-direction:column;min-height:0}
.classic h1{font-size:16px;max-height:38px;overflow:auto;margin-bottom:7px;flex:none}
.tabs,footer{flex:none;gap:5px}.tabs button{border-bottom:none;border-radius:5px 5px 0 0;padding:6px 12px}
.tabs .active{color:var(--a);font-weight:600;box-shadow:inset 0 3px var(--a)}
.sheet{background:var(--card);padding:9px;min-height:0;overflow:auto;border:1px solid var(--bd)}
.ports{border:1px solid var(--bd);margin:7px 0}.port{display:grid;grid-template-columns:23px 1.25fr 1fr 1fr;align-items:center;gap:5px;padding:6px;font-size:13px;border-bottom:1px solid var(--bd);cursor:pointer}
.port:first-child{background:var(--bg);font-weight:bold;cursor:default}.port.picked,.port:hover:not(:first-child){background:var(--tint)}.port.picked{box-shadow:inset 4px 0 var(--a)}
.port input{width:16px;height:16px;margin:0;accent-color:var(--btn)}.mark{display:block;color:var(--ok);font-size:12px;font-weight:600}.selected{color:var(--a)}
.actions button{font-size:13px;padding:6px 9px}.notice{padding:7px 10px;border-left:3px solid var(--a);background:var(--tint);font-size:13px;max-height:60px;overflow:auto;flex:none}.notice:empty{display:none}
table{border-collapse:collapse;width:100%;margin-bottom:12px;font-size:13px}th,td{text-align:left;padding:5px;border:1px solid var(--bd)}tr[data-do]{cursor:pointer}.marked{background:#0067b6;color:white}
@container(max-width:500px){.field{grid-template-columns:1fr;gap:3px}.port{grid-template-columns:19px 1fr 1fr}.port span:last-child{grid-column:2/-1}.port:first-child span:last-child{display:none}.tabs button,footer button{padding:6px;font-size:13px}.props,.classic,.sheet{padding:5px}.row{padding:8px}.path{font-size:12px}}
`;
const esc=v=>String(v??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const button=(text,action,style="")=>'<button type="button" class="'+style+'" data-do="'+action+'">'+esc(text)+'</button>';
const field=(label,value)=>'<div class="field"><span class="sub">'+label+'</span><strong>'+esc(value)+'</strong></div>';
const input=(label,id,value="",type="text")=>'<label class="field">'+label+'<input required maxlength="100" id="'+id+'" type="'+type+'" value="'+esc(value)+'"></label>';
const select=(label,id,items,value)=>'<label class="field">'+label+'<select id="'+id+'">'+items.map(x=>'<option '+(x===value?'selected':'')+'>'+esc(x)+'</option>').join("")+'</select></label>';
const icon='<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M6 8V3h12v5 M6 17H3V8h18v9h-3 M6 14h12v7H6z M17 11h1 M9 17h6"/></svg>';
const row=(title,desc,action,tag="")=>'<button class="row" data-do="'+action+'"><span class="icon">'+icon+'</span><span class="grow"><b>'+esc(title)+'</b><small>'+esc(desc)+'</small></span><span class="tag">'+tag+'</span><span class="arrow">›</span></button>';
const label=device=>device?.model??"Matériel non identifié";
const report=r=>r?.device?r.device.name+" · "+r.device.model:"Aucune réponse sur "+r.address+" · TCP "+r.port;
const footer=(back,text,action)=>'<footer>'+button("Annuler",back)+button(text,action,"primary")+'</footer>';

export function mountWindowsPrinters({root,assembly,assetId,commandId,openQueue}){
 const doc=root.ownerDocument,host=doc.createElement("div");
 root.replaceChildren(host);
 const shadow=host.attachShadow({mode:"open"});
 const sheet=new doc.defaultView.CSSStyleSheet();sheet.replaceSync(css);shadow.adoptedStyleSheets=[sheet];
 shadow.innerHTML='<div class="notice" role="status"></div><main></main>';
 const main=shadow.querySelector("main"),notice=shadow.querySelector(".notice");
 const theme=()=>host.toggleAttribute("data-dark",!!host.closest('[data-ctp-theme="dark"]'));
 const observer=new MutationObserver(theme);
 for(let n=host.parentElement;n;n=n.parentElement)observer.observe(n,{attributes:true,attributeFilter:["data-ctp-theme"]});
 theme();
 let serverPort=0,expanded=false,page="list",data,id,draft,selected,proposal,items=[];
 const query=type=>assembly.query({type:"winprint."+type,targetId:assetId});
 const read=()=>{data=query("state");return data.status==="ok"};
 const get=k=>shadow.getElementById(k),value=k=>get(k).value.trim();
 const current=()=>data.state.devices.find(x=>x.id===id);
 const device=()=>data.devices[data.state.devices.findIndex(x=>x.id===id)];
 function send(action,params,write=false){
  const cmd={commandVersion:1,id:commandId(),targetId:assetId,type:"winprint."+action,params};
  if(write){
   const latest=query("state");
   // L’avancement automatique ne doit pas invalider un brouillon inchangé.
   const config=s=>JSON.stringify([s?.ports,s?.devices]);
   cmd.expectedRevision=latest.status==="ok"&&config(latest.state)===config(data.state)&&["properties","preferences"].includes(action)?latest.revision:data.revision;
  }
  const r=assembly.dispatch(cmd);
  if(r.status!=="applied"){
   notice.textContent=r.code==="revision_conflict"?"Le parc a changé. Fermez puis rouvrez les propriétés.":r.message&&!/^[a-z_]+$/.test(r.message)?r.message:"Action indisponible ou non autorisée.";
   return null;
  }
  return r.result;
 }
 function save(action,params,next){
  const result=send(action,params,true);
  if(!result?.success)return;
  draft=null;
  if(action==="install")id=result.detail033.after.installation.id;
  render(next,false);
  const proof=result.detail033;
  notice.textContent=(result.changed?"Modifications enregistrées.":"Aucune modification.")+
   (["properties","install"].includes(action)&&proof.identification?" "+report(proof.identification):"");
 }
 function ports(){
  const active=current().port;
  return '<b>Port utilisé (enregistré)</b> · '+esc(active)+'<div class="ports"><div class="port"><span></span><span>Port</span><span>Adresse IP</span><span>Imprimante</span></div>'+
   draft.ports.map((p,j)=>{
    const assigned=data.state.devices.filter(d=>d.port===p.name).map(d=>d.name);
    const pending=p.name===draft.port&&p.name!==active;
    return '<div class="port '+(selected===j?'picked':'')+'" tabindex="0" data-do="pick:'+j+'"><input type="radio" name="port" aria-label="Utiliser '+esc(p.name)+'" data-do="use:'+j+'" '+(draft.port===p.name?'checked':'')+'><span>'+esc(p.name)+(p.name===active?'<span class="mark">✓ Utilisé</span>':'')+'</span><span>'+esc(p.ip)+'</span><span>'+esc(assigned.join(", ")||(pending?"":"Libre"))+(pending?'<span class="mark">À appliquer · '+esc(current().name)+'</span>':'')+(selected===j?'<span class="mark selected">Sélectionné</span>':'')+'</span></div>';
   }).join("")+'</div><div class="actions">'+button("Ajouter un port…","addPort")+button("Supprimer le port","deletePort")+button("Configurer le port…","configure")+'</div><small>Port sélectionné · '+esc(draft.ports[selected].name)+' · RAW TCP '+draft.ports[selected].number+'</small><div class="actions">'+button("Interroger le périphérique","probe")+'</div>';
 }
 function server(s){
  const tabs=[["forms","Formulaires"],["serverPorts","Ports"],["drivers","Pilotes"]];
  const port=page==="serverPorts",forms=page==="forms";
  const machine=assembly.query({type:"asset.get",targetId:assetId}).asset?.name??"";
  const rows=port?s.ports.map((p,i)=>'<tr data-do="selectPort:'+i+'" class="'+(serverPort===i?'marked':'')+'"><td>'+esc(p.name)+'</td><td>Port TCP/IP standard</td><td>'+s.devices.filter(d=>d.port===p.name).map(d=>esc(d.name)).join(", ")+'</td></tr>').join(""):
   [...new Set(s.devices.map(d=>d.driver))].map(x=>'<tr><td>'+esc(x)+'</td><td>x64</td><td>Type 3 - Mode utilisateur</td></tr>').join("");
  const first=port?s.ports[serverPort]:null;
  const body=forms?'<label>Formulaires sur :　'+esc(machine)+'<select id="form" size="5" style="width:100%"><option selected>A3</option><option>A4</option><option>A5</option><option>Lettre</option></select></label><p>Description de formulaire (unités de mesure)</p><p id="dimensions">29,70 × 42,00 cm</p>':
   '<p>'+esc(machine)+'</p><hr><p>'+(port?"Ports sur ce serveur":"Pilotes d’imprimante installés :")+'</p><table><thead><tr>'+(port?"<th>Port</th><th>Description</th><th>Imprimante</th>":"<th>Nom</th><th>Processeur</th><th>Type</th>")+'</tr></thead><tbody>'+rows+'</tbody></table>'+
   (first?button("Configurer le port…","serverConfigure"):"");
  return '<div class="classic"><h1>Propriétés de : Serveur d’impression</h1><div class="tabs">'+tabs.map(([k,t])=>button(t,k,k===page?"active":"")).join("")+'<button disabled>Sécurité</button><button disabled>Avancé</button></div><div class="sheet">'+body+'</div><footer>'+button("OK","list")+button("Annuler","list")+'<button disabled>Appliquer</button></footer></div>';
 }
 function properties(d){
  let body=page==="ports"?ports():page==="advanced"?select("Pilote","driver",drivers,draft.driver)+field("Modèle physique",label(device())):
   field("Nom sous Windows",d.name)+field("Modèle physique (enregistré)",label(device()))+field("Pilote",draft.driver)+field("Nom du port",draft.port)+button("Imprimer une page de test","test");
  return '<div class="classic"><h1>Propriétés · '+esc(d.name)+'</h1><div class="tabs">'+[["general","Général"],["ports","Ports"],["advanced","Avancé"]].map(([k,t])=>button(t,k,k===page?"active":"")).join("")+'</div><div class="sheet">'+body+'</div><footer>'+button("OK","ok","primary")+button("Annuler","manage")+button("Appliquer","apply")+'</footer></div>';
 }
 function dirty(){
  const b=main.querySelector('[data-do="apply"]');
  if(b)b.disabled=draft.driver===current().driver&&draft.port===current().port&&JSON.stringify(draft.ports)===JSON.stringify(data.state.ports);
 }
 function render(next,trace=true){
  notice.textContent="";page=next;
  const prop=["general","ports","advanced","configure","addPort"].includes(page);
  if(!prop)draft=null;
  if(!draft&&!read()){main.textContent="Poste indisponible.";return}
  const s=data.state,d=current();
  if(!d&&!["list","forms","drivers","serverPorts","discover","manual","install"].includes(page))return render("list");
  if(prop&&!draft){
   draft={id,driver:d.driver,port:d.port,ports:structuredClone(s.ports)};
   selected=s.ports.findIndex(p=>p.name===d.port);
  }
  const serverView=["forms","serverPorts","drivers"].includes(page);
  main.classList.toggle("props",prop||serverView);
  if(trace&&serverView)send("view",{page});
  if(trace&&["list","manage","general","ports","advanced","preferences","discover","configure"].includes(page))
   send("view",{page,id:d?.id});
  const path='<div class="path">Bluetooth et appareils › '+(page==="list"?"Imprimantes et scanners":button("Imprimantes et scanners","list"))+
   (prop||page==="preferences"?" › "+button(d.name,"manage"):"")+'</div>';
  let body="";
  switch(page){
   case "forms":case "serverPorts":case "drivers":body=server(s);break;
   case "list":
    body='<div class="bar"><h1>Imprimantes et scanners</h1>'+button("+ Ajouter un appareil","discover","primary")+'</div><h2>Appareils installés ('+s.devices.length+')</h2>'+
     s.devices.map((x,i)=>row(x.name,label(data.devices[i]),"open:"+x.id,x.id===s.defaultId?"✓ Par défaut":"")).join("")+
     '<h2>Préférences de l’imprimante</h2><label class="toggle"><span class="grow">Laisser Windows gérer mon imprimante par défaut</span><span class="sub">'+(s.auto?"Activé":"Désactivé")+'</span><input id="auto" type="checkbox" role="switch" '+(s.auto?"checked":"")+'></label><h2>Paramètres associés</h2>'+row("Propriétés du serveur d’impression","","forms");
    break;
   case "manage":
    body='<div class="bar"><div><h1>'+esc(d.name)+'</h1><small>'+esc(label(device()))+'</small></div>'+
     (s.defaultId===id?'<span class="tag">✓ Par défaut</span>':s.auto?"Choix géré par Windows":button("Définir par défaut","default"))+'</div><h2>'+esc(d.name)+' paramètres</h2>'+
     row("Ouvrir la file d’attente d’impression",data.spool.paused.includes(id)?"En pause":"","queue")+
     row("Imprimer une page de test","","test")+
     row("Propriétés de l’imprimante","Général, ports et pilote","general")+row("Préférences d’impression","Papier, orientation et recto verso","preferences")+
     row("Paramètres de l’imprimante supplémentaire","Suspendre l’impression","extra")+
     (expanded?'<div class="bar panel">Impression'+button(data.spool.paused.includes(id)?"Reprendre":"Pause","pause")+'</div>':"")+
     '<footer>'+button("Supprimer","remove")+'</footer>';break;
   case "remove":
    body='<h1>Supprimer '+esc(d.name)+' ?</h1><p>Cette imprimante sera retirée uniquement de ce poste.</p>'+footer("manage","Supprimer","confirm");break;
   case "general":case "ports":case "advanced":body=properties(d);break;
   case "configure":case "addPort":{
    const p=page==="configure"?draft.ports[selected]:null;
    body='<div class="classic"><h1>'+(p?"Configurer le port TCP/IP":"Ajouter un port TCP/IP standard")+'</h1><div class="sheet">'+(p?field("Nom du port",p.name):input("Nom du port","portName"))+input("Adresse IP","ip",p?.ip)+field("Protocole","RAW")+input("Numéro de port","number",p?.number??9100,"number")+'</div>'+footer("ports","OK","savePort")+'</div>';break;
   }
   case "preferences":{
    const opts=choices(d.driver,device(),d.prefs.format);
    body='<h1>Préférences d’impression</h1><small>'+esc(d.name)+" · "+esc(d.driver)+'</small><div class="panel">'+
     [["format","Format du papier"],["orientation","Orientation"],["duplex","Impression"],["mode","Mode couleur"]].map(([k,t])=>select(t,k,opts[k],d.prefs[k])).join("")+'</div>'+footer("manage","Appliquer","prefs");break;
   }
   case "discover":
    items=query("discovery").items??[];
    body='<h1>Ajouter une imprimante</h1><h2>Appareils détectés sur le réseau</h2>'+
     (items.map((r,j)=>row(r.device.name,r.device.model+" · "+r.address,"detect:"+j)).join("")||"Aucune imprimante détectée.")+
     '<footer>'+button("Ajouter manuellement","manual","primary")+'</footer>';break;
   case "manual":
    body='<h1>Ajouter par adresse IP</h1><div class="panel">'+field("Type de périphérique","Périphérique TCP/IP")+input("Adresse IP","ip")+input("Nom de l’imprimante","name")+input("Nom du port","portName")+'</div>'+footer("discover","Suivant","next");break;
   case "install":
    body='<h1>Choisir un pilote</h1><div class="panel">'+field("Imprimante",proposal.name)+field("Modèle physique",label(proposal.device))+field("Nom du port",proposal.endpoint.name)+field("Adresse IP",proposal.endpoint.ip)+select("Pilote","driver",drivers,drivers.find(x=>proposal.device?.model.includes(x.split(" ").at(-1)))??drivers[3])+'</div>'+footer("discover","Installer","finish");break;
  }
  main.innerHTML=path+body;main.scrollTop=0;dirty();
 }
 function action(event){
  const el=event.target.closest("[data-do]");
  if(!el||el.disabled)return;
  const [op,n]=el.dataset.do.split(":"),j=Number(n);
  switch(op){
   case "selectPort":serverPort=j;return render("serverPorts",false);
   case "serverConfigure":{
    const port=data.state.ports[serverPort];
    const d=data.state.devices.find(d=>d.port===port?.name)??data.state.devices[0];
    if(!d)return;
    id=d.id;render("ports");selected=serverPort;return render("configure");
   }
   case "test":{
    const r=send("test",{id});
    if(r)notice.textContent=r.success?"Une page de test a été envoyée à l’imprimante.":r.message;
    return;
   }
   case "queue":return openQueue?.(id);
   case "extra":expanded=!expanded;return render("manage",false);
   case "pause":{
    const r=send("pause",{id,paused:!data.spool.paused.includes(id)});
    if(r?.success)render("manage",false);else if(r)notice.textContent=r.message;
    return;
   }
   case "preferences":{
    const device=current();
    if(!profileFor(device.driver))return render("preferences");
    send("view",{page:"preferences",id});
    return brotherDialog(shadow,device,{context:"prefs",commit:prefs=>{
     const result=send("preferences",{id,prefs},true);
     if(!result?.success){notice.textContent=result?.message||notice.textContent;return false}
     render("manage",false);
    }});
   }
   case "open":expanded=false;id=j;return render("manage");
   case "default":return save("default",{id},"manage");
   case "confirm":return save("remove",{id},"list");
   case "ok":case "apply":return save("properties",draft,op==="ok"?"manage":page);
   case "prefs":return save("preferences",{id,prefs:Object.fromEntries(["format","orientation","mode","duplex"].map(k=>[k,value(k)]))},"manage");
   case "pick":case "use":
    selected=j;
    if(op==="use")draft.port=draft.ports[j].name;
    render("ports",false);main.querySelector(op==="use"?".picked input":".picked").focus({preventScroll:true});main.querySelector(".picked").scrollIntoView({block:"nearest"});return;
   case "deletePort":{
    const name=draft.ports[selected].name;
    if(name===draft.port||data.state.devices.some(x=>x.port===name)){notice.textContent="Ce port est utilisé.";return}
    draft.ports.splice(selected,1);selected=draft.ports.findIndex(p=>p.name===draft.port);
    return render("ports",false);
   }
   case "probe":{
    const r=send("probe",{id,endpoint:draft.ports[selected]});
    if(r)notice.textContent=report(r);
    return;
   }
   case "savePort":{
    const add=page==="addPort",name=add?value("portName"):draft.ports[selected].name;
    const endpoint={name,ip:value("ip"),number:Number(value("number"))};
    if(!validPort(endpoint)){notice.textContent="Vérifiez le nom du port, l’adresse IPv4 et le numéro TCP (1 à 65535).";return}
    if(add){
     if(draft.ports.some(p=>p.name.toLowerCase()===name.toLowerCase())){notice.textContent="Ce nom de port existe déjà.";return}
     selected=draft.ports.length;draft.port=name;
    }
    draft.ports[selected]=endpoint;return render("ports",false);
   }
   case "detect":{
    const r=items[j];proposal={name:r.device.name,device:r.device,endpoint:{ip:r.address,name:"IP_"+r.address,number:9100}};
    return render("install");
   }
   case "next":{
    const endpoint={name:value("portName"),ip:value("ip"),number:9100};
    if(!validPort(endpoint)||!value("name")){notice.textContent="Vérifiez l’adresse IPv4 et les deux noms.";return}
    const r=send("probe",{endpoint});if(!r)return;
    proposal={name:value("name"),endpoint,device:r.device};
    return render("install");
   }
   case "finish":return save("install",{name:proposal.name,endpoint:proposal.endpoint,driver:value("driver")},"manage");
   default:render(op);
  }
 }
 main.addEventListener("click",action);
 main.addEventListener("keydown",e=>{if(e.key==="Enter"&&e.target.matches(".port"))action(e)});
 main.addEventListener("input",e=>{
  if(e.target.id==="portName")e.target.dataset.manual="1";
  if(e.target.id==="ip"&&get("portName")&&!get("portName").dataset.manual)get("portName").value="IP_"+value("ip");
 });
 main.addEventListener("change",e=>{
  if(e.target.id==="form")get("dimensions").textContent=["29,70 × 42,00 cm","21,00 × 29,70 cm","14,80 × 21,00 cm","21,59 × 27,94 cm"][e.target.selectedIndex];
  if(e.target.id==="auto"){
   const enabled=e.target.checked;e.target.checked=!enabled;save("automatic",{enabled},"list");
  }
  if(e.target.id==="driver"&&draft){draft.driver=value("driver");dirty()}
  if(e.target.id==="format"){
   const modes=choices(current().driver,device(),value("format")).duplex;
   get("duplex").closest("label").outerHTML=select("Impression","duplex",modes,value("duplex"));
  }
 });
 render("list");
 return {destroy(){observer.disconnect();host.remove()}};
}
