/* A2.2 : configuration explicite d'une interface, sans acquisition DHCP. */
export function mountAssemblyNetwork({root,assembly,commandId}){
 const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const label=(title,n)=>{const l=el("label",title+" ");l.append(n);return l;};
 const select=(name,options,value)=>{const n=el("select");n.name=name;for(const [v,t] of options){const o=el("option",t);o.value=v;n.append(o);}if(options.some(([v])=>v===value))n.value=value;return n;};
 const input=(name,value,width)=>{const n=el("input");n.name=name;n.value=value??"";n.style.width=width;return n;};
 const button=(title,fn)=>{const n=el("button",title);n.type="button";n.onclick=fn;return n;};
 const body=el("div"),notice=el("p");notice.setAttribute("role","status");
 root.replaceChildren(el("h2","Interfaces réseau"),body,notice);
 let assetId="",portId="";
 function act(type,params){
  const r=assembly.dispatch({commandVersion:1,id:commandId(),type,targetId:assetId,params,expectedRevision:assembly.getSnapshot().revision});
  notice.textContent=type==="network.wifi.connect"&&r.status==="applied"&&r.result?.association?.success?"Wi-Fi associé avec succès.":type==="network.wifi.disconnect"&&r.status==="applied"?"Wi-Fi déconnecté.":r.result?.dhcpStatus?("DHCP : "+(r.result.configuration?.address??"aucune adresse")+" ("+r.result.dhcpStatus+")"):r.result?.message??r.message??r.code??"Commande appliquée.";notice.dataset.success=String(r.status==="applied");
 }
 function render(){
  const assets=assembly.query({type:"asset.list"}).assets;
  if(!assets.some(a=>a.id===assetId))assetId="";
  const assetsSelect=select("network-asset",[["","Choisir un équipement"],...assets.map(a=>[a.id,a.name])],assetId);
  assetsSelect.onchange=()=>{assetId=assetsSelect.value;portId="";render();};
  body.replaceChildren(label("Équipement",assetsSelect));
  if(!assetId)return;
  for(const item of assembly.query({type:"network.notifications",targetId:assetId}).notifications??[]){const alert=el("p",item.message);alert.setAttribute("role","alert");body.append(alert);}
  const ports=assembly.query({type:"network.interfaces",targetId:assetId}).interfaces;
  if(!ports.some(p=>p.id===portId))portId="";
  const portSelect=select("network-port",[["","Choisir une interface"],...ports.map(p=>[p.id,p.name+" ("+(p.type==="wifi"?"Wi-Fi":"Ethernet")+")"])],portId);
  portSelect.onchange=()=>{portId=portSelect.value;render();};body.append(label("Interface",portSelect));
  const mapping=assembly.query({type:"network.projection"}).mapping;
  for(const p of ports.filter(p=>["ethernet-rj45","ethernet-fibre","wifi"].includes(p.type))){
   const association=p.type==="wifi"?assembly.query({type:"network.wifi.association",targetId:assetId,portId:p.id}):null;
   const point=mapping.find(m=>m.portId===p.id);
   const peer=association?.success?assets.find(a=>a.id===association.apId):null;
   const state=association?(association.success?"Associé · "+p.clientWifi?.ssid+" · "+(peer?.name??association.apId)+" · "+association.band+" GHz":"Non associé"):point?.physicalOccupied?"Port raccordé":"Port libre";
   const ip=p.ipv4;
   const line=el("p",p.name+" : "+state+" ; IPv4 : "+(ip?.address?ip.address+"/"+ip.prefix:"aucune adresse")+(ip?.mode?" ("+ip.mode.toUpperCase()+")":""));
   line.dataset.interfaceSummary=p.id;body.append(line);
  }
  const port=ports.find(p=>p.id===portId);if(!port)return;
  const m=assembly.query({type:"network.projection"}).mapping.find(x=>x.portId===portId);
  body.append(el("p","État équipement : "+(m?.administrativeStatus??"inconnu")+" ; "+(port.type==="wifi"?(assembly.query({type:"network.wifi.association",targetId:assetId,portId}).success?"Wi-Fi associé":"Wi-Fi non associé"):m?.physicalOccupied?"port occupé":"port libre")));
  if(m?.configurationDeferred){body.append(el("p","Configuration dédiée à un lot ultérieur."));return;}
  const v=port.ipv4,mode=select("network-mode",[["static","Statique"],["dhcp","DHCP"]],v?.mode??"dhcp");
  const fields=el("div");fields.className="park-fields";
  const address=input("network-address",v?.address,"16ch"),prefix=input("network-prefix",v?.prefix,"5ch"),gateway=input("network-gateway",v?.gateway,"16ch"),dns1=input("network-dns1",v?.dns?.[0],"16ch"),dns2=input("network-dns2",v?.dns?.[1],"16ch");
  prefix.inputMode="numeric";
  const fixed=el("div");fixed.className="park-fields";fixed.append(label("IPv4",address),label("CIDR",prefix),label("Passerelle",gateway),label("DNS 1",dns1),label("DNS 2",dns2));
  function modeChanged(){for(const n of [address,prefix,gateway,dns1,dns2])n.disabled=mode.value!=="static";}
  mode.onchange=modeChanged;modeChanged();
  fields.append(label("Mode",mode),fixed,button("Enregistrer IPv4",()=>{
   const configuration=mode.value==="dhcp"?{mode:"dhcp",status:"disconnected",address:null,prefix:null,gateway:null,dns:[]}:
    {mode:"static",status:"disconnected",address:address.value.trim(),prefix:prefix.value.trim()?Number(prefix.value):null,gateway:gateway.value.trim()||null,dns:[dns1.value.trim(),dns2.value.trim()].filter(Boolean)};
   act("network.ipv4.set",{portId,configuration});
  }),button("Retirer IPv4",()=>act("network.ipv4.set",{portId,configuration:null})));
  body.append(fields,el("p",v?"Configuration enregistrée : "+(v.mode==="dhcp"?(v.address?"DHCP : "+v.address+"/"+v.prefix:"DHCP (sans adresse)"):v.address+"/"+v.prefix):"Aucun adressage configuré."));
  if(v?.mode==="dhcp"){
   body.append(button("Demander / renouveler le bail",()=>act("network.dhcp.request",{portId})),button("Libérer le bail",()=>act("network.dhcp.release",{portId})));
   const state=assembly.query({type:"network.snapshot"}).state;
   const ip=state.objectsById[m.objectId]?.config.ipv4;
   if(ip?.lease)body.append(el("p","Bail : "+ip.lease.start+" s à "+ip.lease.expires+" s ; reste "+(ip.lease.expires-state.simulationClock)+" s"));
   const runtime=state.runtime[m.objectId];if(runtime?.dhcpLeasePhase)body.append(el("p","Dernière échéance : "+runtime.dhcpLeasePhase));
  }
  if(port.type==="wifi"){
   const w=port.clientWifi,ssid=input("network-ssid",w?.ssid,"22ch"),security=select("network-security",["open","wpa2-personal","wpa3-personal","wpa2-wpa3-personal"].map(x=>[x,x]),w?.security??"open"),password=input("network-password",w?.password,"22ch");password.type="password";
   const radio=el("div");radio.className="park-fields";radio.append(label("SSID",ssid),label("Sécurité",security),label("Mot de passe fictif",password),button("Enregistrer Wi-Fi",()=>act("network.wifi.set",{portId,configuration:{ssid:ssid.value,security:security.value,password:security.value==="open"?"":password.value}})),button("Retirer Wi-Fi",()=>act("network.wifi.set",{portId,configuration:null})));body.append(radio);
   const choices=assets.filter(a=>a.wifiConfig?.enabled&&!a.boxConfig).flatMap(a=>a.wifiConfig.ssids.filter(s=>s.enabled&&s.name===w?.ssid).map(s=>[a.id+"|"+s.id,a.name+" / "+s.name]));
   const ap=select("network-ap",[["","Choisir une borne"],...choices],w?.association?w.association.apId+"|"+w.association.ssidId:"");
   body.append(label("Borne",ap),button("Connecter",()=>{const [apId,ssidId]=ap.value.split("|");if(apId&&ssidId)act("network.wifi.connect",{portId,apId,ssidId});}),button("Déconnecter",()=>act("network.wifi.disconnect",{portId})));
  }
 }
 const unsubscribe=assembly.subscribe(render);render();return {selectAsset(id){assetId=id;portId="";render();return assetId===id;},destroy(){unsubscribe();root.replaceChildren();}};
}
