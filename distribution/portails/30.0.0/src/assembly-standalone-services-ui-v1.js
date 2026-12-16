/* Administration des services autonomes : formulaires d'adaptation des
 * commandes natives. Les consoles routeur et switch L3 restent historiques. */
import {normalizeDhcpExclusions} from "./switch-dhcp-service-v1.js";
import {confirmC2} from "./c2-modal-v1.js";
export function mountAssemblyStandaloneServices({root,assembly,assetId,commandId,role=null}){
 const doc=root.ownerDocument,el=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const field=(title,value,type="text")=>{const label=el("label",title+" "),n=el("input");n.type=type;n.value=value??"";label.append(n);return {label,n};};
 const button=(title,fn)=>{const n=el("button",title);n.type="button";n.onclick=fn;return n;};
 const body=el("div"),status=el("p");status.setAttribute("role","status");root.replaceChildren(body,status);
 const asset=()=>assembly.query({type:"asset.get",targetId:assetId}).asset;
 const act=(type,configuration)=>{const r=assembly.dispatch({commandVersion:1,id:commandId(),type,targetId:assetId,params:{configuration},expectedRevision:assembly.getSnapshot().revision});status.textContent=r.result?.message??r.message??r.code??"Configuration enregistrée.";return r;};
 const tokens=s=>s.split(/[,;\s]+/).filter(Boolean);
 function render(){
  const a=asset();body.replaceChildren();if(!a)return;
  if((!role||role==="dhcp")&&a.dhcpServerConfig&&!a.routerConfig&&!a.routingConfig){
   const config=a.dhcpServerConfig;body.append(el("h3","Serveur DHCP"));
   if(!role)body.append(button(config.enabled?"Arrêter":"Démarrer",()=>act("network.dhcp.configure",{...config,enabled:!config.enabled})));
   function editor(pool){
    const row=el("div");row.className="park-fields";
    const key=field("Identifiant",pool?.id??""),start=field("Début",pool?.start),end=field("Fin",pool?.end),prefix=field("Préfixe",pool?.prefix??24,"number"),gateway=field("Passerelle",pool?.gateway),dns=field("DNS 1",pool?.dns?.[0]),secondary=field("DNS 2",pool?.dns?.[1]),duration=field("Bail (h)",(pool?.leaseSeconds??86400)/3600,"number");
    if(pool)key.n.readOnly=true;
    const exclusion=el("textarea"),reservation=el("textarea"),extra=el("details"),summary=el("summary","Exclusions et réservations"),exLabel=el("label","Exclusions : une IPv4 ou plage par ligne"),resLabel=el("label","Réservations : MAC;IPv4 par ligne");
    exclusion.rows=3;exclusion.value=(pool?.exclusions??[]).join("\n");reservation.rows=3;reservation.value=(pool?.reservations??[]).map(r=>r.mac+";"+r.address).join("\n");exLabel.append(exclusion);resLabel.append(reservation);extra.append(summary,exLabel,resLabel);
    row.append(key.label,start.label,end.label,prefix.label,gateway.label,dns.label,secondary.label,duration.label,extra,button(pool?"Enregistrer":"Ajouter la plage",()=>{
     const rows=reservation.value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean).map(x=>x.split(";").map(v=>v.trim()));
     if(rows.some(r=>r.length!==2||r.some(v=>!v))){status.textContent="Réservation invalide : MAC;IPv4 attendu.";return;}
     const p={...pool,exclusions:exclusion.value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean),reservations:rows.map(([mac,address])=>({mac,address})),id:key.n.value.trim(),start:start.n.value.trim(),end:end.n.value.trim(),prefix:Number(prefix.n.value),gateway:gateway.n.value.trim()||null,dns:[dns.n.value.trim(),secondary.n.value.trim()].filter(Boolean),leaseSeconds:Math.round(Number(duration.n.value)*3600)};
     const normalized=normalizeDhcpExclusions([p]);
     if(!normalized.success){status.textContent=normalized.message;return;}
     p.exclusions=normalized.pools[0].exclusions;
     act("network.dhcp.configure",{...config,pools:pool?config.pools.map(x=>x.id===pool.id?p:x):[...config.pools,p]});
    }));
    if(pool)row.append(button("Supprimer",async()=>{if(await confirmC2("Supprimer cette plage ?",doc,"Supprimer"))act("network.dhcp.configure",{...config,pools:config.pools.filter(x=>x.id!==pool.id)});}));
    body.append(row);
   }
   for(const pool of config.pools)editor(pool);editor(null);
  }
  if((!role||role==="dns")&&a.dnsServerConfig){
   const config=a.dnsServerConfig;body.append(el("h3","Serveur DNS"));
   if(!role)body.append(button(config.enabled?"Arrêter":"Démarrer",()=>act("network.dns.configure",{...config,enabled:!config.enabled})));
   for(const [zi,zone] of config.zones.entries()){
    const section=el("section");section.className="parc-block";section.append(el("h4",zone.domain));
    const setRecords=records=>act("network.dns.configure",{...config,zones:config.zones.map((z,i)=>i===zi?{...z,records}:z)});
    function editor(record,index){
     const row=el("div");row.className="park-fields";
     const name=field("Nom",record?.name),type=el("select"),typeLabel=el("label","Type ");for(const t of ["A","AAAA","CNAME","MX","TXT","PTR"]){const option=el("option",t);option.value=t;type.append(option);}type.value=record?.type??"A";typeLabel.append(type);
     const value=field("Valeur",record?.value),ttl=field("TTL (s)",record?.ttl??120,"number"),priority=field("Priorité MX",record?.priority??10,"number");
     priority.n.min="0";priority.n.max="65535";priority.n.step="1";priority.label.hidden=type.value!=="MX";type.onchange=()=>{priority.label.hidden=type.value!=="MX";};
     row.append(name.label,typeLabel,value.label,ttl.label,priority.label,button(record?"Enregistrer":"Ajouter",()=>{
      const next={...record,name:name.n.value.trim(),type:type.value,value:value.n.value.trim(),ttl:Number(ttl.n.value)};
      if(type.value==="MX")next.priority=Number(priority.n.value);else delete next.priority;
      setRecords(record?zone.records.map((r,i)=>i===index?next:r):[...zone.records,next]);
     }));
     if(record)row.append(button("Supprimer",async()=>{if(await confirmC2("Supprimer cet enregistrement ?",doc,"Supprimer"))setRecords(zone.records.filter((_,i)=>i!==index));}));
     section.append(row);
    }
    zone.records.forEach(editor);editor(null,-1);
    section.append(button("Supprimer la zone",async()=>{if(await confirmC2("Supprimer cette zone ?",doc,"Supprimer"))act("network.dns.configure",{...config,zones:config.zones.filter((_,i)=>i!==zi)});}));
    body.append(section);
   }
   const domain=field("Nouvelle zone","");body.append(domain.label,button("Ajouter la zone",()=>act("network.dns.configure",{...config,zones:[...config.zones,{domain:domain.n.value.trim(),records:[]}]})));
  }
 }
 const unsubscribe=assembly.subscribe(render);render();return {destroy(){unsubscribe();root.replaceChildren();}};
}
