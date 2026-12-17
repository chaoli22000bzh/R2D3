import {createEngine} from "https://chaoli22000bzh.github.io/R2D3/distribution/portails/30.1.0/src/r2d3-core.js";
import {formatIpconfigAll} from "https://chaoli22000bzh.github.io/R2D3/distribution/portails/30.1.0/src/shared-ui/v1/ipconfig-all.js";
import {formatNslookup} from "https://chaoli22000bzh.github.io/R2D3/distribution/portails/30.1.0/src/shared-ui/v1/nslookup.js";
import {createPingAnimator} from "https://chaoli22000bzh.github.io/R2D3/distribution/portails/30.1.0/src/ping-animation-v29.js";

// Scénario guidé : seules les données de départ sont fixes.
const terminal=text=>({type:"command",text});
const checked=r=>{if(r.status!=="applied")throw Error(r.message??r.code??"Commande refusée");return r;};
export function createDnsModel(fixture){
 let engine,serial=0,configRevision=0;
 const snapshot=()=>engine.getSnapshot(),object=id=>snapshot().objectsById[id];
 const command=(type,targetId,params={})=>checked(engine.dispatch({commandVersion:1,id:"dns-pro-"+(++serial),type,targetId,params,expectedRevision:snapshot().revision}));
 const reset=()=>{
  engine=createEngine(fixture);serial=0;
  for(const id of ["pc01","pc02","pc03","pc04"])command("dhcp.request",id);
  command("network.setNetworkOptions","pc02",{gateway:object("pc02").config.networkOptions.gateway,dns:["8.8.8.8"]});
  configRevision=snapshot().revision;
 };
 const server=()=>object("dns"),dhcp=()=>object("dhcp"),target=()=>object("files").config.ipv4.address;
 const lookup=id=>engine.query({type:"dns.resolve",sourceId:id,name:"SRV-FICHIERS",recordType:"A"});
 const ping=(id,byName)=>{
  const input=byName?"SRV-FICHIERS":target();let address=input,resolutionFailure=null;
  if(byName){const resolved=command("dns.clientResolve",id,{name:input,recordType:"A"}).dnsResult;
   if(!resolved?.found||!resolved.address){resolutionFailure=resolved?.reason??"Nom non résolu";address=null;}
   else address=resolved.address;
  }
  return {sourceName:object(id).name,sourceAddress:object(id).config.ipv4.address,targetAddress:address,targetInput:input,
   outcome:address?engine.query({type:"network.pingAddress",sourceId:id,address}):null,resolutionFailure};
 };
 const ipconfig=id=>{
  const o=object(id),v=o.config.ipv4,opts=o.config.networkOptions;
  return formatIpconfigAll({ipv4:v,hostname:o.name,dhcp:v.mode==="dhcp",connected:snapshot().linksById["wire-"+id].connected,
   mac:o.config.macAddress,gateway:opts.gateway,dns:opts.dns,dhcpServer:v.lease?object(v.lease.serverId)?.config.ipv4.address:undefined,
   leaseStart:v.lease?v.lease.start+" s (temps simulé)":undefined,leaseEnd:v.lease?v.lease.expires+" s (temps simulé)":undefined,
   compact:typeof matchMedia==="function"&&matchMedia("(max-width: 600px)").matches});
 };
 const pool=()=>engine.query({type:"dhcp.pools",serverId:"dhcp"}).pools[0];
 const repair=()=>{
  const before=object("pc02").config.networkOptions.dns.join(",");
  command("dhcp.request","pc02");
  configRevision=snapshot().revision;
  return {changed:before!==object("pc02").config.networkOptions.dns.join(","),valid:validOptions()};
 };
 const validOptions=()=>{
  const o=object("pc02"),v=o.config.ipv4;
  return v.mode==="dhcp"&&v.lease?.serverId==="dhcp"&&JSON.stringify(o.config.networkOptions.dns)===JSON.stringify(pool().dns);
 };
 const validLookup=r=>r.status==="ok"&&r.found===true&&r.address===target();
 reset();
 return {reset,snapshot,object,command,server,dhcp,target,lookup,ping,ipconfig,pool,repair,validOptions,validLookup,revision:()=>configRevision};
}

