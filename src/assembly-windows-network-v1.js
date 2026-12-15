import {createPingAnimator} from "./ping-animation-v29.js?v=29.1";
import {formatDisplayDns,formatNslookup,formatTypedNslookup} from "./windows-dns-format-v27.js";
/* AUD-018 : raccordement de l'invite Windows au parc réel.
 * Aucun cache ARP dans l'interface, aucune simulation de réseau parallèle.
 */
const arpMedia=new Set(["ethernet-rj45","ethernet-fibre","wifi"]);
export function windowsArpInterfaces(assembly,assetId){
 const result=assembly.query({type:"network.interfaces",targetId:assetId});
 return (result.interfaces??[]).filter(p=>arpMedia.has(p.type)&&p.ipv4);
}
// Le bail Core est l'unique preuve d'identité du serveur DHCP.
function dhcpServerLabel(assembly,lease){
 if(!lease?.serverId)return "Non attribué";
 const projection=assembly.query({type:"network.projection"});
 const object=projection.scenario?.objects?.find(o=>o.id===lease.serverId);
 const mapping=projection.mapping?.find(m=>m.objectId===lease.serverId);
 const assetId=mapping?.assetId??object?.assetId;
 const asset=assetId&&assembly.query({type:"asset.get",targetId:assetId}).asset;
 if(!asset)return object?.name??lease.serverId;
 let addresses=[];
 if(mapping){const p=(assembly.query({type:"network.interfaces",targetId:assetId}).interfaces??[]).find(p=>p.id===mapping.portId);
  addresses=[asset.routerConfig?.interfaces?.[mapping.portId]?.address??p?.ipv4?.address];}
 else if(asset.routerConfig)addresses=Object.values(asset.routerConfig.interfaces).filter(i=>["lan","dmz"].includes(i.role)&&i.mode==="static").map(i=>i.address);
 else if(asset.boxConfig&&lease.serverId.endsWith("/box-lan-dhcp"))addresses=[asset.boxConfig.lan.address];
 else if(asset.routingConfig)addresses=Object.values(asset.routingConfig.interfaces).filter(i=>i.enabled).map(i=>i.address);
 else addresses=(assembly.query({type:"network.interfaces",targetId:assetId}).interfaces??[]).filter(p=>p.ipv4?.mode==="static").map(p=>p.ipv4.address);
 addresses=[...new Set(addresses.filter(Boolean))];
 return addresses.length===1?addresses[0]+" ("+asset.name+")":asset.name+" (adresse de service non déterminée)";
}
function subnetMask(prefix){return Number.isInteger(prefix)&&prefix>=0&&prefix<=32?[0,1,2,3].map(i=>255-Math.max(0,2**Math.max(0,8-Math.max(0,prefix-i*8))-1)).join("."):"Non attribué";}
function ipconfig(assembly,asset,all){
 const network=assembly.query({type:"network.snapshot"}).state;
 const ports=assembly.query({type:"network.interfaces",targetId:asset.id}).interfaces??[];
 const lines=["Configuration IP de Windows", "", "Nom de l’hôte . . . . . . . . . . : "+asset.name];
 for(const p of ports){
  const v=p.ipv4,core=network.objectsById[asset.id+"/interface/"+p.id]?.config;
  const lease=core?.ipv4?.lease;
  lines.push("","Carte "+p.name+" :", "   Adresse IPv4 . . . . . . . . . : "+(v?.address??"Non attribuée"),"   Masque de sous-réseau . . . . : "+subnetMask(v?.prefix),"   Passerelle par défaut . . . . : "+(v?.gateway??""));
  if(all)lines.push("   Adresse physique . . . . . . : "+(p.macAddress??"Non disponible"),"   DHCP activé . . . . . . . . . : "+(v?.mode==="dhcp"?"Oui":"Non"),"   Serveur DHCP . . . . . . . . : "+(v?.mode==="dhcp"?dhcpServerLabel(assembly,lease):"Sans objet"),"   Serveurs DNS . . . . . . . . : "+(v?.dns??[]).join(", "),...(lease?["   Bail obtenu (temps simulé) . : "+lease.start+" s","   Bail expire (temps simulé) . : "+lease.expires+" s"]:[]));
 }
 const vpn=assembly.query({type:"network.vpn.remote.status",clientId:asset.id});
 if(vpn.session){
  const router=assembly.query({type:"asset.get",targetId:vpn.session.routerId}).asset;
  const cfg=router?.routerConfig?.remoteVpn;
  lines.push("","Carte VPN nomade :", "   Adresse IPv4 . . . . . . . . . : "+vpn.session.vpnAddress,
   "   Masque de sous-réseau . . . . : "+subnetMask(cfg?.vpnPrefix),
   "   État . . . . . . . . . . . . : "+(vpn.connected?"Connecté":"Interrompu"));
  if(all)lines.push("   Serveurs DNS . . . . . . . . : "+(vpn.session.dnsServers??[]).join(", "));
 }
 return {success:true,output:lines.join("\n")};
}
export function executeWindowsNetworkCommand(options){
 const {assembly,assetId,portId,command}=options,perform=()=>executeWindowsNetworkCommandNative(options);
 return assembly.traceOperation?assembly.traceOperation({source:"windows.command",action:"windows.command",targetId:assetId,request:{command,portId}},perform):perform();
}
function executeWindowsNetworkCommandNative({assembly,assetId,portId,commandId,command}){
 const line=String(command??"").trim(),words=line.toLowerCase().split(/\s+/);
 const fail=message=>({success:false,output:message});
 const applied=(type,params)=>assembly.dispatch({commandVersion:1,id:commandId(),type,targetId:assetId,params});
 const asset=assembly.query({type:"asset.get",targetId:assetId}).asset;
 if(!asset||asset.status!=="En service"||asset.poweredOn===false)return fail("Poste indisponible.");
 const ports=windowsArpInterfaces(assembly,assetId);
 if(words[0]==="ipconfig"&&(words.length===1||words.length===2&&words[1]==="/all"))return ipconfig(assembly,asset,words.length===2);
 const addressed=ports.filter(p=>p.ipv4.address),source=addressed.find(p=>p.id===portId)??(!portId&&addressed.length===1?addressed[0]:null);
 if(words.join(" ")==="ipconfig /displaydns"){
  const entries=ports.flatMap(p=>assembly.query({type:"network.dns.cache",targetId:assetId,portId:p.id}).entries??[]);
  return {success:true,output:formatDisplayDns({entries}).split("\n").slice(1,-1).join("\n").trim()};
 }
 if(words.join(" ")==="ipconfig /flushdns"){
  for(const p of ports){const r=applied("network.dns.flushCache",{portId:p.id});if(r.status!=="applied")return fail(r.message??r.code);}
  return {success:true,output:"Configuration IP de Windows\n\nCache de résolution DNS vidé."};
 }
 if(words[0]==="ipconfig"&&["/release","/renew"].includes(words[1])&&words.length===2){
  const clients=ports.filter(p=>p.ipv4.mode==="dhcp"&&(!portId||p.id===portId));
  if(!clients.length)return fail("Aucune interface DHCP disponible.");
  for(const p of clients){const r=applied(words[1]==="/release"?"network.dhcp.release":"network.dhcp.request",{portId:p.id});if(r.status!=="applied")return fail(r.message??r.code);}
  return ipconfig(assembly,assembly.query({type:"asset.get",targetId:assetId}).asset,false);
 }
 if(words[0]==="nslookup"&&(words.length===2||words.length===3&&/^-(?:type|querytype)=(?:a|aaaa|cname|mx|txt|ptr)$/.test(words[1]))){
  if(!source)return fail("Interface source indisponible.");
  const name=words.at(-1),recordType=words.length===3?words[1].split("=")[1].toUpperCase():"A";
  const result=assembly.query({type:"network.dns.resolve",targetId:assetId,portId:source.id,name,recordType});
  const output=(recordType==="A"?formatNslookup({name,result}):formatTypedNslookup({name,recordType,result})).split("\n").slice(1).join("\n").trim();
  return {success:result.status==="ok"&&result.found===true,output};
 }
 if(words.join(" ")==="arp -a"){
  const tables=[];
  for(const p of ports){
   const result=assembly.query({type:"network.arpTable",sourceId:assetId,sourcePortId:p.id});
   if(result.status!=="ok")return fail("Cache ARP indisponible pour "+p.name+".");
   if(!p.ipv4.address&&!result.entries?.length)continue;
   const rows=(result.entries??[]).map(e=>"  "+e.address.padEnd(24)+e.mac.padEnd(23)+e.type);
   tables.push(["Interface : "+(p.ipv4.address??"IPv4 non attribuée")+" ("+p.name+")",
    "  Adresse Internet         Adresse physique       Type",...rows].join("\n"));
  }
  return {success:true,output:tables.join("\n\n")||"Aucune entrée ARP disponible."};
 }
 if(words.join(" ")==="arp -d *"){
  for(const p of ports){
   const result=assembly.query({type:"network.arpTable",sourceId:assetId,sourcePortId:p.id});
   if(result.status!=="ok")return fail("Cache ARP indisponible pour "+p.name+".");
   if(!result.entries?.length)continue;
   const cleared=applied("network.arpClear",{portId:p.id});
   if(cleared.status!=="applied")return fail(cleared.message??"Purge ARP refusée.");
  }
  return {success:true,output:""};
 }
 if(words[0]==="ping"&&words.length===2){
  let address=words[1];
  if(!source)return fail("Sélectionner une interface disposant d'une adresse IPv4.");
  if(!/^\d{1,3}(\.\d{1,3}){3}$/.test(address)){
   if(/^[0-9.]+$/.test(address))return fail("Adresse IPv4 invalide.");
   const dns=applied("network.dns.clientResolve",{portId:source.id,name:address,recordType:"A"});
   const result=dns.result?.dnsResult;
   if(dns.status!=="applied"||!result?.found||!result.address)return fail("La requête Ping n’a pas pu trouver l’hôte "+address+".");
   address=result.address;
  }
  if(address.split(".").some(n=>Number(n)>255))return fail("Adresse IPv4 invalide.");
  const result=assembly.query({type:"network.pingAddress",sourceId:assetId,sourcePortId:source.id,address});
  if(!result.success)return fail(result.reason??"Destination inaccessible.");
  // La décision de prochain saut appartient exclusivement au moteur ARP.
  if(source.ipv4.address===address)return {success:true,output:"Réponse de "+address+" : adresse locale."};
  if(result.virtualTransport)return {success:true,output:"Réponse de "+address+"."};
  const learned=applied("network.arpLearn",{portId:source.id,peerAddress:address});
  const output="Réponse de "+address+".";
  return {success:true,output:learned.status==="applied"?output:output+"\nCache ARP non actualisé : "+(learned.message??"prochain saut non confirmé.")};
 }
 return fail("'"+line+"' n’est pas reconnu en tant que commande interne ou externe, un programme exécutable ou un fichier de commandes.");
}
export function mountAssemblyWindowsNetwork({root,assembly,assetId,commandId,onResult,animatePing=false}){
 const doc=root.ownerDocument,el=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const form=el("form"),iface=el("select"),input=el("input"),output=el("pre"),consoleRoot=el("div");
 const label=el("label","Interface source ");label.append(iface);
 input.type="text";input.name="windows-network-command";input.autocomplete="off";input.spellcheck=false;input.setAttribute("aria-label","Commande Windows");
 iface.name="windows-network-interface";output.setAttribute("role","log");
 const prompt="C:\\Users\\technicien>";
 output.textContent="Microsoft Windows [version 10.0]\n\n";
 consoleRoot.className="c2win-terminal";form.append(el("span",prompt),input);consoleRoot.append(output,form);root.replaceChildren(label,consoleRoot);
 const ping=animatePing?createPingAnimator(output):null;
 let showingPing=false;
 function resetPing(){
  if(!showingPing)return;
  showingPing=false;
  ping.cancel();
 }
 iface.onchange=resetPing;
 let history=[],cursor=0;
 function refresh(){
  resetPing();
  const previous=iface.value,ports=windowsArpInterfaces(assembly,assetId).filter(p=>p.ipv4.address||p.ipv4.mode==="dhcp");
  const options=ports.map(p=>new Option(p.name+" · "+(p.ipv4.address??"IPv4 non attribuée"),p.id));
  if(ports.length!==1)options.unshift(new Option(ports.length?"Choisir une interface":"Aucune IPv4 attribuée",""));
  iface.replaceChildren(...options);label.hidden=ports.length===1;
  iface.value=ports.some(p=>p.id===previous)?previous:ports.length===1?ports[0].id:"";
 }
 input.onkeydown=e=>{
  if(e.key==="ArrowUp"||e.key==="ArrowDown"){e.preventDefault();cursor=Math.max(0,Math.min(history.length,cursor+(e.key==="ArrowUp"?-1:1)));input.value=history[cursor]??"";}
 };
 form.onsubmit=event=>{
  event.preventDefault();const command=input.value.trim();if(!command)return;
  history.push(command);cursor=history.length;
  resetPing();
  if(command.toLowerCase()==="cls")output.textContent="";
  else{
   const portId=iface.value,r=executeWindowsNetworkCommand({assembly,assetId,portId,commandId,command});
   const target=ping&&/^ping\s+(\S+)$/i.exec(command)?.[1];
   const resolved=/^Réponse de (\d+(?:\.\d+){3})/.exec(r.output)?.[1];
   const address=resolved||target;
   if(target&&/^\d+(?:\.\d+){3}$/.test(address)&&address.split(".").every(n=>Number(n)<=255)&&portId&&!/^Sélectionner/.test(r.output)){
    showingPing=true;
    const scroll=()=>{consoleRoot.scrollTop=consoleRoot.scrollHeight;};
    ping.run({targetInput:target,targetAddress:address,outcome:r,onProgress:scroll,onComplete:scroll});
   }else output.textContent+=prompt+command+"\n"+(r.output?r.output+"\n":"")+"\n";
   try{onResult?.({command,portId,result:r});}catch{/* Un observateur ne modifie pas le résultat natif. */}
  }
  input.value="";input.focus();consoleRoot.scrollTop=consoleRoot.scrollHeight;
 };
 refresh();const unsubscribe=assembly.subscribe(refresh);
 return {destroy(){resetPing();unsubscribe();form.onsubmit=null;root.replaceChildren();}};
}
