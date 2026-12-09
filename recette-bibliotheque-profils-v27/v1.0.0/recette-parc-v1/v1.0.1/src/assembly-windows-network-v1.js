/* AUD-018 : raccordement de l'invite Windows au parc réel.
 * Aucun cache ARP dans l'interface, aucune simulation de réseau parallèle.
 */
const arpMedia=new Set(["ethernet-rj45","ethernet-fibre","wifi"]);
export function windowsArpInterfaces(assembly,assetId){
 const result=assembly.query({type:"network.interfaces",targetId:assetId});
 return (result.interfaces??[]).filter(p=>arpMedia.has(p.type)&&p.ipv4);
}
export function executeWindowsNetworkCommand({assembly,assetId,portId,commandId,command}){
 const line=String(command??"").trim(),words=line.toLowerCase().split(/\s+/);
 const fail=message=>({success:false,output:message});
 const applied=(type,params)=>assembly.dispatch({commandVersion:1,id:commandId(),type,targetId:assetId,params});
 const asset=assembly.query({type:"asset.get",targetId:assetId}).asset;
 if(!asset||asset.status!=="En service")return fail("Poste indisponible.");
 const ports=windowsArpInterfaces(assembly,assetId);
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
 return fail("Commande non prise en charge. Commandes disponibles : ping <IPv4>, arp -a, arp -d *.");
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
 root.replaceChildren(el("p","Commandes : ping IPv4, arp -a, arp -d *"),label,form,output);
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
