import {confirmC2} from "./c2-modal-v1.js?v=1.0.0";
import {byAssetName} from "./asset-name-order.js";
/* Banc de recette A2.3 : commandes de composition, sans moteur supplémentaire. */
export function mountAssemblyServices({root,assembly,commandId}){
 const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const label=(title,n)=>{const l=el("label",title+" ");l.append(n);return l;};
 const input=(name,value,width="16ch")=>{const n=el("input");n.name=name;n.value=value??"";n.style.width=width;return n;};
 const select=(name,options,value)=>{const n=el("select");n.name=name;for(const [v,t] of options){const o=el("option",t);o.value=v;n.append(o);}if(options.some(([v])=>v===value))n.value=value;return n;};
 const button=(title,fn)=>{const n=el("button",title);n.type="button";n.onclick=fn;return n;};
 const body=el("div"),notice=el("p");notice.setAttribute("role","status");
 root.replaceChildren(el("h2","Recette DHCP et DNS"),body,notice);
 let serverId="",poolId="",clientId="",portId="",name="host.atelier.test",recordType="A",seconds="60";
 function show(value,success){notice.textContent=value;notice.dataset.success=String(success);}
 function act(type,targetId,params){
  const r=assembly.dispatch({commandVersion:1,id:commandId(),type,targetId,params});
  show(r.result?.dnsResult?format(r.result.dnsResult):r.result?.message??r.message??r.code??"Commande appliquée.",r.status==="applied");return r;
 }
 function format(r){return r.status==="ok"?(r.found===false?"Nom introuvable":(r.records??[]).map(x=>x.type+" "+x.value).join(", ")||r.address||"Réponse reçue")+(r.fromCache?" (cache)":""):r.reason??r.message??"Résolution indisponible";}
 function render(){
  const assets=[...assembly.query({type:"asset.list"}).assets].sort(byAssetName),state=assembly.query({type:"network.snapshot"}).state;
  body.replaceChildren(el("h3","Horloge de simulation"));
  const tick=input("service-seconds",seconds,"9ch");tick.inputMode="numeric";tick.oninput=()=>seconds=tick.value;
  body.append(el("p","Temps simulé : "+state.simulationClock+" s"),label("Secondes",tick),button("Avancer",()=>act("simulation.advanceTime","simulation-clock",{seconds:Number(tick.value)})));
  body.append(el("h3","Serveur DHCP"));
  const servers=assets.filter(a=>a.dhcpServerConfig);
  const srv=select("service-dhcp-server",[["","Choisir un serveur"],...servers.map(a=>[a.id,a.name])],serverId);
  srv.onchange=()=>{serverId=srv.value;poolId="";render();};body.append(label("Serveur",srv));
  const server=servers.find(a=>a.id===serverId);
  if(server){
   const config=server.dhcpServerConfig;
   body.append(el("p",config.enabled?"Service actif":"Service arrêté"));
   body.append(button(config.enabled?"Arrêter DHCP":"Démarrer DHCP",()=>act("network.dhcp.configure",server.id,{configuration:{...config,enabled:!config.enabled}})));
   const ps=select("service-pool",[["","Choisir une plage"],...config.pools.map(p=>[p.id,p.id+" : "+p.start+" - "+p.end])],poolId);
   ps.onchange=()=>{poolId=ps.value;render();};body.append(label("Plage",ps));
   const pool=config.pools.find(p=>p.id===poolId);
   if(pool){
    const row=el("div");row.className="park-fields";
    const start=input("service-pool-start",pool.start),end=input("service-pool-end",pool.end),duration=input("service-pool-duration",pool.leaseSeconds,"10ch");
    row.append(label("Début",start),label("Fin",end),label("Durée (s)",duration),button("Modifier la plage",()=>act("network.dhcp.configure",server.id,{configuration:{...config,pools:config.pools.map(p=>p.id===pool.id?{...p,start:start.value.trim(),end:end.value.trim(),leaseSeconds:Number(duration.value)}:p)}})),button("Supprimer la plage",async()=>{const pools=config.pools.filter(p=>p.id!==pool.id);if(await confirmC2("Supprimer cette plage DHCP ?",root.ownerDocument,"Supprimer"))act("network.dhcp.configure",server.id,{configuration:{...config,pools,enabled:pools.length?config.enabled:false}});}));
    body.append(row);
   }
  }
  body.append(el("h3","Client DNS"));
  const cs=select("service-dns-client",[["","Choisir un équipement"],...assets.map(a=>[a.id,a.name])],clientId);cs.onchange=()=>{clientId=cs.value;portId="";render();};body.append(label("Équipement",cs));
  if(!assets.some(a=>a.id===clientId))return;
  const ports=assembly.query({type:"network.interfaces",targetId:clientId}).interfaces.filter(p=>p.ipv4&&p.type==="ethernet-rj45");
  const ps=select("service-dns-port",[["","Choisir une interface"],...ports.map(p=>[p.id,p.name])],portId);ps.onchange=()=>{portId=ps.value;render();};body.append(label("Interface",ps));
  if(!ports.some(p=>p.id===portId))return;
  const host=input("service-dns-name",name,"26ch");host.oninput=()=>name=host.value;
  const typ=select("service-dns-type",["A","AAAA","CNAME","MX","TXT","PTR"].map(x=>[x,x]),recordType);typ.onchange=()=>recordType=typ.value;
  body.append(label("Nom / adresse",host),label("Type",typ),button("nslookup",()=>{const r=assembly.query({type:"network.dns.resolve",targetId:clientId,portId,name:host.value,recordType:typ.value});show(format(r),r.status==="ok");}),button("Résoudre avec cache",()=>act("network.dns.clientResolve",clientId,{portId,name:host.value,recordType:typ.value})),button("Vider le cache",()=>act("network.dns.flushCache",clientId,{portId})));
  const cache=assembly.query({type:"network.dns.cache",targetId:clientId,portId}).entries??[];
  body.append(el("p","Cache DNS : "+cache.length+" entrée(s)"));
  const list=el("ul");for(const e of cache)list.append(el("li",e.name+" : "+(e.address??((e.records??[]).map(r=>r.value).join(", ")||"réponse négative"))+" ; TTL "+(e.remainingTtl??e.ttl??"?")+" s"));body.append(list);
 }
 const unsubscribe=assembly.subscribe(render);render();return {selectAsset(id){const a=assembly.query({type:"asset.get",targetId:id}).asset;if(!a)return false;clientId=id;serverId=a.dhcpServerConfig?id:"";poolId="";portId="";render();return true;},destroy(){unsubscribe();root.replaceChildren();}};
}
