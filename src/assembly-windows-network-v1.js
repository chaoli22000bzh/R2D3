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
 if(vpn.connected)lines.push("","Carte VPN nomade :", "   Adresse IPv4 . . . . . . . . . : "+vpn.session.vpnAddress,"   État . . . . . . . . . . . . : Connecté");
 return {success:true,output:lines.join("\\n")};
}
export function executeWindowsNetworkCommand({assembly,assetId,portId,commandId,command}){
 const line=String(command??"").trim(),words=line.toLowerCase().split(/\s+/);
 const fail=message=>({success:false,output:message});
 const applied=(type,params)=>assembly.dispatch({commandVersion:1,id:commandId(),type,targetId:assetId,params});
 const asset=assembly.query({type:"asset.get",targetId:assetId}).asset;
 if(!asset||asset.status!=="En service")return fail("Poste indisponible.");
 const ports=windowsArpInterfaces(assembly,assetId);
 if(words[0]==="ipconfig"&&(words.length===1||words.length===2&&words[1]==="/all"))return ipconfig(assembly,asset,words.length===2);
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
  const address=words[1];
  if(!/^\d{1,3}(\.\d{1,3}){3}$/.test(address)||address.split(".").some(n=>Number(n)>255))
   return fail("Adresse IPv4 invalide.");
  const addressed=ports.filter(p=>p.ipv4.address);
  const source=addressed.find(p=>p.id===portId)??(!portId&&addressed.length===1?addressed[0]:null);
  if(!source)return fail("Sélectionner une interface disposant d'une adresse IPv4.");
  const result=assembly.query({type:"network.pingAddress",sourceId:assetId,sourcePortId:source.id,address});
  if(!result.success)return fail(result.reason??"Destination inaccessible.");
  // La décision de prochain saut appartient exclusivement au moteur ARP.
  if(source.ipv4.address===address)return {success:true,output:"Réponse de "+address+" : adresse locale."};
  const learned=applied("network.arpLearn",{portId:source.id,peerAddress:address});
  const output="Réponse de "+address+".";
  return {success:true,output:learned.status==="applied"?output:output+"\nCache ARP non actualisé : "+(learned.message??"prochain saut non confirmé.")};
 }
 return fail("Commande non prise en charge. Commandes disponibles : ipconfig, ipconfig /all, ping <IPv4>, arp -a, arp -d *.");
}
export function mountAssemblyWindowsNetwork({root,assembly,assetId,commandId}){
 const doc=root.ownerDocument;
 const el=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const form=el("form"),iface=el("select"),input=el("input"),submit=el("button","Exécuter"),output=el("pre");
 const label=el("label","Interface source du ping ");label.append(iface);
 input.type="text";input.name="windows-network-command";input.placeholder="arp -a";input.autocomplete="off";input.spellcheck=false;input.setAttribute("aria-label","Commande Windows");
 submit.type="submit";iface.name="windows-network-interface";
 form.style.display="flex";form.style.flexWrap="wrap";form.style.gap=".5rem";
 input.style.flex="1 1 12rem";input.style.minWidth="0";
 output.style.overflowX="auto";output.style.whiteSpace="pre";output.style.fontFamily="monospace";
 output.style.maxHeight="24rem";output.style.overflowY="auto";output.setAttribute("role","log");
 const prompt="C:\\Users\\technicien>";
 output.textContent=prompt;
 form.append(input,submit);
 root.replaceChildren(el("p","Commandes : ipconfig /all, ping IPv4, arp -a, arp -d *"),label,form,output);
 function refresh(){
  const previous=iface.value,ports=windowsArpInterfaces(assembly,assetId).filter(p=>p.ipv4.address);
  const options=ports.map(p=>{const o=el("option",p.name+" · "+p.ipv4.address);o.value=p.id;return o;});
  if(ports.length!==1){const empty=el("option",ports.length?"Choisir une interface":"Aucune IPv4 attribuée");empty.value="";options.unshift(empty);}
  iface.replaceChildren(...options);
  if(ports.some(p=>p.id===previous))iface.value=previous;
  else if(ports.length===1)iface.value=ports[0].id;
  else iface.value="";
 }
 form.onsubmit=event=>{
  event.preventDefault();
  const command=input.value.trim();if(!command)return;
  const r=executeWindowsNetworkCommand({assembly,assetId,portId:iface.value,commandId,command});
  output.textContent+=command+"\n"+(r.output?r.output+"\n":"")+"\n"+prompt;
  output.scrollTop=output.scrollHeight;input.value="";input.focus();
 };
 refresh();const unsubscribe=assembly.subscribe(refresh);
 return {destroy(){unsubscribe();form.onsubmit=null;root.replaceChildren();}};
}
