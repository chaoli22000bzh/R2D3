import {createAssetRegistry} from 'https://chaoli22000bzh.github.io/R2D3/distribution/portails/30.1.0/src/asset-profiles.js';
import {createEngine} from 'https://chaoli22000bzh.github.io/R2D3/distribution/portails/30.1.0/src/r2d3-core.js';
import {mountCablingFrontpanel} from 'https://chaoli22000bzh.github.io/R2D3/distribution/portails/30.1.0/adapters/portals-cabling-adapter.js';
import {createPingAnimator} from 'https://chaoli22000bzh.github.io/R2D3/distribution/portails/30.1.0/src/ping-animation-v29.js';
import {formatIpconfigAll} from 'https://chaoli22000bzh.github.io/R2D3/distribution/portails/30.1.0/src/shared-ui/v1/ipconfig-all.js';
import {formatIpconfigRelease,formatIpconfigRenew} from 'https://chaoli22000bzh.github.io/R2D3/distribution/portails/30.1.0/src/shared-ui/v1/dhcp-commands.js';
const $=id=>document.getElementById(id);
const events=[],state={pc:false,sw:false,miniDone:false,mainDone:false,continuity:false,browser:false,stage:0,phase:0,lease:false,finalBrowserPassed:false,ipPingPassed:false,dnsPingPassed:false,apipaSeen:false,ip:"",cableId:null};
const labels=["Brasser la mini-baie","Brasser la grande baie","Tester la continuité","Ouvrir le navigateur","Observer l'adresse APIPA","Réparer la configuration DHCP","Vérifier la connexion par Ping","Retourner au navigateur","Accéder à Internet"];
const log=(type,data={})=>{events.push({date:new Date().toISOString(),type,...data});renderReport();};
let registry,pcPort,switchPort,miniPanel,mainPanel,miniView,mainView,engine,baseScenario;
function must(r){if(!r.success)throw Error(r.message||r.code||"R2D3 : opération refusée");return r;}
function patchCable(a,b){
 const c=must(registry.createCable({connectors:["rj45-male","rj45-male"]})).cable;
 must(registry.connectCableEnd(c.id,0,a));
 must(registry.connectCableEnd(c.id,1,b));
 return c.id;
}
function isLinked(a,b){
 return registry.listCables().some(c=>c.ends.some(e=>e?.portId===a)&&c.ends.some(e=>e?.portId===b));
}
function makePhysical(){
 registry=createAssetRegistry();
 const site=must(registry.createPlace({name:"Entreprise"})).place.id;
 const bureau=must(registry.createPlace({name:"Bureau de passage",parentId:site})).place.id;
 const miniPlace=must(registry.createPlace({name:"Mini-baie n°5",parentId:site})).place.id;
 const mainPlace=must(registry.createPlace({name:"Grande baie",parentId:site})).place.id;
 miniPanel=must(registry.createPanel({name:"Mini-Baie N° 5",placeId:miniPlace,count:10,prefix:"",start:1})).panel;
 mainPanel=must(registry.createPanel({name:"Panneau grande baie",placeId:mainPlace,count:28,prefix:"",start:1})).panel;
 const outlet=must(registry.createWallOutlet({name:"F",location:"Bureau de passage"})).outlet;
 const pcProfile=must(registry.createProfile("PC portable")).profile.id;
 must(registry.addPortGroup(pcProfile,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1,digits:2}));
 const swProfile=must(registry.createProfile("Switch 24 ports")).profile.id;
 must(registry.addPortGroup(swProfile,{type:"ethernet-rj45",prefix:"LAN",start:1,count:24,digits:2}));
 const pc=must(registry.createAsset(pcProfile,{name:"PC portable"})).asset;
 const sw=must(registry.createAsset(swProfile,{name:"SW01"})).asset;
 must(registry.moveAssetToPlace(pc.id,bureau));must(registry.moveAssetToPlace(sw.id,mainPlace));
 pcPort=pc.ports[0].id;switchPort=sw.ports[22].id;
 // Raccordements permanents : poste F et liaisons inter-baies.
 patchCable(pcPort,outlet.ports[0].front.id);
 patchCable(outlet.ports[0].back.id,miniPanel.ports[5].back.id);
 for(let i=0;i<4;i++)patchCable(miniPanel.ports[6+i].back.id,mainPanel.ports[16+i].back.id);
 // Quelques branchements déjà présents, distincts du port 23 cible.
 patchCable(mainPanel.ports[0].front.id,sw.ports[2].id);
 patchCable(mainPanel.ports[5].front.id,sw.ports[4].id);
 const internetProfile=must(registry.createProfile("Liaison montante")).profile.id;
 must(registry.addPortGroup(internetProfile,{type:"ethernet-rj45",prefix:"WAN",start:1,count:1,digits:2}));
 const internet=must(registry.createAsset(internetProfile,{name:"Sortie Internet"})).asset;
 patchCable(sw.ports[0].id,internet.ports[0].id);
 miniView=mountCablingFrontpanel({
  root:$("mini-panel"),registry,devices:["Mini-Baie N° 5"],showCableList:false,
  layout:{"Mini-Baie N° 5":{columns:12,slots:["1","2","3","4","5","6",null,null,"7","8","9","10"],labels:["A","B","C","D","E","F","A","B","C","D"]}}
 });
 mainView=mountCablingFrontpanel({
  root:$("main-panel"),registry,devices:["Panneau grande baie","SW01"],showCableList:false,
  layout:{"Panneau grande baie":{columns:12,labels:Array.from({length:28},(_,i)=>"ABCD"[i%4]+(Math.floor(i/4)+1))},
          "SW01":{columns:12,switchPairs:true,switchGroups:true,kindLabel:"Switch"}}
 });
}
$("validate-mini").addEventListener("click",()=>{
 const ok=isLinked(miniPanel.ports[5].front.id,miniPanel.ports[9].front.id);
 $("mini-result").textContent=ok?"Mini-baie correctement brassée. Passez à la grande baie.":"Le panneau doit relier F au départ D situé à droite.";
 log("validation_mini_baie",{success:ok,liaison:"F vers D"});
 if(ok){state.miniDone=true;state.pc=true;$("main-step").hidden=false;$("validate-mini").disabled=true;$("main-step").scrollIntoView({behavior:"smooth",block:"start"});}
});
$("validate-main").addEventListener("click",()=>{
 const ok=isLinked(mainPanel.ports[19].front.id,switchPort);
 $("main-result").textContent=ok?"Grande baie correctement brassée. Vérifiez la continuité physique.":"Raccordez D5 au port 23 du switch.";
 log("validation_grande_baie",{success:ok,liaison:"D5 vers 23"});
 if(ok){state.mainDone=true;state.sw=true;$("continuity-step").hidden=false;$("validate-main").disabled=true;$("continuity-step").scrollIntoView({behavior:"smooth",block:"start"});}
});
function renderReport(){
 const text=["Mini-baie F → D : "+(state.miniDone?"validée":"à réaliser"),
 "Grande baie D5 → 23 : "+(state.mainDone?"validée":"à réaliser"),
 "Continuité physique : "+(state.continuity?"vérifiée":"non vérifiée"),
 "Adresse IPv4 : "+(state.ip||"aucune"),
 "Configuration IP : "+(state.lease?"réparée":"à réparer"),
 "Ping : "+(state.ipPingPassed||state.dnsPingPassed?"réussi":"à vérifier"),
 "Navigateur final : "+(state.finalBrowserPassed?"validé":"non vérifié")].join("\n");
 $("report").textContent=text;
 const checks=[state.miniDone,state.mainDone,state.continuity,state.browser,state.apipaSeen,state.lease,state.ipPingPassed||state.dnsPingPassed,!$("final-browser-section").hidden,state.finalBrowserPassed];
 const n=checks.filter(Boolean).length;
 $("progress-text").textContent=n+" / 9 étapes";
 $("progress").replaceChildren(...checks.map(ok=>{const item=document.createElement("span");if(ok)item.className="done";return item;}));
 $("progress-label").textContent=n===9?"Intervention terminée":labels[checks.findIndex(ok=>!ok)]||"Poursuivre le diagnostic";
 $("export").disabled=!state.finalBrowserPassed;
 $("submit-form").disabled=!state.finalBrowserPassed;
 $("submit-hint").textContent=state.finalBrowserPassed?"✓ Intervention terminée. Ouvre le formulaire pour remettre ton travail.":"🔒 Vérifie Internet dans le navigateur final pour débloquer la remise.";
}
// Une représentation pédagogique de la liaison physique, pas un moteur de paquets.
const pathDescriptions=[
 "Départ : le PC envoie un signal par son port Ethernet.",
 "Le signal arrive à la prise murale F.",
 "Il traverse la mini-baie n°5 grâce au cordon F → D.",
 "Le câble installé relie le départ D à la prise D5 de la grande baie.",
 "Le signal arrive au port 23 du switch. La liaison physique est correcte !"
];
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let pathPlaying=false;
async function playPhysicalPath(){
 if(pathPlaying)return;
 pathPlaying=true;
 const panel=$("path-animation"),rail=$("path-rail"),caption=$("path-caption");
 const stops=Array.from(rail.querySelectorAll("[data-path-stop]:not([hidden])"));
 const wires=Array.from(rail.querySelectorAll("[data-path-wire]:not([hidden])"));
 panel.hidden=false;
 stops.forEach(el=>el.classList.remove("active","reached"));
 wires.forEach(el=>el.classList.remove("active","reached"));
 $("continuity").disabled=true;
 panel.scrollIntoView({behavior:"smooth",block:"nearest"});
 for(let i=0;i<stops.length;i++){
  const stop=stops[i];
  stop.classList.add("active");
  stop.scrollIntoView({behavior:"smooth",block:"nearest",inline:"center"});
  caption.textContent=pathDescriptions[i];
  await pause(i===stops.length-1?280:190);
  stop.classList.remove("active");
  stop.classList.add("reached");
  if(i<wires.length){
   wires[i].classList.add("active");
   await pause(190);
   wires[i].classList.remove("active");
   wires[i].classList.add("reached");
  }
 }
 caption.textContent="✓ Liaison PC → switch validée ! Étape suivante : vérifier Internet dans le chapitre 2.";
 $("continuity-result").textContent="✓ Continuité physique validée : PC → switch.";
 $("browser-section").hidden=false;
 $("browser-section").scrollIntoView({behavior:"smooth",block:"nearest"});
 pathPlaying=false;
}
$("continuity").addEventListener("click",()=>{
 if(pathPlaying)return;
 let continuous=false,details="";
 try{
  const r=(state.miniDone&&state.mainDone)?registry.explorePhysicalPath(pcPort,switchPort):{success:false,connected:false};
  continuous=Boolean(r.success&&r.connected);
  details=continuous?"Parcours physique vérifié. Observe le signal traverser l'installation.":"Liaison interrompue. Vérifiez les branchements.";
 }catch(e){details="Contrôle indisponible : "+e.message;}
 state.continuity=continuous;
 $("continuity-result").textContent=details;
 log("continuite",{success:continuous,details});
 if(continuous)playPhysicalPath();
});
$("open-web").addEventListener("click",()=>{
 if(!state.continuity)return;
 state.browser=true;
 $("browser-result").innerHTML='<div class="browser-error"><span class="browser-error-icon" aria-hidden="true">🌐</span><div><h3>Ce site est inaccessible</h3><p>Impossible de se connecter à <strong>www.google.fr</strong>.</p><p>Vérifiez la connexion Internet de cet ordinateur.</p><small class="browser-error-code">ERR_INTERNET_DISCONNECTED</small></div></div>';
 $("open-web").disabled=true;$("console-section").hidden=false;updateHint();
 log("navigateur",{adresse:"https://www.google.fr",success:false});
 // Le navigateur reste à la même position ; l’élève descend ensuite vers les outils.
});
function updateHint(){
 $("technician").textContent=!state.lease
  ?"Observe la configuration et choisis les commandes utiles pour rétablir l'adresse IPv4."
  :!(state.ipPingPassed||state.dnsPingPassed)
   ?"Le PC a une nouvelle adresse. Vérifie la communication avec une commande Ping."
   :"Le Ping fonctionne ! Va au chapitre 4 pour ouvrir à nouveau le site.";
}
// Les formateurs Windows de R2D3 incluent déjà l'invite et les données de sortie.
const consolePrompt="C:\\Users\\technicien>";
function print(output){
 const terminal=$("terminal-output");
 const previous=terminal.lastChild;
 if(previous?.nodeType===3&&previous.textContent.endsWith(consolePrompt)&&output.startsWith(consolePrompt)){
  terminal.append(document.createTextNode(output.slice(consolePrompt.length)));
 }else{
  terminal.append(document.createTextNode("\n\n"+output));
 }
 terminal.scrollTop=terminal.scrollHeight;
}
function syncNetworkState(snapshot=engine.getSnapshot()){
 const ipv4=snapshot.objectsById.portable.config.ipv4;
 state.ip=ipv4.address||"";
 state.lease=Boolean(ipv4.lease);
 return ipv4;
}
const simulatedEpoch=Date.now();
function leaseDate(seconds){
 return Number.isFinite(seconds)?new Intl.DateTimeFormat("fr-FR",{day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"}).format(new Date(simulatedEpoch+seconds*1000)):undefined;
}
function config(){
 const snapshot=engine.getSnapshot(),pc=snapshot.objectsById.portable,ipv4=syncNetworkState(snapshot),options=pc.config.networkOptions??{},lease=ipv4.lease;
 return formatIpconfigAll({
  ipv4,hostname:pc.name,dhcp:ipv4.mode==="dhcp",autoconfiguration:true,connected:state.continuity,
  description:"Carte Ethernet du PC portable",mac:pc.config.macAddress,
  gateway:options.gateway,dns:options.dns??[],
  dhcpServer:lease?snapshot.objectsById[lease.serverId]?.config.ipv4?.address:undefined,
  leaseStart:lease?leaseDate(lease.start):undefined,leaseEnd:lease?leaseDate(lease.expires):undefined,
  compact:window.matchMedia("(max-width: 600px)").matches
 });
}
function consoleError(entered,message){
 return consolePrompt+entered+"\n\n"+message+"\n\n"+consolePrompt;
}
function networkReady(){
 if(!state.continuity||!state.lease)return false;
 try{return !!engine.query({type:"network.ping",sourceId:"portable",targetId:"serveur"}).success;}catch{return false;}
}
// Composant Ping de la distribution R2D3 30.1.0. Résultat issu du moteur R2D3.
let pingRunning=false;
function animatePing(entered){
 if(pingRunning)return;
 pingRunning=true;
 const terminal=$("terminal-output"),result=document.createElement("div");
 result.className="ping-session";
 const previous=terminal.lastChild;
 if(previous?.nodeType===3&&previous.textContent.endsWith(consolePrompt))previous.textContent=previous.textContent.slice(0,-consolePrompt.length);
 terminal.append(document.createTextNode("\n\n"),result);
 const targetInput=entered==="ping google.fr"?"google.fr":"8.8.8.8";
 const targetAddress=targetInput==="google.fr"?"142.250.179.195":targetInput;
 const animator=createPingAnimator(result);
 const buttons=Array.from($("command-list").querySelectorAll("button[data-command]"));
 buttons.forEach(button=>button.disabled=true);
 const follow=()=>{terminal.scrollTop=terminal.scrollHeight;};
 animator.run({sourceName:"PC portable",sourceAddress:state.ip,targetInput,targetAddress,outcome:{success:networkReady()},
  onProgress:follow,onComplete:({success})=>{pingRunning=false;buttons.forEach(button=>button.disabled=false);follow();finishCommand(entered,success,result.textContent);}
 });follow();
}
function action(type){
 const snap=engine.getSnapshot();
 return engine.dispatch({commandVersion:1,id:"depannage-"+events.length+"-"+type,type,targetId:"portable",params:{},expectedRevision:snap.revision});
}
function refreshFinalBrowser(){
 $("final-browser-section").hidden=!(state.lease&&(state.ipPingPassed||state.dnsPingPassed));
}
function finishCommand(entered,success,output){
 if(entered==="ipconfig /all"&&state.ip.startsWith("169.254.")){state.apipaSeen=true;}
 if(state.lease&&success){
  if(entered==="ping 8.8.8.8")state.ipPingPassed=true;
  if(entered==="ping google.fr")state.dnsPingPassed=true;
 }
 if(!state.lease){state.ipPingPassed=false;state.dnsPingPassed=false;}
 refreshFinalBrowser();
 log("commande",{commande:entered,success,resultat:output,etapeValidee:success});
 updateHint();
 if(state.lease&&(state.ipPingPassed||state.dnsPingPassed)){$("final-browser-section").scrollIntoView({behavior:"smooth",block:"nearest"});}
}
function runCommand(entered){
 if(!state.browser||!engine||pingRunning)return;
 if(entered==="ping 8.8.8.8"||entered==="ping google.fr"){animatePing(entered);return;}
 let output="",success=false;
 try{
  if(entered==="ipconfig /all"){output=config();success=true;}
  else if(entered==="ipconfig /release"){
   const r=action("dhcp.release"),ipv4=syncNetworkState();
   success=r.status==="applied";
   if(success){
    state.ipPingPassed=false;state.dnsPingPassed=false;
    output=formatIpconfigRelease({ipv4});
   }else{output=consoleError(entered,r.message||"Échec de la commande.");}
  }else if(entered==="ipconfig /renew"){
   if(!state.continuity){
    output=consoleError(entered,"Pas de liaison réseau. Vérifiez le câble.");
   }else{
    const r=action("dhcp.request"),snapshot=engine.getSnapshot(),ipv4=syncNetworkState(snapshot);
    const status=snapshot.runtime.portable?.dhcpStatus;
    success=r.status==="applied"&&status==="lease"&&!!ipv4.lease;
    state.ipPingPassed=false;state.dnsPingPassed=false;
    if(r.status==="applied"){
     output=formatIpconfigRenew({ipv4,status:status==="apipa-exhausted"?"apipa":status,gateway:snapshot.objectsById.portable.config.networkOptions?.gateway});
    }else{output=consoleError(entered,r.message||"Échec de la commande.");}
   }
  }else{output=consoleError(entered,"Commande non reconnue dans cet exercice.");}
 }catch(error){output=consoleError(entered,"Erreur technique : "+error.message);}
 print(output);finishCommand(entered,success,output);
}
$("command-list").addEventListener("click",event=>{
 const btn=event.target.closest("button[data-command]");
 if(!btn)return;
 runCommand(btn.dataset.command);
});
async function playFinalPath(){
 const panel=$("final-path-animation"),rail=$("final-path-rail"),caption=$("final-path-caption");
 const track=$("path-rail").cloneNode(true);track.removeAttribute("id");
 track.querySelectorAll("[hidden]").forEach(node=>node.hidden=false);
 rail.replaceChildren(track);panel.hidden=false;
 const stops=Array.from(track.querySelectorAll("[data-path-stop]")),wires=Array.from(track.querySelectorAll("[data-path-wire]"));
 stops.forEach((node,i)=>node.dataset.pathNumber=String(i+1));
 stops.forEach(node=>node.classList.remove("active","reached"));wires.forEach(node=>node.classList.remove("active","reached"));
 const words=["PC portable","Prise murale F","Mini-baie n°5","Grande baie D5","Switch, port 23","Internet"];
 for(let i=0;i<stops.length;i++){
  stops[i].classList.add("active");caption.textContent="Signal : "+words[i];
  await pause(210);stops[i].classList.remove("active");stops[i].classList.add("reached");
  if(i<wires.length){wires[i].classList.add("active");await pause(210);wires[i].classList.remove("active");wires[i].classList.add("reached");}
 }
 caption.textContent="🎉 Bravo ! Le PC peut à nouveau accéder à Internet. Intervention terminée.";
 state.finalBrowserPassed=true;
 $("final-browser-status").textContent="✓ Accès à Internet vérifié. Tu peux remettre ton travail.";
 log("navigateur_final",{adresse:"https://www.google.fr",success:true});
}
$("final-open-web").addEventListener("click",()=>{
 if(!state.lease||!(state.ipPingPassed||state.dnsPingPassed)||!state.continuity)return;
 if(!networkReady()){
  $("final-browser-result").innerHTML='<div class="browser-error"><h3>Ce site est inaccessible</h3><p>La connexion Internet ne fonctionne pas encore.</p></div>';
  log("navigateur_final",{success:false});return;
 }
 $("final-open-web").disabled=true;
 $("final-browser-result").innerHTML='<div style="text-align:center;padding:12px 0 16px"><div style="font:bold clamp(32px,7vw,54px)/1.15 Arial,sans-serif;letter-spacing:-2px"><span style="color:#4285f4">G</span><span style="color:#ea4335">o</span><span style="color:#fbbc05">o</span><span style="color:#4285f4">g</span><span style="color:#34a853">l</span><span style="color:#ea4335">e</span></div><p style="margin:12px auto;border:1px solid var(--line);border-radius:25px;padding:10px;max-width:340px">🔍 Rechercher sur Google</p><p class="success">✓ La page google.fr se charge correctement !</p></div>';
 $("final-browser-status").textContent="Connexion rétablie. Regarde le parcours du signal jusqu’à Internet.";
 playFinalPath();
});
// Le bilan est envoyé par lien prérempli : aucun fichier ou nom d’élève dans le portail public.
// Le code de session reste volontairement vide et est validé par Google Forms (section 1).
const remiseGoogleForms={
 url:"https://docs.google.com/forms/d/e/1FAIpQLSdxdG9AYHWT2xyFW492g7OFWcTwvoohUGBYnwdy_Bp_Bc7nHw/viewform",
 fields:{code:"entry.1517420395",prenom:"entry.1233827885",nom:"entry.1180081436",bilan:"entry.1939025670"}
};
function buildBilanTechnique(){
 const commands=events.filter(event=>event.type==="commande");
 const lines=[
  "TP Dépannage réseau - bilan technique (V1.18)",
  "Intervention : PC portable dans un nouveau bureau",
  "Date : "+new Date().toLocaleString("fr-FR"),
  "Mini-baie F vers D : "+(state.miniDone?"validée":"non validée"),
  "Grande baie D5 vers switch 23 : "+(state.mainDone?"validée":"non validée"),
  "Continuité PC vers switch : "+(state.continuity?"vérifiée":"non vérifiée"),
  "Adresse IPv4 finale : "+(state.ip||"aucune"),
  "APIPA observée : "+(state.apipaSeen?"oui":"non"),
  "Bail DHCP obtenu : "+(state.lease?"oui":"non"),
  "Ping IP réussi : "+(state.ipPingPassed?"oui":"non"),
  "Ping par nom réussi : "+(state.dnsPingPassed?"oui":"non"),
  "Accès final au site : "+(state.finalBrowserPassed?"vérifié":"non vérifié"),
  "Commandes exécutées (ordre) :"
 ];
 for(const command of commands){
  lines.push("- "+command.commande+" : "+(command.success?"succès":"échec"));
 }
 return lines.join("\n");
}
$("submit-form").addEventListener("click",()=>{
 if(!state.finalBrowserPassed)return;
 const url=new URL(remiseGoogleForms.url);
 url.searchParams.set("usp","pp_url");
 url.searchParams.set(remiseGoogleForms.fields.bilan,buildBilanTechnique());
 // Nom, prénom et code de session : renseignés par l’élève dans Google Forms.
 window.location.assign(url.toString());
});
$("export").addEventListener("click",()=>{
 if(!state.finalBrowserPassed)return;
 const doc={format:"ci-el-depannage-reseau",version:"1.16",dateExport:new Date().toISOString(),identite:"Dépôt nominatif dans Pronote",scenario:"PC portable dans un nouveau bureau",etat:{brassage:{miniBaie:state.miniDone,grandeBaie:state.mainDone,cordons:registry?.listCables()},ports:{pc:state.pc,switch:state.sw},continuite:state.continuity,navigateurTeste:state.browser,adresseIPv4:state.ip,renouvellementReussi:state.lease,testsFinaux:state.ipPingPassed||state.dnsPingPassed,navigateurFinalValide:state.finalBrowserPassed,pingIPValide:state.ipPingPassed,pingDNSValide:state.dnsPingPassed},historique:events};
 const blob=new Blob([JSON.stringify(doc,null,2)],{type:"application/json;charset=utf-8"});
 const url=URL.createObjectURL(blob),a=document.createElement("a");
 const now=new Date(),pad=n=>String(n).padStart(2,"0");
 const stamp=String(now.getFullYear())+pad(now.getMonth()+1)+pad(now.getDate())+"_"+pad(now.getHours())+pad(now.getMinutes());
 a.href=url;a.download=stamp+"_Depannage_Reseau.json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);
});
async function init(){
 try{
  makePhysical();
  const response=await fetch("../dhcp/exercices/apipa/scenario.json");
  if(!response.ok)throw Error("Scénario réseau introuvable");
  baseScenario=await response.json();
  engine=createEngine(baseScenario);
  syncNetworkState();
  renderReport();
 }catch(error){
  $("mini-result").textContent="Initialisation impossible : "+error.message;
  ["validate-mini","validate-main","continuity"].forEach(id=>$(id).disabled=true);
 }
}
init();