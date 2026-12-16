// M03A: témoin stateless de recette uniquement. Aucun moteur ni règle métier recopié.
// Les commandes sont adressées au Core canonique ; les consoles aux formateurs partagés.
import {createEngine} from "../src/r2d3-core.js";
import {createPingAnimator} from "../src/ping-animation-v29.js";
import {formatIpconfig} from "../src/shared-ui/v1/ipconfig.js";
import {formatIpconfigAll} from "../src/shared-ui/v1/ipconfig-all.js";
import {formatIpconfigRelease,formatIpconfigRenew} from "../src/shared-ui/v1/dhcp-commands.js";
import {formatArpTable,formatArpClear} from "../src/shared-ui/v1/arp.js";
import {formatTypedNslookup} from "../src/shared-ui/v1/nslookup.js";
import {formatDisplayDns,formatFlushDns} from "../src/shared-ui/v1/dns-cache-commands.js";
import {allocateInterfaceMac} from "../src/mac-address-v1.js";
const $=id=>document.getElementById(id);
const root=$("witness"),mode=new URLSearchParams(location.search).get("mode")??"ipv4";
const fixtures={ipv4:"atelier-ipv4-v1",experiment:"atelier-2pc-imprimante-exp",dhcp:"atelier-dhcp-v1",multi:"atelier-dhcp-deux-pc-v1",admin:"atelier-dhcp-admin-v1",conflict:"atelier-conflit-ipv4-v1",arp:"atelier-arp-windows-v1",dns:"atelier-dns-enregistrements-v1"};
const button=(id,label=id)=>'<button type="button" id="'+id+'">'+label+'</button>';
const input=(id,label=id,value="",extra="")=>'<label>'+label+' <input id="'+id+'" value="'+value+'" '+extra+'></label>';
const select=(id,options,label=id)=>'<label>'+label+' <select id="'+id+'">'+options.map(([value,name])=>'<option value="'+value+'">'+name+'</option>').join("")+'</select></label>';
const output=id=>'<div id="'+id+'"></div>';
const pre=id=>'<pre id="'+id+'"></pre>';
const section=html=>'<section>'+html+'</section>';
const click=(id,fn)=>$(id).addEventListener("click",fn);
const change=(id,fn)=>$(id).addEventListener("change",fn);
const set=(id,value)=>{$(id).textContent=value;};
const val=id=>$(id).value;
const mount=html=>{root.innerHTML="<h1>Témoin de recette réseau</h1>"+html;};
const two=[["pc-dhcp-01","PC1"],["pc-dhcp-02","PC2"]];
const exp=[["pc-01","PC 1"],["pc-02","PC 2"]];
const leaseDate=seconds=>new Intl.DateTimeFormat("fr-FR",{timeZone:"UTC",day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit",second:"2-digit"}).format(new Date(Date.UTC(2026,10,6,9,15,0)+seconds*1000));
let scenario,engine,seq=0;
const state=()=>engine.getSnapshot(),pc=id=>state().objectsById[id],ip=id=>pc(id).config.ipv4;
const cmd=(type,targetId,params={})=>engine.dispatch({commandVersion:1,id:"m03a-"+(++seq),type,targetId,params,expectedRevision:state().revision});
const query=(sourceId,targetId)=>engine.query({type:"network.ping",sourceId,targetId});
const wire=id=>cmd("network.setLinkConnected",id,{connected:!state().linksById[id].connected});
const setIP=(id,address,prefix=24)=>cmd("network.setIPv4",id,{interfaceId:"eth0",mode:"static",address,prefix});
const source=()=>val("console-pc");
const other=id=>two.find(([x])=>x!==id)[0];
function runPing(anim,sourceId,targetId,onComplete){
 anim.run({sourceName:pc(sourceId).name,sourceAddress:ip(sourceId).address,targetAddress:ip(targetId).address,outcome:query(sourceId,targetId),onComplete});
}
function consoleText(id,full,{dhcp=false,connected=true}={}){
 const c=pc(id),v=c.config.ipv4,o=c.config.networkOptions??{gateway:null,dns:[]};
 if(!full)return formatIpconfig({ipv4:v,gateway:o.gateway,connected});
 const lease=v.lease;
 return formatIpconfigAll({ipv4:v,hostname:c.name,mac:c.config.macAddress,dhcp,connected,gateway:o.gateway,dns:o.dns??[],
  ...(dhcp?{description:"Intel(R) Ethernet Controller (3) I225-V",dhcpServer:lease?pc(lease.serverId)?.config.ipv4.address:undefined,
  leaseStart:lease?leaseDate(lease.start):undefined,leaseEnd:lease?leaseDate(lease.expires):undefined,netbios:v.address?.startsWith("169.254.")?"Activé":undefined}:{})});
}
const consoleButtons=()=>button("ipconfig","ipconfig")+button("ipconfig-all","ipconfig /all");
function initIPv4(){
 mount(section(input("address","IPv4")+button("wrong-ip","Mauvaise IPv4")+button("fix-ip","Rétablir IPv4")+button("toggle-wire","Câble imprimante")+output("link-summary")+output("connectivity"))+section(button("ping","Ping")+pre("terminal")));
 const anim=createPingAnimator($("terminal"));
 const render=()=>{
  $("address").value=ip("pc-01").address;
  set("link-summary",state().linksById["cable-printer"].connected?"branché":"débranché");
  const q=query("pc-01","printer-01");
  set("connectivity",(q.success?"Connectivité disponible":"Connectivité indisponible")+" : "+q.reason);
 };
 const action=fn=>{const r=fn();if(r.status!=="applied")throw Error(r.message??r.code);anim.cancel();render();};
 click("wrong-ip",()=>action(()=>setIP("pc-01","192.168.22.20")));
 click("fix-ip",()=>action(()=>setIP("pc-01",scenario.objects.find(o=>o.id==="pc-01").config.ipv4.address)));
 click("toggle-wire",()=>action(()=>wire("cable-printer")));
 click("ping",()=>runPing(anim,"pc-01","printer-01"));render();
}
function initExperiment(){
 mount(section(output("feedback")+select("device",exp,"Poste")+input("address","IPv4")+button("wrong-ip","Panne PC 2")+button("reset-ip","Rétablir IPv4")
  +'<form id="options-form">'+input("gateway","Passerelle")+input("dns1","DNS 1")+input("dns2","DNS 2")+'<button>Appliquer</button></form>'
  +output("ip-pc2")+'<div id="cables">'+["cable-pc","cable-pc2","cable-printer"].map((id,i)=>button(id,["Câble PC 1","Câble PC 2","Câble imprimante"][i])).join("")+'</div>')
  +section(select("source",exp,"Source")+select("target",[["printer-01","Imprimante"],...exp],"Cible")+output("connectivity")+button("ping","Ping")+pre("terminal"))
  +section(select("console-pc",exp,"Console")+consoleButtons()+pre("windows-console")+'<button id="dhcp-preview" aria-expanded="false">Exemple DHCP</button><pre id="dhcp-example" hidden></pre>'));
 const anim=createPingAnimator($("terminal"));
 let last=null;
 const cable=id=>id==="pc-01"?"cable-pc":"cable-pc2";
 const show=full=>{last=full;set("windows-console",consoleText(source(),full,{connected:state().linksById[cable(source())].connected}));};
 const form=()=>{
  const c=pc(val("device")).config;
  $("address").value=c.ipv4.address;const o=c.networkOptions??{gateway:null,dns:[]};
  $("gateway").value=o.gateway??"";$("dns1").value=o.dns[0]??"";$("dns2").value=o.dns[1]??"";
 };
 const render=()=>{
  const v=ip("pc-02");set("ip-pc2",v.address+"/"+v.prefix);
  const q=query(val("source"),val("target"));set("connectivity",(q.success?"Communication possible":"Communication impossible")+" : "+q.reason);
  form();if(last!==null)show(last);
 };
 const action=fn=>{const r=fn();set("feedback",r.status==="applied"?"Modification appliquée":"Opération refusée : "+(r.message??r.code));anim.cancel();render();};
 click("wrong-ip",()=>{$("device").value="pc-02";action(()=>setIP("pc-02","192.168.22.30"));});
 click("reset-ip",()=>{const id=val("device"),v=scenario.objects.find(o=>o.id===id).config.ipv4;action(()=>setIP(id,v.address,v.prefix));});
 for(const id of ["cable-pc","cable-pc2","cable-printer"])click(id,()=>action(()=>wire(id)));
 $("options-form").addEventListener("submit",e=>{e.preventDefault();action(()=>cmd("network.setNetworkOptions",val("device"),{gateway:val("gateway").trim()||null,dns:[val("dns1").trim(),val("dns2").trim()].filter(Boolean)}));});
 change("device",form);
 for(const id of ["source","target"])change(id,()=>{anim.cancel();render();});
 change("console-pc",()=>{if(last!==null)show(last);});
 click("ipconfig",()=>show(false));click("ipconfig-all",()=>show(true));
 click("ping",()=>runPing(anim,val("source"),val("target")));
 click("dhcp-preview",()=>{
  const area=$("dhcp-example"),open=area.hidden;area.hidden=!open;$("dhcp-preview").setAttribute("aria-expanded",String(open));
  // La maquette historique seule alignait le libellé passerelle sans pointillés.
  if(open)set("dhcp-example",formatIpconfigAll({hostname:"REN-PC-01",dhcp:true,ipv4:{address:"192.168.1.26",prefix:24,lease:{serverId:"sample"}},gateway:"192.168.1.1",dhcpServer:"192.168.1.1",dns:["192.168.1.10","1.1.1.1"],leaseStart:"06/11/2026 à 09:15:00",leaseEnd:"07/11/2026 à 09:15:00"}).replace(/Passerelle par défaut\.+ :/,"Passerelle par défaut  :"));
 });
 render();set("feedback","Scénario chargé.");
}
function initDhcp(){
 const single=mode==="dhcp",admin=mode==="admin",clients=single?[["pc-dhcp","PC"]]:two;
 const ids=clients.map(([id])=>id);
 const clientId=()=>single?ids[0]:source();
 const outIp=id=>single?"client-ip":"ip-"+id,outStatus=id=>single?"client-status":"status-"+id;
 mount(section(output("feedback")+button("toggle-server","Service DHCP")+button("reset","Réinitialiser")
 +clients.map(([id,label])=>'<div>'+label+" "+output(outIp(id))+output(outStatus(id))+button(single?"request":"renew-"+id,"Renouveler")+button(single?"release":"release-"+id,"Libérer")+button(single?"toggle-cable":"wire-"+id,"Câble")+"</div>").join(""))
 +(admin?section(input("pool-start","Début")+input("pool-end","Fin")+input("exclusions","Exclusions")+input("reservation","Réservation PC2")+input("lease-hours","Durée","24",'type="number" min="1"')+button("save-pool","Enregistrer")+output("pool-feedback")+output("pool-summary")+output("time-value")+output("lease-summary")+[12,9,3].map(h=>button("advance-"+h,"Avancer "+h+" h")).join("")):"")
 +section((single?"":select("console-pc",clients,"Console"))+consoleButtons()+pre("console")+button("ping","Ping")+pre("ping-console")));
 const anim=createPingAnimator($("ping-console"));
 const pool=()=>pc("srv-dhcp").config.dhcpPool;
 const time=seconds=>Math.floor(seconds/3600)+" h "+String(Math.floor(seconds%3600/60)).padStart(2,"0");
 const phases={"renewed-t1":"T1 renouvelé","renewed-t2":"T2 renouvelé","t1-failed":"échec T1","t2-failed":"échec T2"};
 const statuses={waiting:"En attente de bail",released:"Adresse DHCP libérée",lease:"Bail DHCP attribué",apipa:"Adresse APIPA obtenue","lease-retained":"Bail valide conservé",expired:"Bail expiré"};
 let last=null;
 const show=full=>{last=full;set("console",consoleText(clientId(),full,{dhcp:true,connected:full||single||state().linksById[clientId()==="pc-dhcp-01"?"cable-dhcp-pc":"cable-dhcp-pc-02"].connected}));};
 const fillPool=()=>{
  const p=pool();$("pool-start").value=p.start;$("pool-end").value=p.end;$("exclusions").value=p.exclusions.join(", ");
  $("reservation").value=p.reservations.find(r=>r.mac.toUpperCase()===pc("pc-dhcp-02").config.macAddress.toUpperCase())?.address??"";
  $("lease-hours").value=String(p.leaseSeconds/3600);
 };
 const render=()=>{
  for(const id of ids){set(outIp(id),ip(id).address??"Aucune adresse IPv4");const status=state().runtime[id]?.dhcpStatus??"waiting";set(outStatus(id),statuses[status]??status);}
  if(admin){
   set("pool-summary","Durée des nouveaux baux : "+pool().leaseSeconds/3600+" h");
   set("time-value",time(state().simulationClock));
   set("lease-summary",ids.map((id,i)=>{
    const l=ip(id).lease,phase=state().runtime[id]?.dhcpLeasePhase,label="PC "+(i+1);
    if(!l)return label+" : "+(state().runtime[id]?.dhcpStatus==="apipa"?"APIPA":"aucun bail actif");
    const duration=l.expires-l.start;
    return label+" : T1 à "+time(l.start+Math.floor(duration/2))+", T2 à "+time(l.start+Math.floor(duration*0.875))+", expiration à "+time(l.expires)+(phase?" · "+(phases[phase]??phase):"");
   }).join(" | "));
  }
  if(last!==null)show(last);
 };
 const action=(type,id,params)=>{const r=cmd(type,id,params);set("feedback",r.status==="applied"?"Modification appliquée":"Opération refusée : "+(r.message??r.code));anim.cancel();render();return r;};
 for(const id of ids){
  const choose=()=>{if(!single)$("console-pc").value=id;};
  click(single?"request":"renew-"+id,()=>{
   choose();const r=action("dhcp.request",id),status=state().runtime[id].dhcpStatus;
   if(r.status==="applied"){last=null;set("console",formatIpconfigRenew({ipv4:ip(id),status,gateway:pc(id).config.networkOptions?.gateway}));set("feedback",status==="apipa"?"aucune réponse DHCP, adresse APIPA attribuée":statuses[status]??status);}
  });
  click(single?"release":"release-"+id,()=>{
   choose();const r=action("dhcp.release",id);if(r.status==="applied"){last=null;set("console",formatIpconfigRelease({ipv4:ip(id)}));}
  });
  click(single?"toggle-cable":"wire-"+id,()=>{
   const cable=single?"cable-dhcp-server":id==="pc-dhcp-01"?"cable-dhcp-pc":"cable-dhcp-pc-02";
   action("network.setLinkConnected",cable,{connected:!state().linksById[cable].connected});
  });
 }
 click("toggle-server",()=>action("dhcp.setServerEnabled","srv-dhcp",{enabled:!pc("srv-dhcp").config.dhcpEnabled}));
 click("reset",()=>{engine=createEngine(scenario);last=null;anim.cancel();set("console","");if(admin){fillPool();set("pool-feedback","");}render();set("feedback","Scénario réinitialisé.");});
 if(admin){
  fillPool();
  click("save-pool",()=>{
   const hours=Number(val("lease-hours"));
   if(!Number.isInteger(hours)||hours<1||hours>720){set("pool-feedback","Durée invalide");return;}
   const reservation=val("reservation").trim();
   const r=action("dhcp.configurePool","srv-dhcp",{start:val("pool-start").trim(),end:val("pool-end").trim(),exclusions:val("exclusions").split(",").map(x=>x.trim()).filter(Boolean),reservations:reservation?[{mac:pc("pc-dhcp-02").config.macAddress,address:reservation}]:[],leaseSeconds:hours*3600});
   set("pool-feedback",r.status==="applied"?"Configuration enregistrée":"Configuration refusée");
  });
  for(const h of [12,9,3])click("advance-"+h,()=>action("dhcp.advanceTime","srv-dhcp",{seconds:h*3600}));
 }
 click("ipconfig",()=>show(false));click("ipconfig-all",()=>show(true));
 if(!single)change("console-pc",()=>{anim.cancel();if(last!==null)show(last);});
 click("ping",()=>runPing(anim,clientId(),"printer-dhcp"));render();set("feedback","Scénario chargé.");
}
function initStaticPair(){
 const arp=mode==="arp";
 mount(section("<p>PC1 / PC2</p>"+output("feedback")+select("console-pc",two,"Poste")+output("ip-pc-dhcp-02")+input("new-address","Adresse PC2","192.168.10.21")+button("save-address","Appliquer"))
 +section(consoleButtons()+(arp?button("arp-a","arp -a")+button("arp-d","arp -d *"):"")+pre("console"))
 +section(button(arp?"ping-printer":"ping","Ping imprimante")+button("ping-peer","Ping autre PC")+pre("ping-console")));
 const anim=createPingAnimator($("ping-console"));
 const showArp=()=>set("console",formatArpTable({interfaceAddress:ip(source()).address,entries:engine.query({type:"network.arpTable",sourceId:source()}).entries}));
 const show=full=>set("console",consoleText(source(),full));
 const ping=target=>{
  const id=source();
  runPing(anim,id,target,arp?({success})=>{if(success){const r=cmd("network.arpLearn",id,{peerId:target});if(r.status!=="applied")throw Error(r.message??r.code);}}:undefined);
 };
 click("ipconfig",()=>show(false));click("ipconfig-all",()=>show(true));
 if(arp){
  click("arp-a",showArp);
  click("arp-d",()=>{const r=cmd("network.arpClear",source());if(r.status==="applied")set("console",formatArpClear());});
 }
 change("console-pc",()=>{anim.cancel();set("console","");});
 click(arp?"ping-printer":"ping",()=>ping("printer-dhcp"));
 click("ping-peer",()=>ping(other(source())));
 click("save-address",()=>{const r=setIP("pc-dhcp-02",val("new-address").trim());set("feedback",r.status==="applied"?"Adresse modifiée":"Adresse refusée");set("ip-pc-dhcp-02",ip("pc-dhcp-02").address);anim.cancel();});
 set("ip-pc-dhcp-02",ip("pc-dhcp-02").address);set("feedback","Scénario chargé.");
}
function initDns(){
 mount(section(output("status")+button("dhcp","DHCP")+input("lookup-name","Nom","atelier.test")+select("lookup-type",["A","MX","TXT","AAAA","PTR","CNAME"].map(t=>[t,t]),"Type")+button("lookup","nslookup")+button("windows","Résolution Windows")+button("advance","Avancer 300 s")+button("displaydns","ipconfig /displaydns")+button("flushdns","ipconfig /flushdns")+output("origin")+pre("answer")+pre("cache")));
 const id="pc-dhcp-01";
 const cache=()=>engine.query({type:"dns.cache",sourceId:id}).entries??[];
 const render=()=>set("cache",cache().map(e=>[e.name,e.recordType??"A",e.found?"Réponse":"Absence",e.remainingTtl+" s"].join(" ")).join("\n"));
 const action=(type,target,params)=>{const r=cmd(type,target,params);set("status",r.status==="applied"?"Opération effectuée.":"Opération refusée : "+(r.message??r.code));render();return r;};
 const lookup=windows=>{
  const name=val("lookup-name").trim(),recordType=val("lookup-type");
  const r=windows?action("dns.clientResolve",id,{name,recordType}):null;
  if(r&&r.status!=="applied")return;
  const result=r?r.dnsResult:engine.query({type:"dns.resolve",sourceId:id,name,recordType});
  set("answer",formatTypedNslookup({name,recordType,result}));
  set("origin",windows?(result.fromCache?"Réponse depuis le cache du PC":"Interrogation du serveur DNS"):"Interrogation directe du serveur (nslookup, sans cache Windows)");
 };
 click("dhcp",()=>action("dhcp.request",id));click("lookup",()=>lookup(false));click("windows",()=>lookup(true));
 click("advance",()=>action("simulation.advanceTime","simulation-clock",{seconds:300}));
 click("displaydns",()=>set("answer",formatDisplayDns({entries:cache()})));
 click("flushdns",()=>{const r=action("dns.flushCache",id);if(r.status==="applied")set("answer",formatFlushDns());});
 render();set("status","Laboratoire prêt.");
}
function initComponents(){
 const group=(id,values)=>'<div id="'+id+'">'+values.map(x=>'<button type="button" data-mode="'+x+'">'+x+'</button>').join("")+'</div>';
 mount(section('<h2 id="documentation-heading">Composants de commande</h2>'+group("ip-modes",["static","apipa","disconnected"])+pre("ip-output")+group("all-modes",["static","dhcp","apipa","released"])+pre("all-output"))
 +section(button("arp-ping","Entrée témoin")+button("arp-d","arp -d *")+button("arp-a","arp -a")+pre("arp-output"))
 +section(group("dhcp-modes",["release","lease","retained","apipa"])+pre("dhcp-output")));
 const mac=allocateInterfaceMac({assetId:"pc-dhcp",interfaceId:"eth0"}),printerMac=allocateInterfaceMac({assetId:"printer-dhcp",interfaceId:"eth0",occupied:[mac]});
 const v=(address,prefix,lease)=>({address,prefix,...(lease?{lease}:{})});
 const ipView=m=>set("ip-output",formatIpconfig({ipv4:m==="apipa"?v("169.254.10.20",16):v("192.168.10.20",24),connected:m!=="disconnected",gateway:m==="static"?"192.168.10.1":null}));
 const allView=m=>{
  const cfg={hostname:"PC1",mac,ipv4:v("192.168.10.20",24),gateway:"192.168.10.1",dns:["192.168.10.10","1.1.1.1"],dhcp:false};
  if(m==="dhcp")Object.assign(cfg,{ipv4:v("192.168.10.100",24,{serverId:"srv-dhcp"}),dhcp:true,dhcpServer:"192.168.10.2",leaseStart:"06/11/2026 09:15",leaseEnd:"07/11/2026 09:15"});
  if(m==="apipa"||m==="released")Object.assign(cfg,{dhcp:true,ipv4:m==="apipa"?v("169.254.10.20",16):v(null,null),gateway:null,dns:[]});
  set("all-output",formatIpconfigAll(cfg));
 };
 const dhcpView=m=>set("dhcp-output",m==="release"?formatIpconfigRelease({ipv4:v(null,null)}):formatIpconfigRenew({ipv4:m==="apipa"?v("169.254.10.20",16):v("192.168.10.100",24),status:m==="retained"?"lease-retained":m,gateway:"192.168.10.1"}));
 // Uniquement des entrées de démonstration du formateur pur, jamais un cache réseau simulé.
 let entries=[];
 const arpView=()=>set("arp-output",formatArpTable({interfaceAddress:"192.168.10.20",entries}));
 click("arp-a",arpView);click("arp-ping",()=>{entries=[{address:"192.168.10.50",mac:printerMac,type:"dynamique"}];arpView();});click("arp-d",()=>{entries=[];set("arp-output",formatArpClear());});
 for(const [id,fn] of [["ip-modes",ipView],["all-modes",allView],["dhcp-modes",dhcpView]])$(id).addEventListener("click",e=>{const b=e.target.closest("button[data-mode]");if(b)fn(b.dataset.mode);});
 ipView("static");allView("static");dhcpView("release");arpView();
}
if(mode==="components")initComponents();
else{
 if(!Object.hasOwn(fixtures,mode))throw Error("Témoin inconnu");
 const response=await fetch("../scenarios/"+fixtures[mode]+".json",{cache:"no-store"});
 if(!response.ok)throw Error("Scénario indisponible : "+response.status);
 scenario=await response.json();engine=createEngine(scenario);
 if(mode==="ipv4")initIPv4();
 else if(mode==="experiment")initExperiment();
 else if(["dhcp","multi","admin"].includes(mode))initDhcp();
 else if(["conflict","arp"].includes(mode))initStaticPair();
 else initDns();
}
