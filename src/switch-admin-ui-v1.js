import {bindIpv4Mode} from "./ipv4-admin-fields.js?v=1.0.0";
/*
 * Administration graphique des commutateurs L2/L3.
 * Vue et commandes seulement : aucun état métier propre à l'interface.
 * Les ports, VLAN et paramètres IPv4 proviennent du registre R2 et des adaptateurs communs.
 */
import {addSwitchVlan,updateSwitchVlan,removeSwitchVlan,setSwitchAccessPort,setSwitchTrunkPort} from "./vlan-v1.js";
import {configureSwitchManagementStatic,configureSwitchManagementDhcp} from "./switch-management-ip-v01.js";
import {getSwitchRoutingConfig,setSwitchInterVlanRouting,setSwitchVlanInterface} from "./inter-vlan-routing-v1.js";
import {getAssetIpHelperConfig,setVlanIpHelper} from "./ip-helper-v1.js";
import {getSwitchDhcpConfig,configureSwitchDhcp} from "./switch-dhcp-service-v1.js";
const esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const opts=(list,value)=>list.map(([id,title])=>'<option value="'+esc(id)+'"'+(String(value)===String(id)?' selected':'')+'>'+esc(title)+'</option>').join("");
const message=r=>r?.message||r?.reason||r?.code||"Configuration refusée";
export function mountSwitchAdmin({root,registry,assetId,requestManagementDhcp}){
 if(!root||!registry?.getAsset||!registry?.listCables)throw Error("Interface ou registre réseau indisponible");
 let id=assetId,page="overview",selectedPort=null,selectedVlanId=null,selectedRoutingVlan=null,selectedDhcpPoolId=null,newDhcpPool=false,feedback="",feedbackType="ok";
 const pages={overview:"Vue d’ensemble",ports:"Ports",vlans:"VLAN",management:"IPv4 de gestion",routing:"Routage inter-VLAN",dhcp:"Serveur DHCP"};
 const get=()=>{const a=registry.getAsset(id);if(!a?.networkCapabilities?.includes("vlan"))throw Error("Commutateur administrable introuvable");return a;};
 const report=r=>{feedback=message(r);feedbackType=r?.success?"ok":"error";render();};
 const portInfo=(a,p)=>{
  const config=a.vlanConfig.ports[p.id],vlan=a.vlanConfig.vlans;
  const linked=registry.listCables().some(c=>c.ends.some(end=>end?.portId===p.id));
  const mode=config.mode==="access"?"Access":"Trunk";
  const number=config.mode==="access"?vlan.find(v=>v.id===config.vlanId)?.number:
   config.allowedVlanIds.map(x=>vlan.find(v=>v.id===x)?.number).join(", ");
  return {linked,mode,number};
 };
 const portGrid=(a,ports)=>'<section class="port-panel" aria-label="Ports Ethernet"><div class="port-panel-head">'+
   '<strong>Ports</strong></div>'+
   '<div class="port-bank" role="group" aria-label="Sélection d’un port">'+ports.map((p,i)=>{
     const info=portInfo(a,p),current=selectedPort===p.id;
     return '<button type="button" class="mini-port'+(current?' chosen':'')+(info.linked?' linked':'')+
       '" data-port="'+esc(p.id)+'" aria-label="'+esc(p.name)+', '+(info.linked?'raccordé':'libre')+', '+info.mode+
       ' VLAN '+esc(info.number)+'" aria-pressed="'+current+'" title="'+esc(p.name+' · '+info.mode+' VLAN '+info.number)+'">'+
       '<span class="mini-label">'+esc(p.name.replace(/^GE0?/,""))+'</span><span class="mini-socket" aria-hidden="true"><span></span></span></button>';
   }).join("")+'</div>'+
   '<div class="port-legend"><span><i class="legend-dot up"></i>Câblé</span><span><i class="legend-dot down"></i>Non câblé</span></div></section>';
 const table=(heads,rows)=>'<div class="table-scroll"><table class="admin-table"><thead><tr>'+
  heads.map(h=>'<th scope="col">'+h+'</th>').join("")+'</tr></thead><tbody>'+rows.join("")+'</tbody></table></div>';
 const render=()=>{
  const a=get(),ports=a.ports.filter(p=>["ethernet-rj45","ethernet-fibre"].includes(p.type));
  const vlans=a.vlanConfig.vlans,mg=a.managementConfig,l3=a.networkCapabilities.includes("inter-vlan-routing");
  if(!ports.some(p=>p.id===selectedPort))selectedPort=ports[0]?.id??null;
  const menu=Object.entries(pages).filter(([key])=>key!=="routing"&&key!=="dhcp"||key==="routing"&&l3||key==="dhcp"&&a.networkCapabilities.includes("dhcp-server")).map(([key,label])=>'<button type="button" data-page="'+key+
   '" class="menu-item'+(key===page?' active':'')+'" aria-current="'+(key===page?'page':'false')+'">'+label+'</button>').join("");
  let content="";
  if(page==="overview"){
   const details=[
    ["Type",l3?"Switch L3":"Switch L2"],
    ["IPv4 de gestion",mg.address?mg.address+"/"+mg.prefix:mg.mode==="dhcp"?"En attente (DHCP)":"Non configurée"],
    ["Adressage",mg.mode==="static"?"Statique":"DHCP"],["PoE",a.poe?"Oui":"Non"],
    ["Ports",String(ports.length)],["VLAN",String(vlans.length)]
   ];
   content=portGrid(a,ports)+'<section class="admin-panel"><h3>Informations</h3>'+
    '<dl class="device-details">'+details.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join("")+'</dl></section>';
  }else if(page==="ports"){
   const p=ports.find(x=>x.id===selectedPort),state=p&&a.vlanConfig.ports[p.id];
   const info=p?portInfo(a,p):null;
   const all=ports.map(port=>{
    const z=portInfo(a,port);
    return '<tr class="'+(port.id===selectedPort?'row-selected':'')+'"><td><button type="button" class="table-port" data-port="'+esc(port.id)+'">'+esc(port.name)+'</button></td>'+
     '<td><span class="connection '+(z.linked?'on':'off')+'">'+(z.linked?'Raccordé':'Libre')+'</span></td><td>'+z.mode+'</td><td>'+esc(z.number)+'</td></tr>';
   });
   const chosen=state.mode==="access"?[vlans.find(v=>v.id===state.vlanId)?.number]:
    state.allowedVlanIds.map(v=>vlans.find(x=>x.id===v)?.number);
   content=portGrid(a,ports)+
    '<section class="admin-panel ports-table"><h3>Configuration des ports</h3>'+table(["Port","Câblage","Mode","VLAN"],all)+'</section>'+
    (p?'<section class="admin-panel edit-panel"><h3>Port '+esc(p.name)+'</h3>'+
     '<form data-form="port" class="form-grid"><input type="hidden" name="portId" value="'+esc(p.id)+'">'+
     '<label>Mode<select name="mode">'+opts([["access","Access"],["trunk","Trunk"]],state.mode)+'</select></label>'+
     '<label class="port-access-vlan"'+(state.mode==="trunk"?' hidden':'')+'>VLAN<select name="accessVlan"'+(state.mode==="trunk"?' disabled':'')+'>'+opts(vlans.map(v=>[v.number,v.number+' · '+v.name]),chosen[0])+'</select></label>'+
     '<div class="port-trunk-vlans"'+(state.mode==="access"?' hidden':'')+'><span>VLAN autorisés</span><div class="port-trunk-options" role="group" aria-label="VLAN autorisés">'+vlans.map(v=>
       '<label class="check-label"><input type="checkbox" name="trunkVlans" value="'+esc(v.number)+'"'+(chosen.includes(v.number)?' checked':'')+(state.mode==="access"?' disabled':'')+'>'+esc(v.number+' · '+v.name)+'</label>').join("")+'</div></div>'+
     '<div class="form-actions"><button type="submit" class="primary">Appliquer</button></div></form></section>':'');
  }else if(page==="vlans"){
   if(!vlans.some(v=>v.id===selectedVlanId))selectedVlanId=vlans[0]?.id??null;
   const current=vlans.find(v=>v.id===selectedVlanId);
   content='<section class="admin-panel"><h3>VLAN configurés</h3>'+
    '<p class="routing-table-hint">Sélectionnez un VLAN pour modifier ses paramètres.</p>'+
    table(["Identifiant","Nom"],vlans.map(v=>'<tr class="routing-data-row '+(v.id===selectedVlanId?'row-selected':'')+'" data-edit-vlan="'+esc(v.id)+'"><td><button type="button" class="table-port" data-edit-vlan="'+esc(v.id)+'" aria-pressed="'+(v.id===selectedVlanId)+'">'+esc(v.number)+'</button></td><td>'+esc(v.name)+'</td></tr>'))+
    '</section><section class="admin-panel edit-panel"><h3>Modifier un VLAN</h3>'+
    (current?'<form data-form="vlan-edit" class="form-grid"><input type="hidden" name="vlanId" value="'+esc(current.id)+'">'+
     '<label>Identifiant VLAN<input type="number" name="number" min="1" max="4094" required value="'+esc(current.number)+'"'+(current.number===1?' readonly':'')+'></label>'+
     '<label>Nom<input name="name" maxlength="50" required value="'+esc(current.name)+'"></label>'+
     '<div class="form-actions vlan-edit-actions"><button class="primary" type="submit" name="vlanAction" value="save">Enregistrer les modifications</button>'+
     (current.number!==1?'<button class="secondary-danger" type="submit" name="vlanAction" value="delete" formnovalidate>Supprimer ce VLAN</button>':'')+
     '</div></form>':'')+'</section>'+
    '<section class="admin-panel edit-panel"><h3>Ajouter un VLAN</h3>'+
    '<form data-form="vlan" class="form-grid"><label>Identifiant VLAN<input type="number" name="number" min="2" max="4094" required></label>'+
    '<label>Nom<input name="name" maxlength="50" required></label>'+
    '<div class="form-actions"><button class="primary" type="submit">Ajouter</button></div></form></section>';
  }else if(page==="dhcp"&&a.networkCapabilities.includes("dhcp-server")){
   const conf=getSwitchDhcpConfig(registry,a.id);
   if(!conf.pools.some(p=>p.id===selectedDhcpPoolId))selectedDhcpPoolId=conf.pools[0]?.id??null;
   const current=!newDhcpPool?conf.pools.find(p=>p.id===selectedDhcpPoolId):null;
   const editing=newDhcpPool||!!current;
   content='<section class="admin-panel dhcp-panel"><div class="dhcp-status-row"><h3>Serveur DHCP</h3>'+
    '<form data-form="dhcp-service" class="dhcp-status-form"><label class="check-label"><input type="checkbox" name="enabled"'+(conf.enabled?' checked':'')+'>Activer le serveur</label>'+
    '<button class="primary" type="submit"'+'>Appliquer</button></form></div>'+
    '<p class="dhcp-note">'+(conf.pools.length?'Étendues locales et distantes du switch L3, distinctes du relais IP Helper.':'Aucune plage : le serveur ne distribue pas de bail.')+'</p></section>'+
    '<section class="admin-panel dhcp-panel"><div class="dhcp-heading"><h3>Plages DHCP</h3>'+
    '<button type="button" class="dhcp-add" data-dhcp-new>+ Nouvelle plage</button></div>'+
    (conf.pools.length?table(["VLAN","Début","Fin","Préfixe","Bail"],conf.pools.map(p=>
      '<tr class="routing-data-row '+(!newDhcpPool&&p.id===selectedDhcpPoolId?'row-selected':'')+'" data-dhcp-pool="'+esc(p.id)+'">'+
      '<td><button type="button" class="table-port" data-dhcp-pool="'+esc(p.id)+'" aria-pressed="'+(!newDhcpPool&&p.id===selectedDhcpPoolId)+'">'+esc(p.scope==="remote"?"Distante (relais)":p.vlanNumber)+'</button></td>'+
      '<td>'+esc(p.start)+'</td><td>'+esc(p.end)+'</td><td>/'+esc(p.prefix)+'</td><td>'+esc(Number((p.leaseSeconds/3600).toFixed(6)))+' h</td></tr>')):
      '<p class="dhcp-note">Aucune plage configurée.</p>')+'</section>'+
    (editing?'<section class="admin-panel edit-panel dhcp-panel"><h3>'+(newDhcpPool?'Ajouter une plage':'Modifier la plage '+esc(current.scope==="remote"?"distante":"du VLAN "+current.vlanNumber))+'</h3>'+
     '<form data-form="dhcp-pool" class="dhcp-pool-form"><div class="dhcp-fields">'+
     '<label class="dhcp-vlan">VLAN<select name="vlanNumber" required>'+opts([...vlans.map(v=>[v.number,v.number+" · "+v.name]),["remote","Distante (relais)"]],current?.scope==="remote"?"remote":current?.vlanNumber??vlans[0]?.number)+'</select></label>'+
     '<label class="dhcp-ip">Première IPv4<input name="start" inputmode="decimal" required value="'+esc(current?.start??'')+'"></label>'+
     '<label class="dhcp-ip">Dernière IPv4<input name="end" inputmode="decimal" required value="'+esc(current?.end??'')+'"></label>'+
     '<label class="dhcp-prefix">Préfixe<input name="prefix" type="number" inputmode="numeric" min="1" max="30" required value="'+esc(current?.prefix??24)+'"></label>'+
     '<label class="dhcp-ip">Passerelle<input name="gateway" inputmode="decimal" value="'+esc(current?.gateway??'')+'"></label>'+
     '<label class="dhcp-ip">DNS 1<input name="dns1" inputmode="decimal" value="'+esc(current?.dns?.[0]??'')+'"></label>'+
     '<label class="dhcp-ip">DNS 2<input name="dns2" inputmode="decimal" value="'+esc(current?.dns?.[1]??'')+'"></label>'+
     '<label class="dhcp-lease">Bail (heures)<input name="leaseHours" type="number" inputmode="decimal" step="any" min="0.016666666666666666" max="720" required value="'+esc(Number(((current?.leaseSeconds??86400)/3600).toFixed(6)))+'"></label>'+
     '</div>'+
     '<div class="dhcp-advanced">'+
     '<details><summary>Exclusions ('+esc(current?.exclusions?.length??0)+')</summary>'+
     '<p class="dhcp-input-help">Adresses que le serveur ne doit pas attribuer automatiquement. Une adresse ou une plage par ligne, avec un tiret entre début et fin.</p>'+
     '<label>Exclusions IPv4<textarea name="exclusions" rows="3" spellcheck="false" placeholder="192.168.10.110&#10;192.168.10.120-192.168.10.125">'+esc((current?.exclusions??[]).join("\n"))+'</textarea></label></details>'+
     '<details><summary>Réservations ('+esc(current?.reservations?.length??0)+')</summary>'+
     '<p class="dhcp-input-help">Associez une IPv4 précise à une adresse MAC. Une réservation par ligne. Séparez la MAC et l’IPv4 par un point-virgule (;). Les espaces sont facultatifs.</p>'+
     '<label>Adresse MAC ; IPv4 réservée<textarea name="reservations" rows="3" spellcheck="false" placeholder="02-00-00-00-10-01;192.168.10.130">'+
       esc((current?.reservations??[]).map(r=>r.mac+";"+r.address).join("\n"))+'</textarea></label></details>'+
     '</div><div class="dhcp-actions"><button class="primary" name="dhcpAction" value="save" type="submit">'+(newDhcpPool?'Ajouter la plage':'Enregistrer la plage')+'</button>'+
     (!newDhcpPool?'<button class="secondary-danger" name="dhcpAction" value="delete" type="submit" formnovalidate>Supprimer la plage</button>':'')+
     '</div></form></section>':'');
  }else if(page==="routing"&&l3){
   const routing=getSwitchRoutingConfig(registry,a.id);
   const hasHelper=a.networkCapabilities.includes("ip-helper");
   const helper=hasHelper?getAssetIpHelperConfig(registry,a.id):null;
   const listedVlans=[...vlans].sort((x,y)=>x.number-y.number);
   if(!vlans.some(v=>v.number===selectedRoutingVlan))selectedRoutingVlan=vlans[0]?.number;
   const initialVlan=selectedRoutingVlan;
   const initialInterface=routing.interfaces[String(initialVlan)];
   const currentHelper=helper?.helpers["vlan:"+initialVlan];
   content='<section class="admin-panel"><h3>Routage inter-VLAN</h3>'+
    '<form data-form="routing" class="routing-switch"><label class="check-label"><input type="checkbox" name="routing"'+
    (routing.routingEnabled?' checked':'')+'><span>Activer le routage inter-VLAN</span></label>'+
    '<button type="submit" class="primary">Appliquer le routage</button></form></section>'+
    '<section class="admin-panel edit-panel"><div class="routing-heading"><h3>Interfaces VLAN</h3></div>'+
    '<p class="routing-table-hint">Sélectionnez un VLAN dans le tableau pour modifier ses paramètres ci-dessous.</p>'+
    table(["VLAN à modifier","Adresse IPv4","Préfixe","Interface VLAN",...(hasHelper?["IP Helper","IP serveur DHCP"]:[])],listedVlans.map(v=>{
      const number=v.number,i=routing.interfaces[String(number)];
      const h=helper?.helpers["vlan:"+number];
      return '<tr class="routing-data-row '+(Number(number)===selectedRoutingVlan?'row-selected':'')+'" data-routing-vlan="'+esc(number)+'"><td>'+
       '<button type="button" class="table-port routing-select" data-routing-vlan="'+esc(number)+'" aria-pressed="'+(Number(number)===selectedRoutingVlan)+'" aria-label="Modifier l’interface VLAN '+esc(number)+'">'+esc(number)+' <span class="routing-select-label">'+(Number(number)===selectedRoutingVlan?'Sélectionné':'Modifier')+'</span></button></td>'+
       '<td>'+(i?esc(i.address):'Non configurée')+'</td><td>'+(i?'/'+esc(i.prefix):'')+'</td><td>'+(i?(i.enabled?'Activée':'Désactivée'):'')+'</td>'+
       (hasHelper?'<td>'+(h?(h.enabled?'Activé':'Désactivé'):'Non configuré')+'</td><td>'+esc(h?.serverAddress??"")+'</td>':'')+
       '</tr>';
    }))+
    '<form id="switch-routing-interface" data-form="interface" class="routing-form grouped-routing-form">'+
    '<input type="hidden" name="vlan" value="'+esc(initialVlan)+'">'+
    '<div class="routing-field-group"><h4>Interface VLAN</h4><div class="routing-fields">'+
    '<label class="check-label"><input name="enabled" type="checkbox"'+(initialInterface?.enabled===false?'':' checked')+'>Interface activée</label>'+
    '<label>Adresse IPv4<input name="address" inputmode="decimal" required value="'+esc(initialInterface?.address??"")+'"></label>'+
    '<label>Préfixe réseau<input name="prefix" type="number" inputmode="numeric" min="1" max="30" required value="'+esc(initialInterface?.prefix??"")+'"></label>'+
    '</div><div class="form-actions"><button class="primary" type="submit" name="applySection" value="interface">Appliquer au VLAN</button></div></div>'+
    (hasHelper?'<div class="routing-field-group helper-field-group"><h4>Relais DHCP (IP Helper)</h4><div class="routing-fields">'+
    '<label class="check-label"><input name="helperEnabled" type="checkbox"'+(currentHelper?.enabled?' checked':'')+'>Relais activé</label>'+
    '<label>Serveur DHCP (IPv4)<input name="helperServer" inputmode="decimal" value="'+esc(currentHelper?.serverAddress??"")+'"></label>'+
    '</div><div class="form-actions"><button class="primary" type="submit" name="applySection" value="helper" formnovalidate>Appliquer le relais</button></div></div>':'')+
    '</form></section>';
  }else{
   const fixed=mg.mode==="static";
   content='<section class="admin-panel edit-panel"><h3>Configuration IPv4</h3>'+
    '<form data-form="management" class="form-grid" id="switch-management">'+
    '<label>Mode d’adressage<select name="mode">'+opts([["dhcp","DHCP"],["static","Statique"]],mg.mode)+'</select></label>'+
    '<label>Adresse IPv4<input name="address" inputmode="decimal"'+(!fixed?' disabled':'')+'></label>'+
    '<label>Préfixe réseau<input name="prefix" type="number" inputmode="numeric" min="1" max="30"'+(!fixed?' disabled':'')+'></label>'+
    '<label>Passerelle<input name="gateway" inputmode="decimal"'+(!fixed?' disabled':'')+'></label>'+
    '<label>DNS 1<input name="dns1" inputmode="decimal"'+(!fixed?' disabled':'')+'></label>'+
    '<label>DNS 2<input name="dns2" inputmode="decimal"'+(!fixed?' disabled':'')+'></label>'+
    '<div class="form-actions"><button type="submit" class="primary">Appliquer</button></div></form></section>';
  }
  root.innerHTML='<div class="switch-admin v4">'+
    '<div class="network-topbar"><span class="network-symbol" aria-hidden="true">◈</span><span class="network-product">Administration réseau</span></div>'+
    '<header class="device-bar"><div class="device-ident"><span class="device-glyph" aria-hidden="true">▤</span><div class="device-label"><h2>'+esc(a.name)+'</h2><span>'+esc(l3?"Switch administrable L3":"Switch administrable L2")+
    '</span></div></div></header>'+
    '<nav class="device-tabs" aria-label="Rubriques d’administration">'+menu+'</nav>'+
    '<main class="admin-content">'+
    (feedback?'<div role="status" class="feedback '+feedbackType+'">'+esc(feedback)+'</div>':"")+content+
    '</main></div>';
  const form=root.querySelector?.('form[data-form="management"]');
  if(form){
   const fields=["address","prefix","gateway","dns1","dns2"].map(name=>form.elements.namedItem(name));
   bindIpv4Mode(form.elements.namedItem("mode"),fields,{configured:mg,effective:mg});
  }

 };
 const onClick=e=>{
  const nav=e.target.closest("[data-page]");
  if(nav&&root.contains(nav)){page=nav.dataset.page;feedback="";render();return;}
  const interfaceRow=e.target.closest("[data-routing-vlan]");
  if(interfaceRow&&root.contains(interfaceRow)){
   selectedRoutingVlan=Number(interfaceRow.dataset.routingVlan);
   feedback="";render();
   root.querySelector?.('form[data-form="interface"] input[name="enabled"]')?.focus();
   return;
  }
  const newPool=e.target.closest("[data-dhcp-new]");
  if(newPool&&root.contains(newPool)){newDhcpPool=true;feedback="";render();return;}
  const poolRow=e.target.closest("[data-dhcp-pool]");
  if(poolRow&&root.contains(poolRow)){selectedDhcpPoolId=poolRow.dataset.dhcpPool;newDhcpPool=false;feedback="";render();return;}
  const vlanRow=e.target.closest("[data-edit-vlan]");
  if(vlanRow&&root.contains(vlanRow)){selectedVlanId=vlanRow.dataset.editVlan;feedback="";render();return;}
  const port=e.target.closest("[data-port]");
  if(port&&root.contains(port)){selectedPort=port.dataset.port;page="ports";feedback="";render();}
 };
 const onChange=e=>{
  const field=e.target.closest('select[name="mode"]');
  if(!field||!root.contains(field))return;
  const form=field.closest("form");
  if(form?.dataset.form==="port"){
   const access=form.querySelector(".port-access-vlan");
   const trunk=form.querySelector(".port-trunk-vlans");
   if(access)access.hidden=field.value!=="access";
   if(trunk)trunk.hidden=field.value!=="trunk";
   for(const input of form.querySelectorAll('[name="accessVlan"]'))input.disabled=field.value!=="access";
   for(const input of form.querySelectorAll('[name="trunkVlans"]'))input.disabled=field.value!=="trunk";
   return;
  }
 };
 const onSubmit=e=>{
  const form=e.target.closest("form[data-form]");
  if(!form||!root.contains(form))return;
  e.preventDefault();
  const d=new FormData(form),a=get();let response;
  if(form.dataset.form==="vlan"){
   response=addSwitchVlan(registry,a.id,Number(d.get("number")),String(d.get("name")).trim());
   if(response?.success){
    const newlyAdded=registry.getAsset(a.id).vlanConfig.vlans.find(v=>v.number===Number(d.get("number")));
    selectedVlanId=newlyAdded?.id??null;
   }
  }else if(form.dataset.form==="vlan-edit"){
   const vlanId=String(d.get("vlanId"));
   if(e.submitter?.value==="delete"){
    response=removeSwitchVlan(registry,a.id,vlanId);
    if(response?.success)selectedVlanId=null;
   }else response=updateSwitchVlan(registry,a.id,vlanId,Number(d.get("number")),String(d.get("name")).trim());
  }else if(form.dataset.form==="dhcp-service"){
   const conf=getSwitchDhcpConfig(registry,a.id);
   response=configureSwitchDhcp(registry,a.id,{enabled:d.get("enabled")==="on",pools:conf.pools});
  }else if(form.dataset.form==="dhcp-pool"){
   const conf=getSwitchDhcpConfig(registry,a.id);
   if(e.submitter?.value==="delete"){
    const pools=conf.pools.filter(p=>p.id!==selectedDhcpPoolId);
    response=configureSwitchDhcp(registry,a.id,{enabled:conf.enabled,pools});
    if(response?.success){selectedDhcpPoolId=pools[0]?.id??null;newDhcpPool=false;}
   }else{
    const exclusions=String(d.get("exclusions")??"").split(/[\n,;]+/).map(x=>x.trim()).filter(Boolean);
    const rows=String(d.get("reservations")??"").split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
    const reservations=[];
    for(const row of rows){
     const parts=row.split(/[;,]/).map(x=>x.trim());
     if(parts.length!==2||!parts[0]||!parts[1]){
      report({success:false,message:"Réservation invalide : utiliser MAC ; IPv4, une par ligne."});return;
     }
     reservations.push({mac:parts[0],address:parts[1]});
    }
    const previous=conf.pools.find(p=>p.id===selectedDhcpPoolId);
    let number=1;
    while(conf.pools.some(p=>p.id==="pool-"+number))number++;
    if(!String(d.get("dns1")??"").trim()&&String(d.get("dns2")??"").trim()){
     report({success:false,message:"Renseigner DNS 1 avant DNS 2."});return;
    }
    const pool={id:newDhcpPool?"pool-"+number:previous?.id,
     ...(d.get("vlanNumber")==="remote"?{scope:"remote"}:{vlanNumber:Number(d.get("vlanNumber"))}),start:String(d.get("start")??"").trim(),
     end:String(d.get("end")??"").trim(),prefix:Number(d.get("prefix")),
     gateway:String(d.get("gateway")??"").trim()||null,
     dns:[String(d.get("dns1")??"").trim(),String(d.get("dns2")??"").trim()].filter(Boolean),
     leaseSeconds:Math.round(Number(d.get("leaseHours"))*3600),exclusions,reservations};
    const pools=newDhcpPool?[...conf.pools,pool]:conf.pools.map(p=>p.id===selectedDhcpPoolId?pool:p);
    response=configureSwitchDhcp(registry,a.id,{enabled:conf.enabled,pools});
    if(response?.success){selectedDhcpPoolId=pool.id;newDhcpPool=false;}
   }
  }else if(form.dataset.form==="port"){
   const mode=d.get("mode");
   const selected=mode==="trunk"?d.getAll("trunkVlans"):[d.get("accessVlan")];
   const numbers=selected.map(Number);
   const available=new Set(a.vlanConfig.vlans.map(v=>v.number));
   if(!numbers.length||selected.some(v=>v===null||!available.has(Number(v)))||
      new Set(numbers).size!==numbers.length){
    report({success:false,message:"Sélectionnez des VLAN existants."});return;
   }
   response=mode==="trunk"?
     setSwitchTrunkPort(registry,a.id,String(d.get("portId")),numbers):
     mode==="access"?setSwitchAccessPort(registry,a.id,String(d.get("portId")),numbers[0]):
      {success:false,message:"Mode de port incorrect."};
  }else if(form.dataset.form==="routing"){
   response=setSwitchInterVlanRouting(registry,a.id,d.get("routing")==="on");
  }else if(form.dataset.form==="interface"){
   selectedRoutingVlan=Number(d.get("vlan"));
   const action=e.submitter?.value==="helper"?"helper":"interface";
   if(action==="interface"){
    response=setSwitchVlanInterface(registry,a.id,selectedRoutingVlan,String(d.get("address")??"").trim(),
      Number(d.get("prefix")),d.get("enabled")==="on");
   }else{
    if(!a.networkCapabilities.includes("ip-helper")){
     report({success:false,message:"Relais DHCP indisponible sur ce switch."});return;
    }
    const previous=getAssetIpHelperConfig(registry,a.id)?.helpers["vlan:"+selectedRoutingVlan];
    const active=d.get("helperEnabled")==="on";
    const entered=String(d.get("helperServer")??"").trim();
    const server=entered||(!active?previous?.serverAddress:"")||"";
    const validIp=value=>typeof value==="string"&&value.split(".").length===4&&
      value.split(".").every(part=>/^\d{1,3}$/.test(part)&&Number(part)<=255);
    if(!validIp(server)){
     report({success:false,message:"Saisir une adresse IPv4 valide pour le serveur DHCP."});return;
    }
    response=setVlanIpHelper(registry,a.id,selectedRoutingVlan,server,active);
   }
  }else if(form.dataset.form==="management"){
   response=d.get("mode")==="dhcp"?(requestManagementDhcp&&a.managementConfig.mode==="dhcp"?{success:true}:configureSwitchManagementDhcp(registry,a.id)):
    configureSwitchManagementStatic(registry,a.id,String(d.get("address")??"").trim(),
     Number(d.get("prefix")),String(d.get("gateway")??"").trim()||null,
     [String(d.get("dns1")??"").trim(),String(d.get("dns2")??"").trim()].filter(Boolean));
   if(response?.success&&d.get("mode")==="dhcp"&&requestManagementDhcp)response=requestManagementDhcp(a.id);
  }
  report(response);
 };
 root.addEventListener("click",onClick);root.addEventListener("change",onChange);root.addEventListener("submit",onSubmit);
 render();
 return {
  selectPort(portId){if(!get().ports.some(p=>p.id===portId&&["ethernet-rj45","ethernet-fibre"].includes(p.type)))return false;selectedPort=portId;page="ports";feedback="";render();return true;},
  refresh:render,
  setAssetId(nextId){id=nextId;page="overview";selectedPort=null;selectedVlanId=null;selectedRoutingVlan=null;selectedDhcpPoolId=null;newDhcpPool=false;feedback="";render();},
  destroy(){root.removeEventListener("click",onClick);root.removeEventListener("change",onChange);
   root.removeEventListener("submit",onSubmit);root.replaceChildren();}
 };
}
