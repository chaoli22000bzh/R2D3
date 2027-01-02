import {scanViewer,paintScan} from "./scan-document.js";
import { paper as brotherPaper } from "./controlcenter4-ui.js";
import { style } from "./canon-style.js";
import { options as choices, defaults, smbPath } from "./canon-scan.js";
function surface(root) {
  const host = document.createElement("section");
  host.dataset.canon = "";
  root.append(host);
  const shadow = host.attachShadow({
    mode: "open"
  });
  shadow.innerHTML = '<style>' + style + '</style><div id="physical"></div><div class="wrap"><div id="moving"></div></div><dialog id="pop"></dialog>';
  const theme = () => host.toggleAttribute("data-dark", !!host.closest('[data-ctp-theme="dark"]'));
  const observer = new MutationObserver(theme);
  observer.observe(host.closest("[data-ctp-theme]") ?? document.documentElement, {
    attributes: true,
    attributeFilter: ["data-ctp-theme"]
  });
  theme();
  return {
    shadow,
    destroy() {
      observer.disconnect();
      host.remove();
    }
  };
}
const esc = x => String(x ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const paths = {
  home: 'M3 11 12 3 21 11V21H15V14H9V21H3Z',
  file: 'M5 2H15L20 7V22H5ZM14 2V8H20M8 12H16M8 16H15',
  mail: 'M2 5H22V19H2ZM2 5L12 13 22 5M2 19L9 11M22 19L15 11',
  usb: 'M7 8H17V20Q12 25 7 20ZM9 8V2H15V8M10 5V6M14 5V6M10 17H14',
  scan: 'M3 11H21V20H3ZM4 9 18 3 20 7M7 15H9M13 16H18',
  print: 'M6 8V3H18V8M5 18H2V8H22V18H19M6 14H18V22H6ZM17 11H19',
  pc: 'M2 3H22V17H2ZM12 17V21M7 21H17',
  cloud: 'M6 18A5 5 0 1 1 7 8A7 7 0 0 1 20 11A4 4 0 0 1 19 18Z',
  folder: 'M2 5H10L12 8H22V20H2ZM2 19L5 11H23L21 19',
  send: 'M2 10L22 2 14 22 11 13ZM11 13L22 2',
  book: 'M5 3H20V21H5ZM3 7H7M3 12H7M3 17H7M11 8H16M11 12H17',
  start: 'M12 2A10 10 0 1 1 11.99 2ZM10 8L16 12 10 16Z',
  stop: 'M4 4H20V20H4Z',
  list: 'M9 5H22M9 12H22M9 19H22M3 5H4M3 12H4M3 19H4',
  gear: 'M12 5A7 7 0 1 0 12.01 5M12 9A3 3 0 1 0 12.01 9M12 2V5M12 19V22M2 12H5M19 12H22M5 5L7 7M17 17L19 19M5 19L7 17M17 7L19 5',
  net: 'M8 2H16V9H8ZM2 16H10V22H2ZM14 16H22V22H14ZM12 9V12M6 16V12H18V16',
  eject: 'M3 15L12 4 21 15ZM3 19H21',
  eye: 'M2 12Q12 -3 22 12Q12 27 2 12ZM9 12A3 3 0 1 0 9.01 12'
};
const icon = (k, c = 'currentColor') => '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="' + c + '" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7"><path d="' + paths[k] + '"/></svg>';
const btn = (t, a, c = '', i = '') => '<button type="button" class="' + c + '" ' + (a ? 'data-action="' + a.replace(/[(]([^)]*)[)]$/, ":$1").replaceAll("'", "") + '"' : 'disabled') + '>' + (i ? icon(i) : '') + t + '</button>';
function paper(f) {
  if(f.document)return '<canvas class="paper" style="padding:0;height:auto" aria-label="Aperçu"></canvas>';
  if (!f.original) return '<div class="paper"></div>';
  return '<div class="paper"><b>'+esc(f.name)+'</b></div>';
}
export function maskPrefix(value){
  const octets=String(value).split(".");
  if(octets.length!==4||octets.some(x=>!/^(0|[1-9][0-9]{0,2})$/.test(x)||Number(x)>255))return null;
  const bits=octets.map(x=>Number(x).toString(2).padStart(8,"0")).join("");
  return /^1*0*$/.test(bits)?bits.lastIndexOf("1")+1:null;
}
export function mountCanon({
  physical,
  root,
  assembly,
  scanner,
  query,
  send
}) {
  const ui = surface(root),
    $ = q => ui.shadow.querySelector(q),
    modal = $("#pop");
  const state = () => query("winprint.canonState");
  const sharedOriginals = query("winprint.originals").status==="ok";
  const operation = (op, p) => send("winprint.canon" + op, p);
  let preview=false,previewIndex=0,group=null;
  let optionScreen="send",field,draft;
  function usbValid(){
    return kind!=="usb"||!selected?.spaceId||sticks.some(k=>k.id===selected.spaceId&&k.mount?.assetId===scanner&&!k.safe);
  }
  function removed(){
    clearTimeout(timer);
    pending=null;group=null;selected=null;target=-1;
    modal.close();error("Support retiré.");
  }
  let screen = "home",
    kind = "send",
    notice = "",
    readOnly = false,
    settings,
    auth,
    pending,
    lastAttempt,
    timer;
  let jobs = [],
    sticks = [],
    book = [],
    folders = [],
    target = -1,
    selected = null;
  const current = () => sticks.findIndex(k => k.mount?.assetId === scanner);
  const location = j => j?.to || j?.path || j?.label || sticks.find(k => k.id === j?.spaceId)?.name || j?.folderId || "";
  function defaultsForJob() {
    const names = state().jobs.map(j => j.name.split(".")[0]);
    let name = "Document",
      i = 1;
    while (names.includes(name)) name = "Document_" + ++i;
    const initial=sharedOriginals?query("winprint.originals").settings:defaults;
    settings = {
      ...Object.fromEntries(Object.keys(choices).map(k=>[k,initial[k]])),
      name
    };
  }
  function home() {
    if (pending) return cancel();
    kind = "send";
    showDigits=false;readOnly=false;group=null;preview=false;previewIndex=0;
    target = -1;
    selected = null;
    notice = "";
    defaultsForJob();
    move("home");
  }
  let picked=null;
  function move(s) {
    if(s==="book")picked=null;
    screen = s;
    canon();
  }
  function refresh() {
    const d = state();
    if (!d.jobs) return;
    jobs = d.jobs.map(j => ({
      ...j,
      title: j.spaceId ? "Lire et mémoriser" : j.folderId ? "Cloud Connector" : "Lire et Envoyer",
      status: {
        done: "Terminé",
        pending: "En cours",
        failed: "Échec",
        cancelled: "Annulé"
      }[j.status]
    }));
    sticks = (assembly.query({
      type: "storage.usb.list"
    }).spaces ?? []).filter(s => s.type === "usb").map(s => ({
      ...s,
      safe: s.id === d.ejected
    }));
    auth = query("cloud.status").identity;
    book = [...d.contacts.map(to => ({
      destination: "smtp",
      to
    })), ...(query("scan.smb.config").paths ?? []).map(path => ({
      destination: "smb",
      path
    }))];
    const key = sticks[current()];
    if(physical){
      const row=(name,value,control)=>'<div class="pw-row"><span><strong>'+name+'</strong><small>'+esc(value)+'</small></span>'+control+'</div>';
      physical.innerHTML=(sharedOriginals?"":row("Vitre du scanner",d.plate?"Original":"Aucun original",btn(d.plate?"Retirer":"Poser un original",pending?"":"toggleOriginal()")))+
        row(key?esc(key.name):"Clé USB",key?(key.safe?"Éjectée":"Insérée"):"Non insérée",key?btn("Retirer","removeKey()"):btn("Brancher","chooseKey()"));
      return;
    }
    $("#physical").innerHTML = (sharedOriginals?"":btn(d.plate ? "Retirer l’original de la vitre" : "Poser un original sur la vitre", pending ? "" : "toggleOriginal()")) + (key ? btn("Retirer la clé", "removeKey()") + esc(key.name) + (key.safe ? " · Éjectée" : "") : btn("Brancher une clé", "chooseKey()"));
  }
  function toggleOriginal() {
    operation("Original", {
      loaded: !state().plate
    });
    refresh();
  }
  function chooseKey() {
    dialog("Supports amovibles", sticks.map((k, i) => btn(esc(k.name) + (k.mount ? " · Occupée" : " · Libre"), k.mount ? "" : "plug(" + i + ")")).join("") || "Aucune clé disponible.");
  }
  function plug(i) {
    const asset = query("asset.get").asset;
    const port = asset?.ports.find(p => p.type === "usb-a" && !p.connectedCableIds?.length);
    modal.close();
    const r = send("storage.usb.mount", {
      spaceId: sticks[i].id,
      portId: port?.id
    });
    notice = r.success ? "Support mémoire disponible." : r.message;
    canon();
  }
  function removeKey() {
    if (!sticks[current()]?.safe) return dialog("Retrait du support", "Le support n’a pas été éjecté.", btn("Annuler", "modal.close()") + btn("Retirer", "unplug()"));
    unplug();
  }
  function unplug() {
    modal.close();
    const k = sticks[current()];
    if (k) send("storage.usb.remove", {
      spaceId: k.id
    });
    if(screen==="error")return;
    if (pending?.spaceId) {
      clearTimeout(timer);
      pending = null;
      notice = "Support retiré.";
      move("error");
    } else canon();
  }
  function eject() {
    dialog("Retirer support", esc(sticks[current()]?.name), btn("Annuler", "modal.close()") + btn("Supprimer", "safe()", "primary"));
  }
  function safe() {
    modal.close();
    const r = operation("Eject", {
      spaceId: sticks[current()]?.id
    });
    if(r.success){notice="";selected=null;target=-1;return move("safe")}
    notice=r.message;
    canon();
  }
  function brief() {
    dialog("Aide", esc(query("asset.get").asset?.model));
  }
  function dialog(title, html, actions = btn('Fermer', 'modal.close()', 'primary')) {
    modal.innerHTML = '<article><h2>' + esc(title) + '</h2>' + html + '</article><footer>' + actions + '</footer>';
    if (!modal.open) modal.showModal();
    modal.scrollTop = 0;
  }
function tileIcon(k){
const paper='<path d="M10 15L50 9 57 53 18 61Z" fill="#ddd" stroke="#aaa"/><path d="M12 12L49 6 55 51 18 58Z" fill="url(#white)"/><path d="M17 20l28-5m-27 10 28-5m-27 11 28-5m-27 10 28-5m-27 10 25-5" stroke="#849aae" stroke-width="1.8"/>'
const crate='<path d="M3 32L29 18 66 29 38 46Z" fill="#733d0d"/><path d="M3 32L38 44 38 67 5 54Z" fill="url(#gold)"/><path d="M38 44L66 29 63 50 38 67Z" fill="#ce8418"/><path stroke="#fff4af" stroke-width="2" fill="none" d="M3 32L38 44 66 29"/>'
const plane='<path fill="#3c7411" d="M4 23L65 5 48 53 33 41 22 51 22 34Z"/><path fill="url(#green)" d="M3 22L65 5 47 50 30 35 63 7 22 32Z"/><path fill="#b0ea64" d="M3 22L65 5 22 32Z"/><path fill="#60a119" d="M22 32L64 6 28 35 22 51Z"/>'
const monitor='<path fill="#7b848e" d="M20 61L31 52V41H42V53L52 61Z"/><rect x="7" y="12" width="56" height="36" rx="3" fill="url(#white)" stroke="#686f71" stroke-width="3"/><path d="M11 16H59V44H11Z" fill="#3881af"/><path d="M11 16H59L11 38Z" fill="#a2d4f5"/>'
let shapes={
copy:'<g transform="translate(9 -1) rotate(12 30 30)">'+paper+'</g><g transform="translate(1 5) rotate(-12 29 29)">'+paper+'<path d="M12 12L49 6 51 23 14 29Z" fill="#3981c9"/><path d="M14 15L47 10" stroke="#c4e7fc"/></g>',
print:'<path d="M3 29L33 13 67 29V38L37 60 3 39Z" fill="#888"/><path d="M3 29L33 13 67 29 37 50Z" fill="url(#white)"/><path d="M16 28L36 18 56 28 35 40Z" fill="#39414a"/><path d="M19 11L43 4 54 28 31 37Z" fill="#f3f5f6" stroke="#bbb"/><path d="M22 40L42 31 61 43 40 56Z" fill="#eee" stroke="#aaa"/><path stroke="#999" d="M29 40L43 34M34 43L48 37M39 46L53 40"/>',
send:plane,save:crate+'<g transform="translate(11 4) scale(.71) rotate(19 30 30)">'+paper+'</g><path fill="url(#green)" d="M41 3H51V16H59L46 29 33 16H41Z"/>',
file:'<path fill="#c14d22" d="M10 10L50 4 57 37 15 43Z"/><path fill="#6aad29" d="M18 18L60 10 62 37 20 46Z"/><g transform="translate(6 7) scale(.72)">'+paper+'</g>'+crate,
book:'<g transform="rotate(-22 36 36)"><rect x="14" y="11" width="42" height="53" rx="3" fill="#63321f"/><rect x="15" y="10" width="40" height="49" rx="3" fill="#fff"/><rect x="13" y="6" width="41" height="50" rx="3" fill="url(#red)"/><path d="M20 7V54M26 18H48M26 22H42" stroke="#e89c7a" stroke-width="2"/></g>',
touch:'<rect x="6" y="32" width="38" height="25" rx="4" fill="url(#white)" stroke="#666"/><ellipse cx="25" cy="43" rx="11" ry="7" fill="#da4726"/><path d="M65 13L46 8Q39 7 34 14L18 37Q16 45 24 42L38 29Q39 41 49 34L64 24Z" fill="#efb570" stroke="#b27237" stroke-width="2"/>',
mobile:'<g transform="rotate(18 32 30)"><rect x="14" y="3" width="36" height="62" rx="5" fill="#495765"/><rect x="17" y="9" width="30" height="46" fill="#8ec6e1"/><circle cx="32" cy="60" r="3" fill="white"/></g>',personal:crate+'<circle cx="48" cy="13" r="10" fill="#f3bd75"/><path d="M34 39Q33 20 47 23Q63 20 62 39Z" fill="#4284c3"/>',me:monitor,cloud:'<path fill="#62b5e3" d="M15 54C-4 49 0 26 15 26C18 1 50 3 52 26C72 25 76 54 54 54Z"/>'}
let id='ico'+(++tileIcon.num)
return '<svg viewBox="0 0 70 70" aria-hidden="true"><defs>'+Object.entries({white:['#fff','#b7c1c6'],gold:['#fff183','#e39a17'],red:['#ce5a34','#79311e'],green:['#c9ef49','#519607']}).map(([n,a])=>'<linearGradient id="'+id+n+'" x2="1" y2="1"><stop stop-color="'+a[0]+'"/><stop offset="1" stop-color="'+a[1]+'"/></linearGradient>').join('')+'</defs>'+shapes[k].replaceAll('url(#','url(#'+id)+'</svg>'
}
tileIcon.num=0
  // Seuls le filtre et la sélection appartiennent à la vue.
  let category="print",journal=false,chosen=null,filterPrint=false;
  function printRows(){
    const rows=query("print.jobs").jobs??[];
    return rows.map((j,i)=>({...j,order:j.readyOrder??i})).filter(j=>journal?
      ["imprime","annule","erreur"].includes(j.status):["en_cours","en_attente","erreur"].includes(j.status))
      .sort((a,b)=>journal?b.order-a.order:
        Number(b.status==="en_cours")-Number(a.status==="en_cours")||
        Number(a.security?.released===false)-Number(b.security?.released===false)||a.order-b.order);
  }
  function rows(){
    return category==="print"?printRows():jobs.filter(j=>(category==="store")===!!j.spaceId).reverse();
  }
  function selectTask(i){chosen=rows()[i]?.id;canon()}
  function section(i){category=["print","send","store"][i];journal=i!==0;chosen=null;move("status")}
  function logView(i){journal=!!i;chosen=null;move("status")}
  function taskStatus(j){
    if(j.security?.released===false)return "En attente du PIN";
    if(journal)return ["imprime","Terminé"].includes(j.status)?"OK":j.status==="En cours"?j.status:"NG";
    return ({en_cours:"Impression",en_attente:"En attente",erreur:"Erreur"})[j.status]||j.status;
  }
  function taskAction(op){
    const j=printRows().find(x=>x.id===chosen);
    if(!j||journal||category!=="print")return move("status");
    const r=send("print."+op,{jobId:j.id});
    chosen=null;notice=r.success?"":r.message;move("status");
  }
  function querySource(id){return assembly.query({type:"asset.get",targetId:id}).asset?.name}
  function monitor(){
    const list=rows(),j=list.find(v=>v.id===chosen),printing=category==="print";
    const active=printing&&!journal&&j&&j.security?.released!==false;
    const cancellable=active&&["en_attente","en_cours"].includes(j.status);
    const cancelButton=btn("Annuler",cancellable?"move('cancelTask')":"");
    const close=btn("Fermer","move('status')");
    if(screen!=="status"&&j){
      const label=esc(printing?j.document:j.name);
      if(screen==="cancelTask")return menu("Annuler la tâche ?",label,btn("Non","move('status')")+btn("Oui","taskAction('cancel')"),"web");
      if(screen==="priority"){
        const current=list.find(x=>x.status==="en_cours");
        return menu("Interruption/Imp. priorit.",btn("Interrompre et imprimer",current&&!current.interrupting?"taskAction('interrupt')":"")+btn("Impression avec priorité","taskAction('priority')"),close,"web");
      }
      return menu("Détails",label+"<br>"+esc(taskStatus(j))+"<br>"+esc(printing?j.pages+" page(s) · "+(querySource(j.sourceAssetId)??""):location(j))+"<br>"+(printing&&j.status==="annule"?"Impression annulée.":esc(j.error)), (cancellable?cancelButton:"")+close,"web");
    }
    const cat=["Copie/Impression","Envoi","Mémoriser"].map((t,i)=>btn(t,"section("+i+")",category===["print","send","store"][i]?"yellow":"")).join("");
    const commands=(printing?btn("Statut tâches","logView(0)",!journal?"yellow":""):"")+btn("Journal des tâches","logView(1)",journal?"yellow":"")+
      (printing&&!journal?'<select id="jobFilter" aria-label="Type de tâche"><option>Tous</option><option '+(filterPrint?'selected':'')+'>Imprimer</option></select>':'');
    const items=list.map((v,i)=>btn("<span>"+esc(printing?v.document:v.name)+"</span><span>"+esc(taskStatus(v))+"</span>","selectTask("+i+")","fileRow task "+(v.id===chosen?"yellow":""))).join("");
    return menu(cat,'<div class="row">'+commands+'</div><div class="tasks">'+(items||"Aucune tâche.")+'</div>',
      btn("Détails",j?"move('task')":"")+(printing&&!journal?cancelButton+btn("Interruption/Imp. priorit.",active&&j.status==="en_attente"?"move('priority')":""):"")+btn("Fermer","home()"),"web");
  }
  const configMenus={
    reg:["Réglages/Enregistrement","home","prefs","functions"],prefs:["Préférences","reg","net"],
    net:["Réseau","prefs","tcp"],tcp:["Réglages TCP/IP","net","ip"],ip:["Réglages IPv4","tcp","address"],
    address:["Réglages adresse IP","ip"],functions:["Réglages de fonction","reg","trans"],
    trans:["Envoi","functions","mail"],mail:["Réglages E-mail","trans","smtp"],smtp:["Réglages de communication","mail"]
  };
  const maskText=n=>Number.isInteger(n)?[0,8,16,24].map(i=>256-2**(8-Math.max(0,Math.min(8,n-i)))).join("."):"";
  function addressPort(){
    const a=query("asset.get").asset;
    return a.ports.find(p=>["ethernet-rj45","ethernet-fibre","wifi"].includes(p.type)&&a.interfaceIpv4?.[p.id])??
      a.ports.find(p=>["ethernet-rj45","ethernet-fibre","wifi"].includes(p.type));
  }
  function configPage(){
    const [title,parent,...subs]=configMenus[screen];
    const input=(key,label,value,type="text")=>'<label>'+label+'<input autocomplete="off" type="'+type+'" id="'+key+'" value="'+esc(value)+'"></label>';
    let fields=subs.map(sub=>btn(configMenus[sub][0],"configOpen('"+sub+"')","fileRow")).join("");
    if(screen==="address"){
      const port=addressPort();
      if(port){
       const v=query("asset.get").asset.interfaceIpv4?.[port.id]??{};
       fields='<label>DHCP<input id="dhcp" type="checkbox" '+(v.mode==="dhcp"?"checked":"")+'></label>'+
        input("ip","Adresse IP",v.address)+input("mask","Masque de sous-réseau",maskText(v.prefix))+input("gateway","Adresse de passerelle",v.gateway);
      }
    }
    if(screen==="smtp"){
      const c=query("scan.smtp.config").config;
      if(c)fields=input("host","Serveur SMTP",c.host)+input("sender","Adresse E-mail",c.email)+input("portNumber","Port",c.port)+input("user","Identifiant",c.username)+input("smtpPass","Mot de passe","","password")+
       '<label>Sécurité<select id="security">'+["starttls","ssl","none"].map(v=>'<option '+(v===c.security?"selected":"")+'>'+v+'</option>').join("")+'</select></label>';
    }
    return menu(title,fields||"Indisponible",back(parent)+(!subs.length&&fields?btn("OK","applyConfig()","green"):""),"web");
  }
  function configOpen(k){
    if(k==="address")send("winprint.network");
    move(k);
  }
  function applyConfig(){
    const value=k=>$("#"+k).value.trim();
    let result;
    if(screen==="address"){
      const port=addressPort(),old=query("asset.get").asset.interfaceIpv4?.[port.id],dhcp=$("#dhcp").checked;
      const prefix=maskPrefix(value("mask"));
      if(!dhcp&&(prefix===null||prefix<1||prefix>30))return dialog("Réglages IPv4","Masque de sous-réseau incorrect.");
      const configuration={status:old?.status??(port.connectedCableIds?.length?"connected":"disconnected"),
        mode:dhcp?"dhcp":"static",address:dhcp?null:value("ip"),prefix:dhcp?null:prefix,
        gateway:dhcp?null:value("gateway")||null,dns:dhcp?[]:old?.dns??[]};
      result=send("network.ipv4.set",{portId:port.id,configuration});
    }else if(screen==="smtp"){
      const config=query("scan.smtp.config").config;
      result=send("scan.smtp.configure",{email:value("sender"),host:value("host"),port:value("portNumber"),
       security:value("security"),username:value("user"),password:$("#smtpPass").value||config.password});
    }else return;
    if(!result.success)return dialog("Réglages",esc(result.message||"Configuration incorrecte."));
    move(configMenus[screen][1]);
  }
  function keypad(){
    return '<div class="digits">'+["1","2","3","4","5","6","7","8","9","*","0","#"].map((v,i)=>btn(v+"<small>"+(["","ABC","DEF","GHI","JKL","MNO","PQRS","TUV","WXYZ"][i]||"")+"</small>","digit("+i+")","blk")).join("")+'</div>';
  }
  let focusInput;
  ui.shadow.addEventListener("focusin",e=>{if(e.target.matches("input:not([type=checkbox])"))focusInput=e.target});
  ui.shadow.addEventListener("change",e=>{if(e.target.id==="jobFilter")filterPrint=!!e.target.selectedIndex});
  function digit(i){
    if(!focusInput?.isConnected||focusInput.disabled)return;
    const v=focusInput;
    if(i===12)v.value="";
    else if(v.type==="email")v.value+="123456789*0#"[i];
    else v.setRangeText("123456789*0#"[i],v.selectionStart,v.selectionEnd,"end");
    v.focus();
  }
  let showDigits=false;
  function rail(){
    const home=screen==="home";
    const header='<div class="headkeys">'+btn('⚙<br>Réglages/<br>Enregistr.',pending||group?"":"move('reg')","blk")+btn(auth?"Déconnexion":"Connexion",auth?"logout()":"","blk")+btn("Accueil","home()","blk","home")+'</div>';
    const stop=btn('Arrêt <i>■</i>',pending||group?"cancel()":"","stop blk");
    const history=jobs.slice(-4).reverse().map(j=>'<div class="entry"><div>'+esc(j.name)+'</div><div>'+tileIcon(j.spaceId?"save":"send")+esc(j.title)+'</div><div>'+esc(location(j))+'</div></div>').join("");
    const start=screen==="more"?"nextPage()":["send","setup"].includes(screen)?"startScan()":"";
    const body=home&&!showDigits?'<div class="timeline">Chronologie　⌃</div><div class="entries">'+history+'</div>'+stop:
      keypad()+'<div class="clear">'+btn("C","digit(12)","blk")+btn("◩ Réinitialiser","home()","blk")+'</div><div class="actionkeys">'+btn("Début<span aria-hidden=true>◈</span>",start,"start")+stop+'</div>';
    return '<div class="rail">'+header+body+'<div class="keyfoot">'+btn("123",home?"toggleKeys()":"")+'</div></div>';
  }
  function toggleKeys(){showDigits=!showDigits;canon()}

  const tile=(k,t,a)=>btn(tileIcon(k)+'<span>'+t+'</span>',a,'tile');
  function homePanel(){
    const cloud=state().cloud;
    return '<div class="homegrid home">'+tile("copy","Copie","")+tile("print","Imprimer","")+tile("send","Lire et<br>Envoyer","sendMenu()")+
      tile("save","Lire et<br>mémoriser","move('store')")+tile("file","Accès fich.<br>enregistrés","browseUsb(true)")+
      (cloud?tile("cloud","Cloud<br>Connector","cloud()"):tile("book","Carnet<br>d’adresses",""))+'<div class="dots">‹　　 ━━━　　 ›</div></div>';
  }
  function sendMenu() {
    selected=null;notice='';kind = 'send';
    target = -1;
    move('send');
  }
  function browseUsb(view = false) {
    readOnly = view;
    kind = 'usb';
    move('browse');
  }
  function menu(t, html, actions = '', cls = 'send') {
    return '<section class="surface ' + cls + '"><div class="row">' + t + '</div><div class="box">' + html + '</div><div class="runbar">' + actions + '</div></section>';
  }
  const back = (where = 'home') => btn('Annuler', where === 'home' ? 'home()' : "move('" + where + "')");
  const fr = (t, a, i) => btn(t, a, 'fileRow', i);
  function canon() {
    refresh();
    let isHome = screen === 'home',
      title = isHome ? 'Accueil' : readOnly && ['browse', 'usb'].includes(screen) ? 'Accès fich. enregistrés' : screen === 'store' || screen === 'browse' || screen === 'usb' ? 'Lire et mémoriser' : screen === 'status' ? 'Suivi statut' : kind === 'cloud' ? 'Cloud Connector' : kind === 'usb' ? 'Lire et mémoriser' : 'Lire et Envoyer',
      idx = current();
    if(Object.hasOwn(configMenus,screen))title="Réglages/Enregistrement";
    if(["status","cancelTask","priority","task"].includes(screen))title="Suivi statut/Annulation";
    if(["safe","safe2"].includes(screen))title="Support mémoire";
    $('#moving').innerHTML = '<div class="bevel"><div id="screen"><div class="panel"><div class="face"><header class="top">'+
      btn(title,'home()','ttl',isHome?'home':screen==='send'?'send':kind==='usb'?'folder':'list')+
      (isHome?btn("Réglages<br>personnels","","mini","list")+btn("Réglages<br>partagés","","mini","list"):"")+
      '<span class="hamb">☰</span></header>'+display()+'<footer>'+
      btn('Suivi statut/Annulation',group||pending?'':'statusPanel()','','list')+
      '<span class="grow">'+esc(notice)+'</span>'+
      (idx>=0&&!sticks[idx].safe?btn('Retirer support',group||pending?'':'eject()','','eject'):'')+
      '<span class="clock">'+new Date().toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"})+'</span></footer></div>'+rail()+'</div></div></div>';
    if(screen==="preview"&&pending?.document){
      const canvas=$("canvas.paper");
      if(canvas)paintScan(canvas,pending.document.pages[previewIndex],pending.document.settings);
    }
  }
  function statusPanel() {
    if (pending) return;
    section(0);
  }
  function display() {
    let u = current(),
      ok = u >= 0 && !sticks[u].safe;
    if(Object.hasOwn(configMenus,screen))return configPage();
    if(["status","cancelTask","priority","task"].includes(screen))return monitor();
    switch (screen) {
      case 'home':
        return homePanel();
      case 'safe':
        return menu("Support mémoire","Retirez le support mémoire.",btn("OK",u<0?"move('safe2')":""));
      case 'safe2':
        return menu("Support mémoire","Le support mémoire a été retiré.",btn("OK","home()"));
      case 'store':
        return menu('Choisir un emplacement de mémorisation.', fr('Boîte aux lettres', '', 'mail') + fr('Réseau', '', 'net') + fr('Support mémoire', "browseUsb()", 'usb'), back(), 'mem');
      case 'browse':
        return menu('Support mémoire', ok ? fr(esc(sticks[u].name), "selectUSB()", 'usb') : '<p>Aucun support mémoire disponible.</p>', back(), 'mem');
      case 'usb':
        return menu('Support mémoire　 /　' + esc(sticks[u]?.name), ok ? '<div class="hint">Nom　　　　　　　　　　　　　　Type</div>' + jobs.filter(f => f.spaceId === sticks[u].id && f.status === "Terminé").map(f => fr(esc(f.name), 'onDevice(' + f.id + ')', 'file')).join('') : 'Support mémoire non disponible.', back('browse') + (readOnly ? '' : btn('Lire', ok ? 'readUSB()' : '', 'yellow', 'scan')), 'mem');
      case 'send':
      case 'setup':
        return setupPanel();
      case "book":
        return menu("Carnet d’adresses",book.map((b,i)=>btn(esc(location(b)),"selectDest("+i+")","fileRow"+(location(b)===picked?" yellow":""),b.to?"mail":"folder")).join("")||"Aucun destinataire.",
          back("send")+btn("OK",picked?"confirmDest()":""));
      case 'new':
        return menu('Nouveau destinataire', fr('E-mail', "move('email')", 'mail') + fr('Fichier', "move('smb')", 'folder'), back('send'));
      case 'email':
        return menu('E-mail', '<label>Adresse e-mail<input id="address" type="email" placeholder="nom@domaine.test"></label>', back('new') + btn('OK', 'enterMail()', 'green'));
      case 'smb':
        return menu('Fichier', '<label>Protocole<select><option>Windows (SMB)</option></select></label><label>Nom d’hôte<input id="server" placeholder="Nom du serveur"></label><label>Chemin du dossier<input id="share"></label><p class="hint">Compte de service enregistré sur le périphérique.</p>', back('new') + btn('OK', 'enterShare()', 'green'));
      case "login":
        return menu("Cloud Connector", '<div class="stack center grow">' + icon("cloud") + '<h2>Stockage Cloud</h2>' + (state().cloud ? esc(state().cloud.login) : '<label>URL<input id="url"></label><label>Compte<input id="login"></label>') + '<label>' + (state().cloud ? "Code NIP" : "Mot de passe") + '<input id="pin" type="password" autocomplete="off"></label></div>', back() + btn("Connexion", "signIn()", "green"), "web");
      case "cloud":
        return menu("Stockage Cloud　 /　" + esc(auth?.label), folders.map((f, i) => fr(esc(f.path) + "　 ›", "cloudFolder(" + i + ")", "folder")).join("") || "Aucun dossier disponible.", btn("Fermer la session", "logout()"), "web");
      case "cfolder":
        return menu("Stockage Cloud　 /　" + esc(selected.label), jobs.filter(j => j.accountId === auth?.accountId && j.folderId === selected.folderId && j.status === "Terminé").map(j => fr(esc(j.name), "onDevice(" + j.id + ")", "file")).join("") || "Dossier vide.", back("cloud") + btn("Numériser ici", "setup()", "green", "scan"), "web");
      case 'options':
        return tactile("Options",btn("Prévisualisation","togglePreview()",preview?"yellow":"")+settingKeys(),btn("Fermer","returnOptions()"));
      case 'choice':
        return tactile(titles[field],choices[field].map((x,i)=>btn(esc(x),allowed(field,x)?"chooseSetting("+i+")":"",draft===x?"yellow":"")).join(""),
          btn("Annuler","returnOptions()")+btn("OK","saveChoice()","green"));
      case 'filename':
        return menu("Nom de fichier",'<input id="fname" maxlength="48" value="'+esc(settings.name)+'">',
          btn("Annuler","returnOptions()")+btn("OK","saveName()","green"),tone());
      case 'previous':
        return menu("Réglages précédents",historyRows()||"Aucun réglage précédent.",btn("Fermer","returnOptions()"));
      case 'more':
        return menu("Appuyer sur [Début] pour lire l’original suivant.",'<div class="center stack grow">Originaux lus · '+group.count+'</div>',
          btn("Annuler","cancel()")+
          btn(kind==="usb"?(preview?"Prévisualisation":"Début mémo."):(preview?"Prévis. et envoyer":"Début envoi"),"commitPages()","green"),tone());
      case 'running':
        return menu('Lecture de l’original', '<div class="center stack grow">' + icon('scan') + '<p>Lecture en cours…</p><progress></progress></div>', btn('Arrêt', 'cancel()', '', 'stop'),tone());
      case 'preview':
        return menu('Prévisualisation · '+(previewIndex+1)+' / '+(pending.document?.pages.length??1), '<div class="preview grow">' + paper(pending, 0) + '<div class="space">' + esc(pending.name) + '<p>' + esc(location(selected)) + '</p></div></div>', btn('Annuler', 'cancel()') + btn('Précédente',previewIndex?'previewPage(-1)':'')+btn('Suivante',previewIndex+1<(pending.document?.pages.length??1)?'previewPage(1)':'')+btn(kind === 'usb' ? 'Début mémo.' : 'Début envoi', 'deliver()', 'green'), kind === 'cloud' ? 'web' : kind === 'usb' ? 'mem' : 'send');
      case 'writing':
        return menu('Traitement en cours', '<div class="center stack grow">' + icon('file') + '<p>' + esc(pending.name) + '</p><progress></progress></div>', btn('Arrêt', 'cancel()', '', 'stop'),tone());
      case 'done':
      case 'error':
        return menu(screen === 'done' ? 'Tâche terminée' : 'Erreur', '<div class="center stack grow">' + icon(screen === 'done' ? 'file' : 'stop') + '<h2>' + esc(notice) + '</h2><p>' + esc(lastAttempt?.name) + '</p></div>', btn('OK', 'home()', 'green'), kind === 'cloud' ? 'web' : kind === 'usb' ? 'mem' : 'send');
    }
  }
  function selectUSB() {
    move('usb');
  }
  function readUSB() {
    kind = "usb";
    target = 0;
    selected = {
      destination: "usb_key",
      spaceId: sticks[current()]?.id
    };
    move("setup");
  }
  function choose(b) {
    notice='';
    if (!b) return;
    target = 0;
    selected = b;
    move("send");
  }
  function selectDest(i) {
    picked=location(book[i]);canon();
  }
  function confirmDest(){
    choose(book.find(b=>location(b)===picked));
  }
  function enterMail() {
    const a = $("#address");
    if (a.value && a.reportValidity()) choose({
      destination: "smtp",
      to: a.value.trim()
    });
  }
  function enterShare() {
    const host = $("#server").value,
      folder = $("#share").value;
    choose({
      destination: "smb",
      path: smbPath(host, folder) ?? "",
      label: host + " / " + folder
    });
  }
  function cloud() {
    kind = "cloud";
    refresh();
    if (!auth) return move("login");
    const r = query("cloud.folders");
    folders = r.folders ?? [];
    move("cloud");
  }
  function signIn() {
    const cfg = state().cloud ?? {
      login: $("#login").value,
      url: $("#url").value
    };
    const r = send("cloud.authenticate", {
      ...cfg,
      password: $("#pin").value
    });
    $("#pin").value = "";
    if (!r.success) return dialog("Cloud Connector", "Connexion impossible.");
    cloud();
  }
  function cloudFolder(i) {
    target = i;
    selected = {
      destination: "cloud",
      folderId: folders[i].id,
      label: folders[i].path
    };
    move("cfolder");
  }
  function setup() {
    move("setup");
  }
  function logout() {
    if (!pending) {
      send("cloud.disconnect");
      home();
    }
  }
  function details() {
    dialog("Détails", esc(location(selected)));
  }
  function setupPanel() {
    let send = screen === 'send',
      empty = target === -1;
    const dest=(k,label,action="")=>btn(tileIcon(k)+label,action);
    let body=send&&empty?'<div class="choices">'+dest("book","Carnet<br>d’adresses","move('book')")+
      dest("touch","1 touche","move('book')")+dest("send","Nouv.<br>destinataire","move('new')")+
      dest("mobile","Portail<br>mobile")+dest("personal","Dossier<br>personnel")+dest("me","Me l’envoyer")+'</div>' : '<div class="address"><div class="caption">' + (send ? 'Nom　　　Destinataire' : 'Emplacement') + '</div><div class="target">' + icon(kind === 'usb' ? 'usb' : selected?.to ? 'mail' : 'folder') + '　' + esc(location(selected)) + '</div></div>';
    let opt = (t, v, i = 'file') => btn('<span><small>' + t + '</small>' + esc(v) + '</span>', 'pick('+Object.values(titles).indexOf(t)+')', 'option', i);
    return '<section class="surface ' + (send ? 'send' : kind === 'usb' ? 'mem' : 'web') + '"><div class="row">' + (empty ? 'Spécifier les destinataires.' : 'Placer les originaux.') + '</div><div class="cols"><div class="stack">' + body + (send ? '<div class="row">' + btn('Spécifier destinataires', "move('book')", empty?'yellow':'') + btn('Détails', empty ? '' : 'details()') + btn('Suppr. dest.', empty ? '' : 'sendMenu()') + '</div>' : '') + btn('Nom de fichier　 ' + esc(settings.name), 'filename()') + '</div><div class="stack">' + (send?'<div class="row favorites">'+btn('Réglages précédents','previous()')+btn("Réglages favoris","")+'</div>':'') + opt('Choisir couleur', settings.color, 'eye') + opt('Résolution (ppp)', settings.dpi + ' × ' + settings.dpi + ' ppp', 'scan') + opt('Format de lecture', settings.size) + opt('Format de fichier', settings.format) + opt('Original', settings.sides, 'book') + btn('Options', 'options()', 'green') + '</div></div><div class="runbar">' + back() + '</div></section>';
  }
  const titles={color:"Choisir couleur",dpi:"Résolution (ppp)",size:"Format de lecture",format:"Format de fichier",sides:"Original"};
  const tone=()=>kind==="usb"?"mem":kind==="cloud"?"web":"send";
  function tactile(title,keys,actions){
    return menu(title,'<div class="choices">'+keys+'</div>',actions,tone());
  }
  function allowed(k,v){
    if(!sharedOriginals)return k!=="sides"||v==="Recto";
    const {capabilities:c}=query("winprint.originals");
    return !(k==="dpi"&&v>c.maxDpi||k==="size"&&!c.sizes.includes(v)||k==="sides"&&v!=="Recto"&&!c.duplex);
  }
  function settingKeys(){
    return Object.keys(choices).map((k,i)=>btn(titles[k]+"<br>"+esc(settings[k]),"pick("+i+")")).join("");
  }
  function options(){operation("Options");optionScreen=screen;move("options")}
  function returnOptions(){move(optionScreen)}
  function togglePreview(){preview=!preview;canon()}
  function pick(i){
    if(screen!=="options")optionScreen=screen;
    field=Object.keys(choices)[i];draft=settings[field];move("choice");
  }
  function chooseSetting(i){draft=choices[field][i];canon()}
  function saveChoice(){if(allowed(field,draft))settings[field]=draft;returnOptions()}
  function filename(){optionScreen=screen;move("filename")}
  function saveName(){
    const input=$("#fname"),value=input.value.trim();
    if(!value||/[\/:*?"<>|,]/.test(value)||value.endsWith(".")){
      input.setCustomValidity("Nom de fichier incorrect.");input.reportValidity();input.oninput=()=>input.setCustomValidity("");return;
    }
    settings.name=value;returnOptions();
  }
  function previous(){optionScreen=screen;move("previous")}
  function historyRows(){
    return jobs.filter(j=>j.to||j.path).slice(-3).reverse().map(j=>
      fr(esc(location(j))+" · "+esc(j.settings.format)+" · "+j.settings.dpi+" ppp","recall("+j.id+")",j.to?"mail":"folder")).join("");
  }
  function recall(id){
    const j=jobs.find(x=>x.id===id);if(!j)return;
    settings={...j.settings,name:settings.name};
    choose(j.to?{destination:"smtp",to:j.to}:{destination:"smb",path:j.path});
  }
  function previewPage(step){
    previewIndex=Math.max(0,Math.min(previewIndex+step,(pending.document?.pages.length??1)-1));canon();
  }
  function onDevice(id) {
    const j = jobs.find(j => j.id === id);
    if(j?.document){
      dialog(j.name,'<div class="scan-book"></div>');
      scanViewer(modal.querySelector(".scan-book"),j.document);
    }else if (j) dialog(j.name, paper(j));
  }
  function error(msg) {
    notice = msg || "Opération impossible.";
    pending = null;
    move("error");
  }
  function startScan(){if(!selected){notice="Spécifier les destinataires.";return canon()}notice="";group=null;capture(false)}
  function nextPage(){capture(true)}
  function capture(append){
    if(pending||!selected)return;
    if(!usbValid())return removed();
    if(state().hardware?.lid)return dialog("Lecture","Refermer le chargeur.");
    if(!sharedOriginals)return launch();
    const originals=query("winprint.originals");
    const source=append?"plate":originals.positions.adf.length||!originals.capabilities.plate?"adf":"plate";
    const {name,...cfg}=settings;
    const r=send("winprint.acquire",{revision:originals.revision,settings:{...cfg,source},
      ...(append?{appendTo:group.revision}:{})});
    if(!r.success)return error(r.message);
    const revision=r.detail033.after.revision;
    if(source==="plate"){
      group={revision,count:(group?.count??0)+1};move("more");return;
    }
    launch(revision);
  }
  function commitPages(){if(group)launch(group.revision)}
  function launch(acquisition){
    if(!usbValid())return removed();
    const {name,...cfg}=settings;
    const series=group;group=null;previewIndex=0;
    const r = operation("Start", {
      ...(sharedOriginals?{acquisition}:{}),...(series?{seriesEnd:series.revision}:{}),
      ...selected,
      settings: cfg,
      name
    });
    lastAttempt = state().jobs.at(-1);
    if (!r.success) return error(r.message);
    pending = lastAttempt;
    move("running");
    timer=setTimeout(()=>{if(!usbValid())return removed();if(preview)move("preview");else deliver()},640);
  }
  function deliver() {
    if(!pending||!["running","preview"].includes(screen))return;
    if(!usbValid())return removed();
    move("writing");
    timer = setTimeout(() => {
      if(!pending||!usbValid())return removed();
      const r = send("scan.submit", {
        canonId: pending.id
      });
      if (!r.success) {
        if (state().jobs.at(-1)?.status === "pending") operation("Cancel", {
          id: pending.id
        });
        return error(r.message);
      }
      notice = r.message;
      pending = null;
      move("done");
    }, 540);
  }
  function cancel() {
    clearTimeout(timer);
    if (pending) operation("Cancel", {
      id: pending.id
    });
    pending = null;
    home();
  }
  function stopJob() {
    if (pending) cancel();else statusPanel();
  }
  const actions = {
    section,selectTask,logView,taskAction,configOpen,applyConfig,toggleKeys,digit,
    home,
    move,
    statusPanel,
    sendMenu,
    browseUsb,
    selectUSB,
    readUSB,
    selectDest,confirmDest,
    enterMail,
    enterShare,
    setup,
    cloud,
    signIn,
    cloudFolder,
    logout,
    details,
    options,
    togglePreview,returnOptions,pick,chooseSetting,saveChoice,filename,saveName,previous,recall,nextPage,commitPages,previewPage,
    onDevice,
    startScan,
    deliver,
    cancel,
    stopJob,
    toggleOriginal,
    chooseKey,
    plug,
    removeKey,
    unplug,
    eject,
    safe,
    brief,
    "modal.close": () => modal.close()
  };
  function handleAction(event) {
    const action = event.target.closest("button")?.dataset.action;
    if (!action) return;
    if (pending && !["home:", "stopJob:", "deliver:", "previewPage:1","previewPage:-1", "cancel:", "unplug:", "removeKey:", "modal.close:", "brief:"].includes(action)) return;
    const [op, arg] = action.split(":");
    if (Object.hasOwn(actions, op)) actions[op](arg === "true" ? true : arg && !isNaN(arg) ? Number(arg) : arg);
  }
  ui.shadow.addEventListener("click", handleAction);
  if(physical){
    $("#physical").style.display="none";
    physical.addEventListener("click",handleAction);
  }
  defaultsForJob();
  pending = state().jobs.at(-1);
  if (pending?.status === "pending") {
    lastAttempt = selected = pending;
    kind = pending.spaceId ? "usb" : pending.folderId ? "cloud" : "send";
    move("preview");
  } else {
    pending = null;
    home();
  }
  const unsub = assembly.subscribe(e => {
    if(e.type.startsWith("print.")&&screen==="status")canon();
    if (e.type.startsWith("storage.usb.")) {
      refresh();
      if(["safe","safe2"].includes(screen)){
        if(current()>=0&&!sticks[current()].safe)home();else canon();
        return;
      }
      if(!usbValid()&&screen!=="done")return removed();
      if (!pending && ["home", "browse", "usb"].includes(screen)) canon();
    }
  });
  return {
    refresh,
    destroy() {
      physical?.removeEventListener("click",handleAction);
      unsub();
      clearTimeout(timer);
      modal.close();
      ui.destroy();
    }
  };
}

// Les listes proviennent du poste et de la session, jamais du journal du copieur.
export function mountScanFiles({
  root,
  assembly,
  assetId,
  commandId,
  session,
  remote
}) {
  const ui = surface(root),
    body = ui.shadow.querySelector("#moving");
  const read = (type, params = {}) => assembly.query({
    type,
    targetId: assetId,
    ...params
  });
  const send = (type, params) => assembly.dispatch({
    commandVersion: 1,
    id: commandId(),
    targetId: assetId,
    type,
    params
  }).result;
  const keys = () => read("storage.usb.list").spaces?.filter(s => s.type === "usb") ?? [];
  let entries = [],
    section = "";
  const buttons = new Map();
  function button(label, fn, cls = "entry") {
    const n = buttons.size;
    buttons.set(n, fn);
    return '<button class="' + cls + '" data-index="' + n + '">' + esc(label) + '</button>';
  }
  ui.shadow.addEventListener("click", e => {
    const b = e.target.closest("[data-index]");
    if (b) buttons.get(Number(b.dataset.index))?.();
  });
  function render(content) {
    body.innerHTML = '<div style="padding:12px;display:grid;gap:10px;overflow-wrap:anywhere">' + '<div class="row">' + button("‹ Retour", home, "") + '<strong>' + esc(section) + '</strong></div>' + content + '</div>';
  }
  function home() {
    buttons.clear();
    section = "Numérisations";
    render(button("Explorateur de fichiers", explorer) + button("Outlook", inbox) + button("Cloud", cloud) + (!remote && read("asset.get").asset?.ports.some(p => p.type === "usb-a") ? button("Brancher une clé", plug) : ""));
  }
  function plug() {
    section = "Supports amovibles";
    render(keys().filter(s => !s.mount).map(k => button(k.name, () => {
      const port = read("asset.get").asset.ports.find(p => p.type === "usb-a" && !p.connectedCableIds?.length);
      const r = send("storage.usb.mount", {
        spaceId: k.id,
        portId: port?.id
      });
      if (!r?.success) return render(esc(r?.message ?? "Support indisponible."));
      explorer();
    })).join("") || "Aucune clé disponible.");
  }
  function list() {
    return read("winprint.canonFiles", {
      sessionId: session?.id
    }).files ?? [];
  }
  function explorer() {
    section = "Explorateur de fichiers";
    entries = list();
    const local = (read("winprint.ccState").items ?? []).flatMap(({
      scanner
    }) => (read("winprint.ccState", {
      scanner
    }).session?.files ?? []).map(f => ({
      ...f,
      scanner,
      local: true
    })));
    const folders = ["Bureau", "Documents", "Images", "Numérisations"];
    render(keys().filter(k => k.mount?.assetId === assetId).map(k => button(k.name + " (" + k.mount.letter + ")", () => show(k.name, entries.filter(j => j.spaceId === k.id)))).join("") + [...new Set(entries.filter(j => j.path).map(j => j.path))].map(path => button(path, () => show(path, entries.filter(j => j.path === path)))).join("") + folders.map((label, i) => button(label, () => show(label, local.filter(f => f.cfg.folder === i)))).join(""));
  }
  function show(title, items) {
    section = title;
    render(items.flatMap(j => (j.names ?? [j.name]).map((name, i) => button(name, () => view(j, i)))).join("") || "Ce dossier est vide.");
  }
  function inbox() {
    section = "Outlook · Boîte de réception";
    render(list().filter(j => j.to).reverse().map(j => button("Document numérisé · " + j.to + " · " + j.name, () => {
      section = "Document numérisé";
      render("<p>À " + esc(j.to) + "</p><p>Veuillez trouver le document numérisé en pièce jointe.</p>" + button(j.name, () => view(j, 0)));
    })).join("") || "Aucun message disponible dans cette session.");
  }
  function cloud() {
    section = "Stockage Cloud";
    if (!read("cloud.status").identity) {
      render('<label>URL <input id="url"></label><label>Compte <input id="login"></label><label>Mot de passe <input type="password" id="password"></label>' + button("Connexion", () => {
        const r = send("cloud.authenticate", Object.fromEntries(["url", "login", "password"].map(k => [k, ui.shadow.getElementById(k).value])));
        if (!r?.success) return render("Connexion impossible." + button("Réessayer", cloud));
        cloud();
      }));
      return;
    }
    render((read("cloud.folders").folders ?? []).map(f => button(f.path, () => show(f.path, list().filter(j => j.folderId === f.id)))).join("") + button("Déconnexion", () => {
      send("cloud.disconnect", {});
      home();
    }));
  }
  function view(j, n) {
    if(j.document){
      section=j.name;
      render('<div class="scan-book" style="min-width:0"></div>');
      let opened=false;
      scanViewer(body.querySelector(".scan-book"),j.document,page=>{
        const result=send("winprint.canonView",{scanner:j.scanner,id:j.id,sessionId:session?.id,
          page,event:opened?"page":"open"});
        if(result?.success)opened=true;
        return result?.success;
      });
      return;
    }
    const r = j.local ? send("winprint.ccView", {
      scanner: j.scanner,
      id: j.id,
      page: n
    }) : send("winprint.canonView", {
      scanner: j.scanner,
      id: j.id,
      sessionId: session?.id
    });
    if (!r?.success) return render("Document indisponible.");
    section = j.local ? j.names[j.multi ? 0 : n] : j.name;
    const pages = j.multi ? j.pages.length : 1;
    render('<div class="viewer" style="min-height:320px">' + (j.local ? brotherPaper(j.pages[n], j.cfg) : paper(j)) + '</div><div class="row">' + (j.multi && n ? button("‹", () => view(j, n - 1), "") : "") + "Page " + (j.multi ? n + 1 : 1) + " sur " + pages + (j.multi && n + 1 < pages ? button("›", () => view(j, n + 1), "") : "") + "</div>");
  }
  home();
  return ui;
}
