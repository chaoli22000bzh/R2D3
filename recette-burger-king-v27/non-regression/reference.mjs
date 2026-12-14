/* Contrôle indépendant : ne jamais régénérer les exports de référence. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
export const references=Object.freeze({
 Avant:"10951942bf3d322829232dc99be893f76ad4e678c53bf881be2c1d2266b27a77",
 Apres:"f705d481096fce61f2576818ae2844e37121550e289aaf1d1ebeca01edfb007b"
});
export function readReference(dir,name){
 const path=resolve(dir,"R2-10-BurgerKing-"+name+".json");
 const bytes=readFileSync(path),sha=createHash("sha256").update(bytes).digest("hex");
 assert.equal(sha,references[name],"Référence "+name+" modifiée : arrêt de la recette");
 const raw=JSON.parse(bytes);assert.equal(raw.format,"r2d3-functional-state");
 assert.equal(raw.assembly.modules.registry.assets.length,name==="Avant"?19:24);
 return {path,raw,sha};
}
export function bothReferences(dir){
 return Object.fromEntries(Object.keys(references).map(n=>[n,readReference(dir,n)]));
}
export const registry=raw=>raw.assembly.modules.registry;
export function asset(raw,name){const a=registry(raw).assets.find(x=>x.name===name);assert.ok(a,"Actif absent : "+name);return a;}
export function port(a,name){const p=a.ports.find(x=>x.name===name);assert.ok(p,a.name+" / "+name);return p.id;}
export function cableBetween(raw,a,p,b,q){
 const ids=[port(a,p),port(b,q)];
 const matches=registry(raw).cables.filter(c=>ids.every(id=>c.ends.some(e=>e?.portId===id)));
 assert.equal(matches.length,1,"Cordon attendu : "+a.name+"/"+p+" - "+b.name+"/"+q);
 return matches[0];
}
export const sites=[
 {suffix:"Saint-Gregoire",label:"Saint-Grégoire",n:10,wan:20,uplink:"LAN24",serverPort:"LAN15",mail:"saint-gregoire@bk.test"},
 {suffix:"Cesson",label:"Cesson",n:20,wan:21,uplink:"LAN23",serverPort:"LAN16",mail:"cesson@bk.test"},
 {suffix:"Republique",label:"République",n:30,wan:22,uplink:"LAN23",serverPort:"LAN16",mail:"republique@bk.test"}
];
export const name=(type,s)=>"BK-"+type+"-"+s.suffix;
export const lan=(s,h)=>"192.168."+s.n+"."+h;
export const wan=s=>"94.81."+s.wan+".5";
export const dns="192.168.30.10";
export const printer=s=>name(s.n===30?"MFC":"IMP",s);
export const records=[
 ...sites.map(s=>["srv-"+s.suffix.toLowerCase()+".bk.test",lan(s,10)]),
 ["www.bk.test","94.81.24.5"],
 ...["mail","smtp","imap","pop"].map(p=>[p+".bk.test","94.81.25.5"])
];
export const emailList=[...sites.map(s=>s.mail),"dirigeant@bk.test","scan@bk.test"];
export function verifyMigration(raw,before){
 const r=registry(raw),b=registry(before);assert.equal(r.assets.length,24);
 for(const old of b.assets){
  const current=asset(raw,old.name);assert.equal(current.id,old.id);assert.equal(current.serialNumber,old.serialNumber);
  assert.equal(current.placeId,old.placeId);
 }
 for(const s of sites){
  const box=asset(raw,name("LIVEBOX",s)),rt=asset(raw,name("RTR",s)),sw=asset(raw,name("SW",s)),oldbox=asset(before,box.name),oldsw=asset(before,sw.name);
  assert.equal(box.boxConfig.mode,"bridge");
  const old=cableBetween(before,oldbox,"LAN1",oldsw,s.uplink);
  assert.equal(cableBetween(raw,rt,"GE02",sw,s.uplink).id,old.id,"Le cordon historique doit être conservé");
  cableBetween(raw,box,"LAN1",rt,"GE01");
  const cfg=rt.routerConfig;
  assert.equal(cfg.interfaces[port(rt,"GE01")].address,wan(s));
  assert.equal(cfg.interfaces[port(rt,"GE01")].prefix,29);
  assert.equal(cfg.interfaces[port(rt,"GE01")].gateway,"94.81."+s.wan+".1");
  assert.equal(cfg.interfaces[port(rt,"GE02")].address,lan(s,1));
  assert.equal(cfg.interfaces[port(rt,"GE02")].prefix,24);
  for(const [a,p,t,q] of [[name("SRV",s),"LAN1",sw.name,s.serverPort],[name("PC",s),"LAN1",sw.name,"LAN01"],[printer(s),"LAN01",sw.name,"LAN02"],[name("PC",s),"HDMI1",name("ECRAN",s),"HDMI1"]]){
   const x=cableBetween(before,asset(before,a),p,asset(before,t),q);
   assert.equal(cableBetween(raw,asset(raw,a),p,asset(raw,t),q).id,x.id);
  }
  assert.equal(cfg.siteVpns.length,2);
  const nets=x=>[lan(x,0)+"/24",...(x.n===30?["192.168.50.0/24"]:[])].sort();
  const cidrs=x=>x.map(n=>n.network+"/"+n.prefix).sort();
  for(const t of sites.filter(x=>x!==s)){
   const v=cfg.siteVpns.find(x=>x.peerAddress===wan(t));assert.ok(v,"Pair absent : "+s.suffix+" / "+t.suffix);
   assert.equal(v.enabled,true);assert.equal(v.wanPortId,port(rt,"GE01"));assert.deepEqual(v.lanPortIds,[port(rt,"GE02")]);assert.deepEqual(cidrs(v.localNetworks),nets(s));assert.deepEqual(cidrs(v.remoteNetworks),nets(t));assert.equal(v.metric,1);
   const i=sites.indexOf(s),j=sites.indexOf(t);assert.equal(v.sharedKey,"BK-recette-"+Math.min(i,j)+Math.max(i,j));
  }
  assert.equal(sw.managementConfig.address,lan(s,2));assert.deepEqual(sw.managementConfig.dns,[dns]);
  for(const [a,h,p] of [[asset(raw,name("SRV",s)),10,"LAN1"],[asset(raw,printer(s)),20,"LAN01"]]){
   const ip=a.interfaceIpv4[port(a,p)];assert.equal(ip.address,lan(s,h));assert.equal(ip.gateway,lan(s,1));assert.deepEqual(ip.dns,[dns]);
  }
  assert.equal(rt.dhcpServerConfig.enabled,s.n===30);
  const pc=asset(raw,name("PC",s)),ip=pc.interfaceIpv4[port(pc,"LAN1")];
  assert.match(ip.address,new RegExp("^192\\.168\\."+s.n+"\\.(1\\d\\d)$"));
  assert.equal(ip.gateway,lan(s,1));assert.deepEqual(ip.dns,[dns]);
  if(s.n!==30){const helper=rt.ipHelperConfig.helpers["interface:"+port(rt,"GE02")];assert.equal(helper.serverAddress,"192.168.30.1");assert.equal(helper.enabled,true);}
 }
 assert.equal(new Set(sites.map(s=>asset(raw,name("RTR",s)).profileId)).size,1,"Un seul profil routeur");
 const central=asset(raw,"BK-RTR-Republique");
 assert.equal(central.dhcpServerConfig.pools.length,3);
 for(const s of sites){
  const p=central.dhcpServerConfig.pools.find(x=>x.start===lan(s,100));
  assert.ok(p);assert.equal(p.end,lan(s,199));assert.equal(p.prefix,24);assert.equal(p.gateway,lan(s,1));assert.deepEqual(p.dns,[dns]);assert.equal(p.leaseSeconds,86400);
  if(s.n!==30)assert.equal(p.scope,"remote");else assert.equal(p.portId,port(central,"GE02"));
 }
 const vpn=central.routerConfig.remoteVpn;assert.equal(vpn.vpnNetwork,"192.168.50.0");assert.equal(vpn.vpnPrefix,24);assert.deepEqual(vpn.dnsServers,[dns]);assert.equal(vpn.transport.protocol,"udp");assert.equal(vpn.transport.port,1194);
 assert.ok(vpn.accounts.some(a=>a.username==="dirigeant"&&a.enabled));
 const zone=asset(raw,"BK-SRV-Republique").dnsServerConfig.zones.find(z=>z.domain==="bk.test");
 assert.ok(zone);for(const [n,v] of records)assert.ok(zone.records.some(x=>x.name===n&&x.type==="A"&&x.value===v),n);
 for(const [n,ip] of [["SRV-WEB-PUBLIC","94.81.24.5"],["SRV-MESSAGERIE-PUBLIC","94.81.25.5"]]){
  const a=asset(raw,n);assert.equal(a.values.type_ordinateur,"Serveur");assert.equal(a.manufacturer,"Dell");assert.equal(a.model,"PowerEdge R350");
  assert.equal(a.interfaceIpv4[port(a,"LAN1")].address,ip);
  assert.equal(a.interfaceIpv4[port(a,"LAN1")].prefix,29);assert.equal(a.values.systeme_exploitation,"Windows Server");assert.equal(a.values.version_os,"2022");
  assert.equal(a.ramModules.reduce((sum,m)=>sum+m.capaciteGo*m.quantite,0),32);assert.ok(a.disks.some(d=>d.capaciteGo===960));
  assert.equal(r.places.find(p=>p.id===a.placeId).name,"Internet - hors restaurants");
  assert.ok(r.cables.some(c=>c.ends.some(e=>e?.portId===port(a,"LAN1"))&&c.ends.some(e=>r.internet.ports.some(p=>p.id===e?.portId))));
 }
 for(const u of before.users.users){const v=raw.users.users.find(x=>x.id===u.id);assert.ok(v);assert.deepEqual([...v.assetIds].sort(),[...u.assetIds].sort(),"Affectations historiques : "+u.id);}
 const m=raw.assembly.modules,defs=raw.serviceDefinitions,web=asset(raw,"SRV-WEB-PUBLIC"),mail=asset(raw,"SRV-MESSAGERIE-PUBLIC");
 const webService=m.network.objectsById[web.id+"/interface/"+port(web,"LAN1")].config.applicationServices;
 assert.equal(webService.http,true,"Service HTTP réellement actif");
 assert.deepEqual(m.mail[mail.id].mailboxes.map(x=>x.email).sort(),[...emailList].sort());
 assert.ok(m.mail[mail.id].mailboxes.every(x=>x.type==="imap"));
 const clientIds=[...sites.map(s=>asset(raw,name("PC",s)).id),asset(raw,"BK-PC-Dirigeant").id];
 for(const id of clientIds){assert.ok(defs.identity.machines.some(x=>x.assetId===id&&x.kind==="computer"));assert.ok(defs.mail.outlookClients.some(x=>x.assetId===id));}
 assert.ok(defs.mail.sources.some(x=>x.assetId===asset(raw,"BK-MFC-Republique").id));
 return {assets:r.assets.length,bridges:3,siteVpnConfigurations:6,pools:3,dnsRecords:records.length,mailboxes:5,outlookClients:4};
}