export function createDnsDiagnostic(root,fixture){
 const m=createDnsModel(fixture),pending=new Map(),active=new Set();let serial=0;
 // DiagCore affiche l'observation. L'animateur officiel remplit ensuite sa console.
 // Aucune interception de clic, aucune réimplémentation du ping.
 const observer=new MutationObserver(()=>{
  for(const node of root.querySelectorAll(".diagcore__terminal code")){
   const token=node.textContent,request=pending.get(token);if(!request)continue;
   pending.delete(token);const a=createPingAnimator(node);active.add(a);
   a.run({...request,onComplete:()=>active.delete(a)});
  }
 });
 observer.observe(root,{childList:true,subtree:true});
 function ping(byName){
  const request=m.ping("pc02",byName),token="Ping en cours… #"+(++serial);
  pending.set(token,request);
  return {executed:true,passed:request.outcome?.success===true&&!request.outcome.conflict,observation:terminal(token)};
 }
 function lookup(id){
  const result=m.lookup(id);
  return {executed:true,passed:m.validLookup(result),observation:terminal(formatNslookup({name:"SRV-FICHIERS",result}))};
 }
 const poolText=()=>{const p=m.pool();return ["Serveur DHCP : "+m.dhcp().config.ipv4.address,"Service DHCP : "+(m.dhcp().config.dhcpEnabled?"démarré":"arrêté"),"Plage : "+p.start+" à "+p.end,"Passerelle : "+p.gateway,"DNS distribué : "+p.dns.join(", ")].join("\n");};
 const scenario={
  getRevision:m.revision,
  workTitle:"Intervenir ou vérifier",
  workPrompt:"Le dépannage n'est pas terminé. Vérifie si l'incident est résolu.",
  interventionTitle:"Interventions possibles",
  title:"Où veux-tu intervenir ?",minimumChecks:2,groupPicker:true,hideHypothesisUntilReady:true,
  hypothesisLabel:"Mon diagnostic",hypothesisTitle:"Quelle est la cause de la panne ?",backLabel:"Continuer mes vérifications",
  groups:[
   {title:"Documentation",checks:[{id:"dossier",label:"Documentation réseau",observe:()=>terminal(["Réseau local : 192.168.10.0/24",poolText(),"Serveur DNS : "+m.server().config.ipv4.address,"Serveur de fichiers : "+m.target(),...["pc01","pc02","pc03","pc04"].map(id=>m.object(id).name+" : "+m.object(id).config.ipv4.mode.toUpperCase())].join("\n"))}]},
   {title:"PC-01",checks:[{id:"ipconfig1",label:"ipconfig /all",observe:()=>terminal(m.ipconfig("pc01"))},{id:"nslookup1",label:"nslookup SRV-FICHIERS",observe:()=>lookup("pc01")}]},
   {title:"PC-02",checks:[{id:"ipconfig2",label:"ipconfig /all",observe:()=>terminal(m.ipconfig("pc02"))},
    {id:"pingip",label:"ping 192.168.10.10",observe:()=>ping(false)},{id:"pingname",label:"ping SRV-FICHIERS",observe:()=>ping(true)},
    {id:"nslookup2",label:"nslookup SRV-FICHIERS",observe:()=>lookup("pc02")}]},
   {title:"Infrastructure",checks:[{id:"dnsserver",label:"Serveur DNS interne",observe:()=>{const o=m.server();return terminal(["Serveur DNS : "+o.config.ipv4.address,...o.config.dnsZone.records.map(r=>"Enregistrement "+r.type+" : "+r.name+" -> "+r.value),"Service DNS : "+(o.config.dnsEnabled?"démarré":"arrêté")].join("\n"));}},{id:"dhcpserver",label:"Serveur DHCP",observe:()=>terminal(poolText())}]}
  ],
  hypotheses:[
  {label:'Le DNS de PC-02 a été configuré manuellement avec une mauvaise adresse',correct:true,requiredChecks:['dossier','ipconfig2','nslookup2'],feedback:'Les contrôles confirment une mauvaise configuration DNS sur PC-02.',prematureFeedback:'Il te manque des informations pour proposer un diagnostic.'},
  {label:'Le serveur de fichiers est arrêté',correct:false,feedback:'Les résultats ne confirment pas cette hypothèse. Continue les vérifications.'},
  {label:'Le serveur DNS interne ne possède pas le nom du serveur de fichiers',correct:false,feedback:'Les résultats ne confirment pas cette hypothèse. Continue les vérifications.'}
 ],
  interventions:[{id:"dns-auto",label:"Remettre le DNS de PC-02 en attribution automatique (DHCP)",execute:()=>{
   const r=m.repair();return {executed:true,changed:r.changed,observation:terminal((r.valid?"Paramètres DNS reçus du DHCP.":"Le DNS attendu n'a pas été obtenu.")+"\n"+m.ipconfig("pc02"))};
  }}],
  canClose:({revision,verifications})=>({allowed:m.validOptions()&&m.validLookup(m.lookup("pc02"))&&verifications.some(v=>v.id==="nslookup2"&&v.revision===revision&&v.passed===true),feedback:"Vérifie la résolution DNS sur PC-02 avant de clôturer."}),
  success:"PC-02 résout maintenant le nom SRV-FICHIERS. Incident résolu."
 };
 function reset(){for(const a of active)a.cancel();active.clear();pending.clear();m.reset();}
 return {scenario,reset,destroy:()=>{reset();observer.disconnect();}};
}
