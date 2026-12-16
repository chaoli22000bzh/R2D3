import {bindIpv4Mode} from "./ipv4-admin-fields.js?v=1.0.0";
/*
 * Administration graphique du routeur : même langage visuel que switch-admin.
 * Aucun état réseau dupliqué hors registre R2.
 */
import {getRouterConfig,configureRouterPort,configureRouterWanPing} from "./router-interfaces-v1.js";
import {configureRemoteVpn,getRemoteVpnConfig,setRemoteVpnAccounts} from "./router-vpn-remote-v1.js";
import {listSiteVpnConfigs,upsertSiteVpn,removeSiteVpn} from "./router-vpn-site-v01.js";
import {getRouterDhcpConfig,configureRouterDhcp} from "./router-dhcp-service-v1.js";
import {getAssetIpHelperConfig,setInterfaceIpHelper} from "./ip-helper-v1.js";
import {renderPatAdmin,submitPatAdmin,actionPatAdmin} from "./pat-admin-ui-v1.js";
const esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const opt=(id,text,selected)=>'<option value="'+esc(id)+'"'+(String(id)===String(selected)?" selected":"")+'>'+esc(text)+'</option>';
export function mountRouterAdmin({root,registry,assetId,onVpnChange,includeWanServices=true}){
 if(!root||!registry?.getAsset)throw Error("Registre ou interface manquante");
 let id=assetId,page="overview",selectedPort=null,selectedDhcpPool=null,newDhcpPool=false,selectedHelperPort=null,editingPatId=null,editingVpnId=null,newVpn=false,feedback="",error=false;
 const get=()=>{const a=registry.getAsset(id);if(!a?.networkCapabilities.includes("ipv4-router"))throw Error("Routeur indisponible");return a;};
 const report=r=>{feedback=r.message||"Opération refusée";error=!r.success;render();};
 const reportVpn=r=>{report(r);if(r.success)onVpnChange?.();};
 const connected=p=>registry.listCables().some(c=>c.ends.some(e=>e?.portId===p.id));
 const row=(k,v)=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>';
 const ports=a=>'<section class="port-panel"><div class="port-panel-head"><strong>Ports Ethernet</strong></div><div class="port-bank">'+a.ports.map(p=>{
  const current=selectedPort===p.id,linked=connected(p);
  return '<button type="button" class="mini-port'+(current?' chosen':'')+(linked?' linked':'')+'" data-port="'+esc(p.id)+'" title="'+esc(p.name)+'" aria-label="'+esc(p.name)+(linked?', raccordé':', libre')+'" aria-pressed="'+current+'"><span class="mini-label">'+esc(p.name)+'</span><span class="mini-socket"><span></span></span></button>';
 }).join("")+'</div><div class="port-legend"><span>Gris : libre</span><span>Vert : raccordé</span></div></section>';
 const effective=(a,portId)=>{
  const configured=a.routerConfig.interfaces[portId];
  if(configured.mode!=="dhcp")return configured;
  const port=registry.listAssetNetworkInterfaces?.(a.id).find(p=>p.id===portId);
  return port?.ipv4?.mode==="dhcp"||port?.ipv4?.address?.startsWith("169.254.")?port.ipv4:null;
 };
 const table=a=>'<div class="table-scroll"><table class="admin-table"><thead><tr><th>Port</th><th>Rôle</th><th>IPv4</th><th>Adresse</th><th>Passerelle</th><th>DNS</th><th>Ping du routeur</th></tr></thead><tbody>'+
 a.ports.map(p=>{const i=a.routerConfig.interfaces[p.id],ip=effective(a,p.id);return '<tr><td><button type="button" class="table-port" data-port="'+esc(p.id)+'">'+esc(p.name)+'</button></td><td>'+esc(i.role.toUpperCase())+'</td><td>'+esc(i.mode==="dhcp"?"DHCP":"Statique")+'</td><td>'+esc(ip?.address?ip.address+"/"+ip.prefix:"Non attribuée")+'</td><td>'+esc(ip?.gateway??"—")+'</td><td>'+esc(ip?.dns?.join(", ")||"—")+'</td><td>'+esc(i.respondToPing?"Autorisé":"Bloqué")+'</td></tr>';}).join("")+'</tbody></table></div>';
 function render(){
  const a=get(),cfg=getRouterConfig(registry,id);
  if(!selectedPort||!cfg.interfaces[selectedPort])selectedPort=a.ports[0]?.id;
  const p=a.ports.find(p=>p.id===selectedPort),v=cfg.interfaces[selectedPort];
  const tabs='<nav class="device-tabs" aria-label="Administration du routeur" style="flex-wrap:wrap;gap:4px 16px;white-space:normal;overflow:visible">'+[['overview',"Vue d’ensemble"],['ports',"Ports et IPv4"],['dhcp',"Serveur DHCP"],['helper',"IP Helper"],['pat',"PAT entrant"],['vpn',"VPN nomade"],['site-vpn',"VPN site à site"]].filter(([key])=>includeWanServices||!["pat","vpn","site-vpn"].includes(key)).filter(([key])=>key!=="dhcp"||a.networkCapabilities.includes("dhcp-server")).filter(([key])=>key!=="helper"||a.networkCapabilities.includes("ip-helper")).map(([key,label])=>'<button type="button" class="menu-item'+(page===key?' active':'')+'" data-page="'+key+'">'+label+'</button>').join("")+'</nav>';
  const overview='<section class="admin-panel"><h3>Équipement</h3><dl class="device-details">'+row("Nom",a.name)+row("Type","Routeur générique")+row("Interfaces Ethernet",a.ports.length)+row("WAN",Object.values(cfg.interfaces).filter(i=>i.role==="wan").length)+row("LAN",Object.values(cfg.interfaces).filter(i=>i.role==="lan").length)+row("DMZ",Object.values(cfg.interfaces).filter(i=>i.role==="dmz").length)+'</dl></section>'+table(a);
  const ip=effective(a,selectedPort);
  const editor='<section class="admin-panel"><h3>Configurer '+esc(p.name)+'</h3><form data-form="router-port" class="form-grid" style="max-width:530px;grid-template-columns:repeat(2,minmax(0,1fr))">'+
   '<label>Rôle<select name="role">'+[["wan","WAN"],["lan","LAN"],["dmz","DMZ"]].map(x=>opt(...x,v.role)).join("")+'</select></label>'+
   '<label>Mode IPv4<select name="mode">'+opt("dhcp","Client DHCP",v.mode)+opt("static","Statique",v.mode)+'</select></label>'+
   '<label>Adresse IPv4<input name="address" inputmode="decimal" placeholder="192.168.10.1" '+(v.mode==="dhcp"?'disabled':'')+'></label>'+
   '<label>Préfixe réseau<input name="prefix" type="number" inputmode="numeric" min="1" max="30" '+(v.mode==="dhcp"?'disabled':'')+'></label>'+
   '<label>Passerelle IPv4<input name="gateway" inputmode="decimal" placeholder="Facultatif" '+(v.mode==="dhcp"?'disabled':'')+'></label>'+
   '<label>DNS 1<input name="wanDns1" inputmode="decimal" '+(v.mode==="dhcp"?'disabled':'')+'></label>'+
   '<label>DNS 2<input name="wanDns2" inputmode="decimal" '+(v.mode==="dhcp"?'disabled':'')+'></label>'+
   '<div class="form-actions"><button class="primary" type="submit">Appliquer au port</button></div></form>'+
   '<div class="router-ping" style="margin-top:15px;display:flex;gap:12px;align-items:center;flex-wrap:wrap"><label style="display:flex;align-items:center;gap:8px"><input style="width:auto;min-height:auto" type="checkbox" name="respondToPing"'+(v.respondToPing?' checked':'')+(v.role==="wan"?'':' disabled')+'> Répondre au ping sur ce WAN</label>'+(v.role==="wan"?'<button class="primary" type="button" data-action="ping">Appliquer</button>':'<span>Option disponible uniquement sur les ports WAN</span>')+'</div>'+
   '</section>';
  const vpn=cfg.remoteVpn||{},ifs=cfg.interfaces;
  const wanPorts=a.ports.filter(p=>ifs[p.id]?.role==="wan");
  const lanPorts=a.ports.filter(p=>ifs[p.id]?.role==="lan");
  const accounts=vpn.accounts??(vpn.username?[{username:vpn.username,password:vpn.password,enabled:true}]:[]);
  const nomades=page==="vpn"?(registry.listVpnTunnels?.()??[]).filter(t=>t.kind==="nomade"&&t.targetId===id):[];
  const vpnPanel='<section class="admin-panel"><h3>Serveur VPN nomade</h3>'+
   '<form data-form="vpn" class="form-grid remote-vpn-grid">'+
   '<label class="remote-vpn-port">Port WAN<select name="wanPortId">'+(vpn.wanPortId&&!wanPorts.some(p=>p.id===vpn.wanPortId)?opt(vpn.wanPortId,"Interface référencée incompatible",vpn.wanPortId):"")+wanPorts.map(p=>opt(p.id,p.name,vpn.wanPortId)).join("")+'</select></label>'+
   '<label class="remote-vpn-port">Port LAN<select name="lanPortId">'+(vpn.lanPortId&&!lanPorts.some(p=>p.id===vpn.lanPortId)?opt(vpn.lanPortId,"Interface référencée incompatible",vpn.lanPortId):"")+lanPorts.map(p=>opt(p.id,p.name,vpn.lanPortId)).join("")+'</select></label>'+
   '<label class="remote-vpn-ip">Réseau VPN<input name="vpnNetwork" value="'+esc(vpn.vpnNetwork||"10.8.0.0")+'" inputmode="decimal"></label>'+
   '<label class="remote-vpn-prefix">Préfixe VPN<input name="vpnPrefix" type="number" inputmode="numeric" min="1" max="30" value="'+esc(vpn.vpnPrefix??24)+'"></label>'+
   '<label class="remote-vpn-ip">DNS 1<input name="dns1" inputmode="decimal" placeholder="192.168.10.10" value="'+esc((vpn.dnsServers??[vpn.dnsServer||""])[0]||"")+'"></label>'+
   '<label class="remote-vpn-ip">DNS 2<input name="dns2" inputmode="decimal" placeholder="Facultatif" value="'+esc((vpn.dnsServers??[])[1]||"")+'"></label>'+
   '<label>Protocole VPN<select name="transportProtocol">'+opt("tcp","TCP",vpn.transport?.protocol)+opt("udp","UDP",vpn.transport?.protocol)+'</select></label>'+
   '<label>Port VPN<input name="transportPort" type="number" inputmode="numeric" min="1" max="65535" style="min-width:9ch" value="'+esc(vpn.transport?.port??"")+'"></label>'+
   '<label class="remote-vpn-enabled"><input name="enabled" type="checkbox"'+(vpn.enabled?' checked':'')+'> Activer le VPN</label>'+
   '<div class="form-actions"><button class="primary" type="submit">Enregistrer les paramètres</button></div></form>'+
   '<h3 style="margin-top:18px">Comptes nomades ('+accounts.length+')</h3>'+
   '<div style="display:grid;gap:7px;max-width:530px">'+accounts.map((u,i)=>'<div style="display:flex;gap:7px;align-items:center;flex-wrap:wrap;border:1px solid #9aafb966;border-radius:6px;padding:7px">'+
    '<strong style="flex:1;min-width:100px">'+esc(u.username)+'</strong>'+
    '<span>'+ (u.enabled?"Autorisé":"Bloqué") +'</span>'+
    '<button type="button" data-vpn-user-action="toggle" data-vpn-user-index="'+i+'">'+(u.enabled?"Bloquer":"Autoriser")+'</button>'+
    '<button type="button" data-vpn-user-action="remove" data-vpn-user-index="'+i+'">Supprimer</button><form data-form="vpn-password" data-vpn-user-index="'+i+'" style="display:flex;flex-wrap:wrap;gap:6px;flex-basis:100%"><label>Nouveau mot de passe<input name="password" type="password" autocomplete="new-password" required></label><button type="submit">Modifier</button></form></div>').join("")+'</div>'+
   '<h4>Sessions VPN</h4><ul>'+nomades.map(t=>'<li>'+esc(t.vpnAddress)+' : '+esc(t.active?"Connectée":t.reason||"Interrompue")+'</li>').join("")+'</ul>'+
   '<form data-form="vpn-add" class="form-grid" style="max-width:530px;grid-template-columns:repeat(2,minmax(0,1fr));margin-top:10px">'+
   '<label>Nouvel identifiant<input name="username" autocomplete="off" required></label>'+
   '<label>Mot de passe fictif<input name="password" type="password" autocomplete="new-password" required></label>'+
   '<div class="form-actions"><button type="submit" class="primary">Ajouter un nomade</button></div></form>'+
   '<p>Un compte peut se connecter depuis un PC nomade. Les mots de passe sont fictifs.</p></section>';
  const sites=listSiteVpnConfigs(registry,id);
  if(editingVpnId&&!sites.some(t=>t.id===editingVpnId))editingVpnId=null;
  const site=newVpn?{}:sites.find(t=>t.id===editingVpnId)??{};
  const cidrs=items=>(items??[]).map(n=>n.network+"/"+n.prefix).join("\n");
  const invalidWan=t=>cfg.interfaces[t.wanPortId]?.mode!=="static"||cfg.interfaces[t.wanPortId]?.role!=="wan";
  const invalidLan=t=>t.lanPortIds.some(p=>cfg.interfaces[p]?.mode!=="static"||cfg.interfaces[p]?.role!=="lan");
  const observed=page==="site-vpn"?(registry.listVpnTunnels?.()??[]):[];
  const state=t=>observed.find(o=>o.sourceId===id&&o.tunnelId===t.id)?.reason??
   (!t.enabled?"Désactivé":invalidWan(t)?"WAN non statique ou absent":invalidLan(t)?"LAN incompatible":"Activé (état déclaré)");
  const sitePanel='<section class="admin-panel"><h3>VPN site à site ('+sites.length+')</h3>'+
   '<button type="button" class="primary" data-site-vpn-action="new">Ajouter un tunnel</button>'+
   '<div style="display:grid;gap:8px;margin:12px 0">'+sites.map(t=>'<div style="border:1px solid #9aafb966;border-radius:6px;padding:8px;display:grid;gap:4px">'+
    '<strong>'+esc(t.id)+' · '+esc(t.peerAddress)+'</strong><span>'+esc(t.remoteNetworks.map(n=>n.network+"/"+n.prefix).join(", "))+'</span>'+
    '<span>'+esc(state(t))+' · Métrique '+esc(t.metric)+'</span>'+
    '<div style="display:flex;flex-wrap:wrap;gap:6px">'+
    '<button type="button" data-site-vpn-action="edit" data-tunnel-id="'+esc(t.id)+'">Modifier</button>'+
    '<button type="button" data-site-vpn-action="toggle" data-tunnel-id="'+esc(t.id)+'">'+(t.enabled?"Désactiver":"Activer")+'</button>'+
    '<button type="button" data-site-vpn-action="delete" data-tunnel-id="'+esc(t.id)+'">Supprimer</button></div></div>').join("")+'</div>'+
   (newVpn||editingVpnId?'<h3>'+esc(site.id?"Modifier "+site.id:"Nouveau tunnel")+'</h3>'+
   '<form data-form="site-vpn" class="form-grid site-vpn-grid" style="max-width:640px">'+
   '<label>Interface WAN statique<select name="wanPortId" required>'+
    (site.wanPortId&&!wanPorts.some(p=>p.id===site.wanPortId)?opt(site.wanPortId,"Interface référencée incompatible",site.wanPortId):"")+
    wanPorts.map(p=>opt(p.id,p.name,site.wanPortId)).join("")+'</select></label>'+
   '<label>Adresse du pair<input name="peerAddress" inputmode="decimal" value="'+esc(site.peerAddress??"")+'" required></label>'+
   '<fieldset style="grid-column:1/-1;min-width:0"><legend>Interfaces LAN locales</legend>'+
    [...new Set([...(site.lanPortIds??[]),...lanPorts.map(p=>p.id)])].map(portId=>'<label style="display:flex;align-items:center;gap:6px"><input type="checkbox" name="lanPortIds" style="width:auto" value="'+esc(portId)+'"'+(site.lanPortIds?.includes(portId)?" checked":"")+'>'+esc(lanPorts.find(p=>p.id===portId)?.name??"Interface référencée incompatible")+'</label>').join("")+'</fieldset>'+
   '<label style="grid-column:1/-1">Réseaux locaux annoncés (CIDR, un par ligne)<textarea name="localNetworks" rows="3" required style="width:100%;font:inherit">'+esc(cidrs(site.localNetworks))+'</textarea></label>'+
   '<label style="grid-column:1/-1">Réseaux distants (CIDR, un par ligne)<textarea name="remoteNetworks" rows="3" required style="width:100%;font:inherit">'+esc(cidrs(site.remoteNetworks))+'</textarea></label>'+
   '<label style="grid-column:1/-1">Clé partagée fictive<span style="display:flex;gap:6px;align-items:center"><input name="sharedKey" type="password" autocomplete="off" style="min-width:0;flex:1" value="'+esc(site.sharedKey??"")+'"'+(site.legacy&&!site.sharedKey?"":" required")+'><button type="button" data-site-vpn-action="eye" aria-label="Afficher la clé" aria-pressed="false" title="Afficher la clé"><svg width="20" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg></button></span></label>'+
   '<label>Métrique<input name="metric" type="number" min="1" step="1" value="'+esc(site.metric??1)+'" required></label>'+
   '<label style="display:flex;align-items:center;gap:6px"><input name="enabled" type="checkbox" style="width:auto"'+(site.enabled?' checked':'')+'> Activer</label>'+
   '<details style="grid-column:1/-1"><summary>Transport et PAT (si nécessaire)</summary><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin-top:8px">'+
   '<label>Protocole<select name="transportProtocol">'+opt("udp","UDP",site.transport?.protocol??"udp")+opt("tcp","TCP",site.transport?.protocol)+'</select></label>'+
   '<label>Port VPN local<input name="transportPort" type="number" min="1" max="65535" value="'+esc(site.transport?.port??"")+'"></label>'+
   '<label>IPv4 publique publiée<input name="publishedAddress" inputmode="decimal" value="'+esc(site.publishedAddress??"")+'"></label>'+
   '<label>Port externe publié<input name="publishedPort" type="number" min="1" max="65535" value="'+esc(site.publishedPort??"")+'"></label>'+
   '<label>Port externe du pair<input name="peerPort" type="number" min="1" max="65535" value="'+esc(site.peerPort??"")+'"></label>'+
   '<label>ID du tunnel pair (si ambigu)<input name="peerTunnelId" value="'+esc(site.peerTunnelId??"")+'"></label></div></details>'+
   '<div class="form-actions"><button type="submit" class="primary">Enregistrer</button><button type="button" data-site-vpn-action="cancel">Annuler</button></div><p data-site-vpn-feedback role="status" style="grid-column:1/-1"></p></form>':'')+
   '<p class="site-vpn-note">Les routes de transit et les pools nomades doivent être annoncés explicitement aux deux extrémités. Les DNS restent configurés sur les clients et serveurs.</p></section>';
  const eligiblePorts=a.ports.filter(p=>["lan","dmz"].includes(ifs[p.id]?.role)&&ifs[p.id]?.mode==="static");
  const confDhcp=getRouterDhcpConfig(registry,id);
  const allPools=confDhcp?.pools??[];
  if(!allPools.some(p=>p.id===selectedDhcpPool)&&!newDhcpPool)selectedDhcpPool=null;
  const currentPool=allPools.find(p=>p.id===selectedDhcpPool);
  const editingPool=newDhcpPool||!!currentPool;
  const dhcpPanel='<section class="admin-panel"><h3>Serveur DHCP du routeur</h3>'+
   '<form data-form="router-dhcp-state" class="router-dhcp-status">'+
   '<label class="router-check"><input type="checkbox" name="enabled"'+(confDhcp?.enabled?' checked':'')+'> Activer le serveur</label>'+
   '<button class="primary" type="submit"'+'>Appliquer</button></form>'+
   '<p>Une plage locale est associée à une interface LAN ou DMZ. Une plage distante répond à un relais DHCP.</p>'+
   '<h3>Plages configurées</h3><button type="button" data-router-dhcp-new>+ Nouvelle plage</button>'+
   (allPools.length?'<div class="table-scroll"><table class="admin-table"><thead><tr><th>Interface</th><th>Début</th><th>Fin</th><th>Bail</th></tr></thead><tbody>'+
    allPools.map(pool=>'<tr><td><button type="button" class="table-port" data-router-dhcp-edit="'+esc(pool.id)+'">'+
      esc(pool.scope==="remote"?"Distante (relais)":a.ports.find(p=>p.id===pool.portId)?.name??pool.portId)+'</button></td><td>'+esc(pool.start)+'</td><td>'+esc(pool.end)+
      '</td><td>'+esc(Number((pool.leaseSeconds/3600).toFixed(4)))+' h</td></tr>').join("")+
    '</tbody></table></div>':'<p>Aucune plage configurée.</p>')+'</section>'+
   (editingPool?'<section class="admin-panel"><h3>'+(newDhcpPool?'Ajouter une plage':'Modifier la plage')+'</h3>'+
    '<form data-form="router-dhcp-pool" class="form-grid router-dhcp-grid">'+
    '<label>Interface<select name="portId" required>'+
      eligiblePorts.map(p=>opt(p.id,p.name+' ('+ifs[p.id].role.toUpperCase()+')',currentPool?.portId)).join("")+opt("remote","Distante (relais)",currentPool?.scope==="remote"?"remote":"")+'</select></label>'+
    '<label>Identifiant de plage<input name="poolId" required value="'+esc(currentPool?.id??'lan1')+'"'+(!newDhcpPool?' readonly':'')+'></label>'+
    '<label>Première IPv4<input name="start" required value="'+esc(currentPool?.start??'')+'"></label>'+
    '<label>Dernière IPv4<input name="end" required value="'+esc(currentPool?.end??'')+'"></label>'+
    '<label>Préfixe<input name="prefix" type="number" inputmode="numeric" min="1" max="30" required value="'+esc(currentPool?.prefix??24)+'"></label>'+
    '<label>Passerelle<input name="gateway" value="'+esc(currentPool?.gateway??'')+'"></label>'+
    '<label>DNS 1<input name="dns1" value="'+esc(currentPool?.dns?.[0]??'')+'"></label>'+
    '<label>DNS 2<input name="dns2" value="'+esc(currentPool?.dns?.[1]??'')+'"></label>'+
    '<label>Bail (heures)<input name="leaseHours" type="number" inputmode="decimal" min="0.0166667" max="720" step="any" required value="'+
      esc(Number(((currentPool?.leaseSeconds??86400)/3600).toFixed(5)))+'"></label>'+
    '<label>Exclusions (une IPv4 ou plage par ligne)<textarea name="exclusions" rows="3">'+
     esc((currentPool?.exclusions??[]).join("\\n"))+'</textarea></label>'+
    '<label>Réservations (MAC;IPv4 par ligne)<textarea name="reservations" rows="3">'+
     esc((currentPool?.reservations??[]).map(r=>r.mac+";"+r.address).join("\\n"))+'</textarea></label>'+
    '<div class="form-actions"><button class="primary" type="submit" name="action" value="save">Enregistrer la plage</button>'+
      (!newDhcpPool?'<button type="submit" name="action" value="delete" formnovalidate>Supprimer la plage</button>':'')+
    '</div></form></section>':'');
  const helper=getAssetIpHelperConfig(registry,id);
  const helperPorts=a.ports.filter(p=>["lan","dmz"].includes(ifs[p.id]?.role));
  if(!helperPorts.some(p=>p.id===selectedHelperPort))selectedHelperPort=helperPorts[0]?.id??null;
  const selectedHelper=helper?.helpers["interface:"+selectedHelperPort];
  const helperPanel='<section class="admin-panel"><h3>IP Helper</h3>'+
   '<p>Le relais DHCP se configure sur l’interface qui reçoit les demandes du client. Il utilise le moteur DHCP commun.</p>'+
   '<form data-form="router-helper" class="form-grid router-helper-grid">'+
   '<label>Interface LAN/DMZ<select name="portId">'+helperPorts.map(p=>opt(p.id,p.name+' ('+ifs[p.id].role.toUpperCase()+')',selectedHelperPort)).join("")+'</select></label>'+
   '<label>IPv4 du serveur DHCP<input name="serverAddress" required placeholder="192.168.20.2" value="'+esc(selectedHelper?.serverAddress??'')+'"></label>'+
   '<label class="router-check"><input type="checkbox" name="enabled"'+(selectedHelper?.enabled?' checked':'')+'> Activer IP Helper</label>'+
   '<div class="form-actions"><button class="primary" type="submit">Enregistrer</button></div></form></section>';
  root.innerHTML='<div class="switch-admin v4 router-admin"><header class="device-bar"><div class="device-ident"><h2>'+esc(a.name)+'</h2><span>Routeur générique</span><span class="device-state">En service</span></div></header>'+tabs+'<main class="admin-content">'+(page==="overview"?overview:page==="vpn"?vpnPanel:page==="site-vpn"?sitePanel:page==="dhcp"?dhcpPanel:page==="helper"?helperPanel:page==="pat"?renderPatAdmin({registry,assetId:id,kind:"router",editingRuleId:editingPatId}):ports(a)+editor)+(feedback?'<p role="status" style="color:'+(error?'#aa2532':'#087b5e')+'">'+esc(feedback)+'</p>':'')+'</main></div>';
  const form=root.querySelector?.('form[data-form="router-port"]');
  if(form){
   const fields=["address","prefix","gateway","wanDns1","wanDns2"].map(name=>form.elements.namedItem(name));
   bindIpv4Mode(form.elements.namedItem("mode"),fields,{configured:v,effective:ip});
  }

 }
 const click=e=>{
  const button=e.target.closest("[data-port],[data-page],[data-action],[data-vpn-user-action],[data-router-dhcp-new],[data-router-dhcp-edit],[data-pat-action],[data-site-vpn-action]");
  if(!button||!root.contains(button))return;
  if(button.dataset.siteVpnAction){
   const action=button.dataset.siteVpnAction;
   if(action==="eye"){
    const input=button.closest("form").elements.sharedKey;
    input.type=input.type==="password"?"text":"password";
    const visible=input.type==="text",label=visible?"Masquer la clé":"Afficher la clé";
    button.setAttribute("aria-label",label);button.setAttribute("title",label);button.setAttribute("aria-pressed",String(visible));
    return;
   }
   if(action==="new"||action==="cancel"||action==="edit"){
    newVpn=action==="new";editingVpnId=action==="edit"?button.dataset.tunnelId:null;feedback="";render();return;
   }
   const tunnel=listSiteVpnConfigs(registry,id).find(t=>t.id===button.dataset.tunnelId);
   if(!tunnel)return;
   const result=action==="delete"?removeSiteVpn(registry,id,tunnel.id):
    upsertSiteVpn(registry,id,{...tunnel,enabled:!tunnel.enabled});
   if(result.success&&action==="delete"&&editingVpnId===tunnel.id)editingVpnId=null;
   reportVpn({...result,message:result.success?"Tunnel mis à jour":result.message});return;
  }
  if(button.dataset.patAction){
   const result=actionPatAdmin({registry,assetId:id,kind:"router",action:button.dataset.patAction,ruleId:button.dataset.patId});
   if(result.success)editingPatId=result.editingRuleId??null;
   report({...result,message:result.message??(result.success?"Règle PAT mise à jour.":"Action PAT refusée.")});return;
  }
  if(button.dataset.page){page=button.dataset.page;feedback="";render();}
  if(button.hasAttribute("data-router-dhcp-new")){newDhcpPool=true;selectedDhcpPool=null;feedback="";render();}
  if(button.dataset.routerDhcpEdit){newDhcpPool=false;selectedDhcpPool=button.dataset.routerDhcpEdit;feedback="";render();}
  if(button.dataset.port){selectedPort=button.dataset.port;page="ports";feedback="";render();}
  if(button.dataset.action==="ping"){const v=root.querySelector('[name="respondToPing"]');report(configureRouterWanPing(registry,id,selectedPort,v.checked));}
  if(button.dataset.vpnUserAction){
   const old=getRemoteVpnConfig(registry,id)||{},accounts=(old.accounts??(old.username?[{username:old.username,password:old.password,enabled:true}]:[])).map(u=>({...u}));
   const i=Number(button.dataset.vpnUserIndex);
   if(i<0||i>=accounts.length)return;
   if(button.dataset.vpnUserAction==="remove"){

    accounts.splice(i,1);
   }else accounts[i].enabled=!accounts[i].enabled;
   const r=setRemoteVpnAccounts(registry,id,accounts);
   reportVpn({...r,message:r.success?"Liste mise à jour":r.message});
  }

 };
 const change=e=>{
  if(e.target?.name==="portId"&&e.target.closest('form[data-form="router-helper"]')){
   selectedHelperPort=e.target.value;feedback="";render();return;
  }
 };
 const saveVpn=(overrides={})=>{
  const old=getRemoteVpnConfig(registry,id)||{},panel=root.querySelector('form[data-form="vpn"]');
  const f=panel?.elements;
  if(!f)return {success:false,message:"Ouvrir les paramètres VPN"};
  const dns=[f.dns1.value.trim(),f.dns2.value.trim()].filter(Boolean);
  return configureRemoteVpn(registry,id,{
   wanPortId:f.wanPortId.value,lanPortId:f.lanPortId.value,
   vpnNetwork:f.vpnNetwork.value.trim(),vpnPrefix:Number(f.vpnPrefix.value),
   dnsServers:dns,accounts:overrides.accounts??old.accounts??(old.username?[{username:old.username,password:old.password,enabled:true}]:[]),
   transport:f.transportPort?.value?{protocol:f.transportProtocol.value,port:Number(f.transportPort.value)}:undefined,
   enabled:f.enabled.checked
  });
 };
 const submit=e=>{
  if(e.target.matches('form[data-form="pat-rule"]')){
   e.preventDefault();const result=submitPatAdmin({registry,assetId:id,kind:"router",editingRuleId:editingPatId,form:e.target});
   if(result.success)editingPatId=null;
   report({...result,message:result.message??(result.success?"Règle PAT enregistrée.":"Règle PAT refusée.")});return;
  }
  if(e.target.matches('form[data-form="router-dhcp-state"]')){
   e.preventDefault();const conf=getRouterDhcpConfig(registry,id),enabled=e.target.elements.enabled.checked;
   report(configureRouterDhcp(registry,id,{enabled,pools:conf.pools}));return;
  }
  if(e.target.matches('form[data-form="router-dhcp-pool"]')){
   e.preventDefault();
   const f=e.target.elements,conf=getRouterDhcpConfig(registry,id),old=conf.pools;
   const deleting=e.submitter?.value==="delete";
   if(deleting){
    const pools=old.filter(p=>p.id!==selectedDhcpPool);
    const result=configureRouterDhcp(registry,id,{enabled:conf.enabled,pools});
    if(result.success){selectedDhcpPool=null;newDhcpPool=false;}
    report({...result,message:result.success?"Plage supprimée":result.message});return;
   }
   const lines=value=>value.split(/\\r?\\n/).map(x=>x.trim()).filter(Boolean);
   const reservations=lines(f.reservations.value).map(x=>{const parts=x.split(";").map(v=>v.trim());return {mac:parts[0]??"",address:parts[1]??""};});
   const pool={id:f.poolId.value.trim(),...(f.portId.value==="remote"?{scope:"remote"}:{portId:f.portId.value}),start:f.start.value.trim(),end:f.end.value.trim(),
    prefix:Number(f.prefix.value),gateway:f.gateway.value.trim()||null,
    dns:[f.dns1.value.trim(),f.dns2.value.trim()].filter(Boolean),
    leaseSeconds:Math.round(Number(f.leaseHours.value)*3600),
    exclusions:lines(f.exclusions.value),reservations};
   const pools=newDhcpPool?[...old,pool]:old.map(p=>p.id===selectedDhcpPool?pool:p);
   const result=configureRouterDhcp(registry,id,{enabled:conf.enabled,pools});
   if(result.success){selectedDhcpPool=pool.id;newDhcpPool=false;}
   report({...result,message:result.success?"Plage enregistrée":result.message});return;
  }
  if(e.target.matches('form[data-form="router-helper"]')){
   e.preventDefault();const f=e.target.elements;
   const result=setInterfaceIpHelper(registry,id,f.portId.value,f.serverAddress.value.trim(),f.enabled.checked);
   report({...result,message:result.success?"IP Helper enregistré":result.message});return;
  }
  if(e.target.matches('form[data-form="site-vpn"]')){
   e.preventDefault();
   const f=e.target.elements,parse=value=>value.trim().split(/\s+/).filter(Boolean).map(item=>{
    const parts=item.split("/");return {network:parts[0],prefix:parts.length===2&&/^\d+$/.test(parts[1])?Number(parts[1]):NaN};
   });
   const result=upsertSiteVpn(registry,id,{
    ...(editingVpnId?{id:editingVpnId}:{}),wanPortId:f.wanPortId.value,
    lanPortIds:[...e.target.querySelectorAll('input[name="lanPortIds"]:checked')].map(p=>p.value),
    peerAddress:f.peerAddress.value.trim(),localNetworks:parse(f.localNetworks.value),remoteNetworks:parse(f.remoteNetworks.value),
    sharedKey:f.sharedKey.value||undefined,metric:Number(f.metric.value),enabled:f.enabled.checked,
    transport:f.transportPort.value?{protocol:f.transportProtocol.value,port:Number(f.transportPort.value)}:undefined,
    publishedAddress:f.publishedAddress.value.trim()||undefined,
    publishedPort:f.publishedPort.value?Number(f.publishedPort.value):undefined,
    peerPort:f.peerPort.value?Number(f.peerPort.value):undefined,peerTunnelId:f.peerTunnelId.value.trim()||undefined
   });
   if(!result.success){e.target.querySelector("[data-site-vpn-feedback]").textContent=result.message;return;}
   editingVpnId=result.config.id;newVpn=false;reportVpn({...result,message:"VPN site à site enregistré"});return;
  }
  if(e.target.matches('form[data-form="vpn"]')){
   e.preventDefault();const result=saveVpn();
   reportVpn({...result,message:result.success?"VPN enregistré":result.message});return;
  }
  if(e.target.matches('form[data-form="vpn-password"]')){
   e.preventDefault();const old=getRemoteVpnConfig(registry,id)||{},accounts=(old.accounts??(old.username?[{username:old.username,password:old.password,enabled:true}]:[])).map(u=>({...u}));
   const i=Number(e.target.dataset.vpnUserIndex);if(!accounts[i])return;
   accounts[i].password=e.target.elements.password.value;
   const r=setRemoteVpnAccounts(registry,id,accounts);reportVpn({...r,message:r.success?"Mot de passe modifié":r.message});return;
  }
  if(e.target.matches('form[data-form="vpn-add"]')){
   e.preventDefault();const f=e.target.elements,old=getRemoteVpnConfig(registry,id)||{};
   const accounts=old.accounts??(old.username?[{username:old.username,password:old.password,enabled:true}]:[]);
   const next=[...accounts,{username:f.username.value.trim(),password:f.password.value,enabled:true}];
   const result=old.wanPortId?setRemoteVpnAccounts(registry,id,next):saveVpn({accounts:next});
   reportVpn({...result,message:result.success?"Nomade ajouté":result.message});return;
  }
  if(!e.target.matches('form[data-form="router-port"]'))return;e.preventDefault();const f=e.target.elements;
  report(configureRouterPort(registry,id,selectedPort,{role:f.role.value,mode:f.mode.value,address:f.address.value,prefix:f.prefix.value,gateway:f.gateway.value,dns:[f.wanDns1?.value,f.wanDns2?.value].filter(Boolean)}));
 };
 root.addEventListener("click",click);root.addEventListener("change",change);root.addEventListener("submit",submit);
 render();
 return {selectPort(portId){if(!get().routerConfig.interfaces[portId])return false;selectedPort=portId;page="ports";feedback="";render();return true;},refresh:render,setAssetId(next){id=next;page="overview";selectedPort=null;editingPatId=null;editingVpnId=null;newVpn=false;feedback="";render();},destroy(){root.removeEventListener("click",click);root.removeEventListener("change",change);root.removeEventListener("submit",submit);root.replaceChildren();}};
}
