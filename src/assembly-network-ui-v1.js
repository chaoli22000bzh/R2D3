import {bindIpv4Mode} from "./ipv4-admin-fields.js?v=1.0.0";
import {byAssetName} from "./asset-name-order.js";
/* A2.2 : configuration explicite d'une interface, sans acquisition DHCP. */
export function mountAssemblyNetwork({root,assembly,commandId,fixedAssetId=null,selectedOnly=false}){
 const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const label=(title,n)=>{const l=el("label",title+" ");l.append(n);return l;};
 const select=(name,options,value)=>{const n=el("select");n.name=name;for(const [v,t] of options){const o=el("option",t);o.value=v;n.append(o);}if(options.some(([v])=>v===value))n.value=value;return n;};
 const input=(name,value,width)=>{const n=el("input");n.name=name;n.value=value??"";n.style.width=width;return n;};
 const button=(title,fn)=>{const n=el("button",title);n.type="button";n.onclick=fn;return n;};
 const body=el("div"),notice=el("p");notice.setAttribute("role","status");
 root.replaceChildren(...(selectedOnly?[]:[el("h2","Interfaces réseau")]),body,notice);
 let assetId=fixedAssetId??"",portId="",vpnRouterId="";
 function act(type,params){
  const r=assembly.dispatch({commandVersion:1,id:commandId(),type,targetId:assetId,params,expectedRevision:assembly.getSnapshot().revision});
  let message=r.result?.message??r.message??r.code??"Commande appliquée.";
  if(r.status==="applied"){
   if(type==="network.wifi.connect"&&r.result?.association?.success)message="Wi-Fi associé avec succès.";
   if(type==="network.wifi.disconnect")message="Wi-Fi déconnecté.";
   if(r.result?.dhcpStatus)message="DHCP : "+(r.result.configuration?.address??"aucune adresse")+" ("+r.result.dhcpStatus+")";
  }
  notice.textContent=message;
  notice.dataset.success=String(r.status==="applied"&&!(type==="network.wifi.connect"&&params.automatic&&r.result?.connected===false));
 }
 function renderVpn(assets){
  const candidates=assets.filter(a=>a.id!==assetId&&a.routerConfig?.remoteVpn);
  if(!candidates.length)return;
  const tunnel=assembly.query({type:"network.vpn.remote.status",clientId:assetId});
  const form=el("div");form.className="park-fields";
  if(tunnel.session){
   form.append(el("p",(tunnel.connected?"VPN connecté":"VPN interrompu (adresse réservée)")+" · "+tunnel.session.vpnAddress),
    button("Déconnecter le VPN",()=>act("network.vpn.remote.disconnect",{})));
  }else{
   const router=select("network-vpn-router",[["","Choisir un service VPN"],...candidates.map(a=>[a.id,a.name])],vpnRouterId);
   const address=input("network-vpn-ip","","16ch"),remotePort=input("network-vpn-port","","12ch");
   remotePort.type="number";remotePort.inputMode="numeric";remotePort.min=1;remotePort.max=65535;
   const protocol=select("network-vpn-protocol",[["tcp","TCP"],["udp","UDP"]],"tcp");
   const username=input("network-vpn-user","","16ch"),password=input("network-vpn-password","","16ch");
   password.type="password";
   const populateServer=()=>{
    const server=candidates.find(a=>a.id===router.value),config=server?.routerConfig.remoteVpn;
    address.value=server?assembly.query({type:"network.interfaces",targetId:server.id}).interfaces.find(p=>p.id===config?.wanPortId)?.ipv4?.address??"":"";
    remotePort.value=config?.transport?.port??"";protocol.value=config?.transport?.protocol??"tcp";
   };
   router.onchange=()=>{vpnRouterId=router.value;populateServer();};
   populateServer();
   form.append(label("Service VPN",router),label("Adresse distante",address),label("Protocole",protocol),
    label("Port distant",remotePort),label("Utilisateur",username),label("Mot de passe fictif",password),
    button("Connecter le VPN",()=>act("network.vpn.remote.connect",{routerId:router.value,clientPortId:portId,
     serverAddress:address.value.trim(),port:remotePort.value?Number(remotePort.value):undefined,
     protocol:protocol.value,username:username.value.trim(),password:password.value})));
  }
  body.append(el("h3","VPN nomade"),form);
 }
 function render(){
  const assets=[...assembly.query({type:"asset.list"}).assets].sort(byAssetName);
  if(fixedAssetId)assetId=fixedAssetId;
  if(!assets.some(a=>a.id===assetId))assetId="";
  const assetsSelect=select("network-asset",[["","Choisir un équipement"],...assets.map(a=>[a.id,a.name])],assetId);
  assetsSelect.onchange=()=>{assetId=assetsSelect.value;portId="";vpnRouterId="";render();};
  body.replaceChildren(...(fixedAssetId?[]:[label("Équipement",assetsSelect)]));
  if(!assetId){
   if(fixedAssetId)body.append(el("p","Équipement indisponible."));
   return;
  }
  for(const item of assembly.query({type:"network.notifications",targetId:assetId}).notifications??[]){const alert=el("p",item.message);alert.setAttribute("role","alert");body.append(alert);}
  const current=assets.find(a=>a.id===assetId),internal=new Set(current.boxConfig?.internalPortIds??[]);
  const physical=current.ports.filter(p=>!internal.has(p.id));
  const ports=(assembly.query({type:"network.interfaces",targetId:assetId}).interfaces??[]).filter(p=>!internal.has(p.id));
  for(const p of physical.filter(p=>p.type==="cellular"&&!ports.some(q=>q.id===p.id)))ports.push(p);
  if(!ports.some(p=>p.id===portId))portId=fixedAssetId&&!selectedOnly&&ports.length===1?ports[0].id:"";
  if(fixedAssetId&&!selectedOnly&&!ports.length)body.append(el("p","Aucune interface configurable."));
  const portSelect=select("network-port",[["","Choisir une interface"],...ports.map(p=>[p.id,p.name+" ("+(p.type==="wifi"?"Wi-Fi":p.type==="ethernet-fibre"?"Ethernet fibre":p.type==="cellular"?"Mobile":"Ethernet")+")"])],portId);
  portSelect.onchange=()=>{portId=portSelect.value;render();};
  if(!selectedOnly){
   if(fixedAssetId&&ports.length===1)body.append(el("p","Interface : "+ports[0].name));
   else if(!fixedAssetId||ports.length)body.append(label("Interface",portSelect));
  }
  const mapping=new Map(assembly.query({type:"network.projection"}).mapping.map(m=>[m.portId,m]));
  const configured=new Map(ports.map(p=>[p.id,p]));
  for(const p of (selectedOnly?[]:physical.filter(p=>["ethernet-rj45","ethernet-fibre","wifi"].includes(p.type)))){
   const association=p.type==="wifi"?assembly.query({type:"network.wifi.association",targetId:assetId,portId:p.id}):null;
   const peer=association?.success?assets.find(a=>a.id===association.apId):null;
   const state=association?(association.success?"Associé · "+association.ssid+" · "+(peer?.name??association.apId)+" · "+association.band+" GHz":"Non associé"):
    p.connectedCableIds?.length?"Port occupé par un cordon":"Port libre";
   const ip=configured.get(p.id)?.ipv4;
   const address=!configured.has(p.id)?"non exposée par le moteur":ip?.address?ip.address+"/"+ip.prefix:"aucune adresse";
   const line=el("p",p.name+" : "+state+" ; IPv4 : "+address+(ip?.mode?" ("+ip.mode.toUpperCase()+")":""));
   line.dataset.interfaceSummary=p.id;body.append(line);
  }
  const port=ports.find(p=>p.id===portId);if(!port)return;
  if(selectedOnly)body.append(el("h3","Interface "+port.name));
  if(port.type==="cellular"){
   const mobile=assembly.query({type:"network.cellular.status",targetId:assetId,portId});
   const sim=select("network-mobile-sim",[["","SIM absente"],["4G","SIM 4G"],["5G","SIM 5G"],["6G","SIM 6G"]],mobile.sim??"");
   const active=el("input");active.type="checkbox";active.checked=mobile.active;
   const update=()=>{active.disabled=!sim.value;if(!sim.value)active.checked=false;};
   sim.onchange=update;update();
   body.append(label("Carte SIM",sim),label("Connexion mobile",active),
    button("Appliquer",()=>act("network.cellular.configure",{portId,sim:sim.value||null,active:active.checked})),
    el("p",mobile.connected?"Connecté · "+mobile.configuration.address+"/"+mobile.configuration.prefix:
     !mobile.sim?"SIM absente":mobile.active?"Connexion indisponible":"Connexion désactivée"));
   renderVpn(assets);
   return;
  }
  const m=mapping.get(portId);
  body.append(el("p","État équipement : "+(m?.administrativeStatus??"inconnu")));
  if(m?.configurationDeferred){body.append(el("p","Configuration dédiée à un lot ultérieur."));return;}
  const v=port.ipv4,mode=select("network-mode",[["static","Statique"],["dhcp","DHCP"]],v?.mode??"dhcp");
  const fields=el("div");fields.className="park-fields";
  const address=input("network-address","","16ch"),prefix=input("network-prefix","","5ch"),gateway=input("network-gateway","","16ch"),dns1=input("network-dns1","","16ch"),dns2=input("network-dns2","","16ch");
  prefix.type="number";prefix.inputMode="numeric";prefix.min="1";prefix.max="30";prefix.step="1";
  const fixed=el("div");fixed.className="park-fields";fixed.append(label("IPv4",address),label("CIDR",prefix),label("Passerelle",gateway),label("DNS 1",dns1),label("DNS 2",dns2));
  bindIpv4Mode(mode,[address,prefix,gateway,dns1,dns2],{configured:v,effective:v});
  fields.append(label("Mode",mode),fixed,button("Enregistrer IPv4",()=>{
   const configuration=mode.value==="dhcp"?{mode:"dhcp",status:"disconnected",address:null,prefix:null,gateway:null,dns:[]}:
    {mode:"static",status:"disconnected",address:address.value.trim(),prefix:prefix.value.trim()?Number(prefix.value):null,gateway:gateway.value.trim()||null,dns:[dns1.value.trim(),dns2.value.trim()].filter(Boolean)};
   act("network.ipv4.set",{portId,configuration});
  }),button("Retirer IPv4",()=>act("network.ipv4.set",{portId,configuration:null})));
  body.append(fields);
  if(!v)body.append(el("p","Aucun adressage configuré."));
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
   const radioStatus=assembly.query({type:"radio.client.status",targetId:assetId,portId});
   if(radioStatus?.positioned){
    const peer=assets.find(a=>a.id===radioStatus.apId);
    body.append(el("p","Borne associée : "+(radioStatus.connected?(radioStatus.apName??peer?.name??radioStatus.apId):"Non associé")+
     (radioStatus.bssid?" · BSSID : "+radioStatus.bssid:"")+
     (Number.isFinite(radioStatus.rssi)?" · "+radioStatus.rssi+" dBm":"")),
     button("Connecter",()=>act("network.wifi.connect",{portId,automatic:true})),
     button("Déconnecter",()=>act("network.wifi.disconnect",{portId})));
   }else{
    const choices=assets.flatMap(a=>{const wifi=a.boxConfig?(a.boxConfig.mode==="router"?a.boxConfig.wifi:null):a.wifiConfig;return wifi?.enabled?wifi.ssids.filter(s=>s.enabled&&s.name===w?.ssid).map(s=>[a.id+"|"+s.id,a.name+" / "+s.name]):[];});
    const ap=select("network-ap",[["","Choisir une borne"],...choices],w?.association?w.association.apId+"|"+w.association.ssidId:"");
    body.append(label("Borne",ap),button("Connecter",()=>{const [apId,ssidId]=ap.value.split("|");if(apId&&ssidId)act("network.wifi.connect",{portId,apId,ssidId});}),button("Déconnecter",()=>act("network.wifi.disconnect",{portId})));
   }
  }
  renderVpn(assets);
 }
 const unsubscribe=assembly.subscribe(render);render();return {selectPort(id){portId=id;render();return portId===id;},selectAsset(id){if(fixedAssetId&&id!==fixedAssetId)return false;assetId=id;portId="";render();return assetId===id;},destroy(){unsubscribe();root.replaceChildren();}};
}
