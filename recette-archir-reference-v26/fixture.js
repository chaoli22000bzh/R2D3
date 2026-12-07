import {buildIdentity} from "./identity.js";
import {
 createAssetRegistry, installDesktopProfile, installColorMfcProfile,
 installMonochromePrinterProfile, installNetCamProfile
} from "../src/asset-profiles.js";
import {createAssembly} from "../src/assembly-v1.js";
import {createRouter, configureRouterPort} from "../src/router-interfaces-v1.js";
import {configureRouterDhcp} from "../src/router-dhcp-service-v1.js";
import {upsertSiteVpn} from "../src/router-vpn-site-v01.js";
import {configureRemoteVpn} from "../src/router-vpn-remote-v1.js";
import {addSwitchVlan, setSwitchAccessPort, setSwitchTrunkPort} from "../src/vlan-v1.js";
import {setSwitchInterVlanRouting, setSwitchVlanInterface} from "../src/inter-vlan-routing-v1.js";
import {setVlanIpHelper} from "../src/ip-helper-v1.js";
import {configureSwitchManagementStatic} from "../src/switch-management-ip-v01.js";
import {createWifiAccessPoint, configureWifiAp} from "../src/wifi-ap-v1.js";
import {staticInternetPlan} from "../src/internet-addressing-v1.js";
import * as identityModule from "../vendor/identity-access-v1/identity-access-core.js";

const copper = "ethernet-rj45";
const dns = "192.168.99.10";
const network = vlan => "192.168." + vlan;
const subnet = vlan => ({network:network(vlan) + ".0", prefix:24});
const gateway = vlan => network(vlan) + ".1";
const pool = (vlan, servers = [dns]) => ({
 id:"lan-" + vlan, start:network(vlan) + ".100", end:network(vlan) + ".199",
 prefix:24, gateway:gateway(vlan), dns:servers, leaseSeconds:3600
});
const port = (asset, type = copper) => asset.ports.find(candidate => candidate.type === type).id;
function checked(result, operation) {
 if (!result.success) throw new Error(operation + " — " + (result.message ?? result.reason ?? result.code));
 return result;
}

export function buildReference() {
 const registry = createAssetRegistry(undefined, {explicitInternet:true});
 const ok = checked;
 const place = (name, parent) => ok(registry.createPlace({name, parentId:parent?.id}), name).place;
 const assign = (asset, location) => {
  ok(registry.moveAssetToPlace(asset.id, location.id), asset.name);
  return asset;
 };
 const profile = (name, capabilities = [], ports = 1, type = copper) => {
  const {profile} = ok(registry.createProfile(name), name);
  ok(registry.addPortGroup(profile.id, {type, prefix:"P", start:1, count:ports}), name);
  for (const capability of capabilities) ok(registry.setProfileNetworkCapability(profile.id, capability, true), name);
  return profile;
 };
 const asset = (profile, name, location) => {
  const created = ok(registry.createAsset(profile.id, {name}), name).asset;
  return location ? assign(created, location) : created;
 };
 const wire = (a, b) => ok(registry.connectNewCable(a, b, ["rj45-male", "rj45-male"]), "Câble " + a + "/" + b);
 const internet = p => wire(p, ok(registry.addInternetPort(copper), "Internet").port.id);
 const addVlan = (sw, vlan) => ok(addSwitchVlan(registry, sw.id, vlan, vlanNames.get(vlan) ?? "Agence"), sw.name);
 const access = (sw, index, vlan, endpoint) => {
  const p = sw.ports[index].id;
  ok(setSwitchAccessPort(registry, sw.id, p, vlan), sw.name + " Access " + vlan);
  wire(p, endpoint);
 };
 const trunk = (sw, index, vlans) => {
  const p = sw.ports[index].id;
  ok(setSwitchTrunkPort(registry, sw.id, p, vlans), sw.name + " Trunk");
  return p;
 };
 const staticHost = (host, vlan, number, servers = [dns]) => ok(registry.setAssetInterfaceIpv4(host.id, port(host), {
  mode:"static", status:"connected", address:network(vlan) + "." + number, prefix:24, gateway:gateway(vlan), dns:servers
 }), host.name);
 const commands = [];
 const computers = [];
 const queue = (type, host, params) => commands.push({type, targetId:host.id, params});
 const dhcp = (host, type = copper) => {
  const portId = port(host, type);
  ok(registry.setAssetInterfaceIpv4(host.id, portId, {
   mode:"dhcp", status:"disconnected", address:null, prefix:null, gateway:null, dns:[]
  }), host.name + " DHCP");
  queue("network.dhcp.request", host, {portId});
 };
 const router = (name, rack, address, lanAddress, prefix, bridge) => {
  const host = assign(ok(createRouter(registry, {name, ports:2}), name).asset, rack);
  const [outside, inside] = host.ports.map(p => p.id);
  const wan = {mode:"static", address, prefix:29, gateway:staticInternetPlan(address, 29).gateway, dns:[]};
  if (bridge) {
   ok(registry.setBoxWanConfig(bridge.id, wan), bridge.name + " WAN");
   internet(bridge.boxConfig.ports.wanPortId);
   ok(registry.setBoxMode(bridge.id, "bridge"), bridge.name + " bridge");
   wire(bridge.boxConfig.ports.lanPortIds[0], outside);
  } else internet(outside);
  ok(configureRouterPort(registry, host.id, outside, {...wan, role:"wan"}), name + " WAN");
  ok(configureRouterPort(registry, host.id, inside, {role:"lan", mode:"static", address:lanAddress, prefix}), name + " LAN");
  return {host, outside, inside, address};
 };

 const vlanNames = new Map([[10,"Comptabilité"], [20,"Commercial"], [40,"Vidéosurveillance"], [90,"Transit"], [99,"Administration"]]);
 const desktop = ok(installDesktopProfile(registry), "Poste").profile;
 ok(registry.addPortGroup(desktop.id, {type:copper, prefix:"LAN", start:1, count:1}), "Poste Ethernet");
 const laptop = profile("Portable Wi-Fi", [], 1, "wifi");
 const mobile = profile("Smartphone", [], 1, "cellular");
 const printer = ok(installMonochromePrinterProfile(registry), "Imprimante").profile;
 const mfc = ok(installColorMfcProfile(registry), "Multifonction").profile;
 const camera = ok(installNetCamProfile(registry), "NetCam").profile;
 ok(registry.addPortGroup(camera.id, {type:copper, prefix:"LAN", start:1, count:1}), "NetCam Ethernet");
 const l2 = profile("Switch L2", ["ethernet-switching","vlan"], 8);
 const l3 = profile("Switch L3", ["ethernet-switching","vlan","inter-vlan-routing","ip-helper"], 8);
 const infrastructure = profile("Serveur DNS et DHCP", ["dns-server","dhcp-server"]);
 const services = profile("Serveur de services");

 const france = place("France");
 const lyon = place("Lyon", france);
 const rack = place("Baie réseau", lyon);
 const accounting = place("Bureau Comptabilité", lyon);
 const sales = place("Bureau Commercial", lyon);
 const servers = place("Salle serveurs", lyon);

 const hub = router("RTR-LYON", rack, "94.81.0.5", "10.0.0.1", 30);
 hub.networks = [10,20,40,99].map(subnet);
 const core = asset(l3, "SW-L3-LYON", rack);
 const swAccounting = asset(l2, "SW-COMPTA", accounting);
 const swSales = asset(l2, "SW-COMMERCIAL", sales);
 for (const vlan of vlanNames.keys()) addVlan(core, vlan);
 for (const vlan of [10,99]) addVlan(swAccounting, vlan);
 for (const vlan of [20,40,99]) addVlan(swSales, vlan);
 access(core, 0, 90, hub.inside);
 wire(trunk(core, 1, [10,99]), trunk(swAccounting, 0, [10,99]));
 wire(trunk(core, 2, [20,40,99]), trunk(swSales, 0, [20,40,99]));
 ok(setSwitchInterVlanRouting(registry, core.id, true), core.name);
 for (const vlan of [10,20,40,99]) ok(setSwitchVlanInterface(registry, core.id, vlan, gateway(vlan), 24), "SVI " + vlan);
 ok(setSwitchVlanInterface(registry, core.id, 90, "10.0.0.2", 30), "SVI de transit");
 for (const vlan of [10,20]) ok(setVlanIpHelper(registry, core.id, vlan, dns), "Relais DHCP " + vlan);
 for (const [sw, host] of [[core,21],[swAccounting,22],[swSales,23]]) {
  ok(configureSwitchManagementStatic(registry, sw.id, network(99) + "." + host, 24, gateway(99), [dns]), sw.name + " gestion");
 }

 for (const [sw, room, vlan, label] of [[swAccounting,accounting,10,"CPT"],[swSales,sales,20,"COM"]]) {
  for (const i of [1,2]) {
   const pc = asset(desktop, "PC-" + label + "-0" + i, room);
   computers.push(pc);
   access(sw, i, vlan, port(pc));
   dhcp(pc);
  }
 }
 const copier = asset(mfc, "MFC-CPT", accounting);
 access(swAccounting, 3, 10, port(copier));
 staticHost(copier, 10, 20);
 const cam = asset(camera, "CAM-COM", sales);
 access(swSales, 3, 40, port(cam));
 staticHost(cam, 40, 20);
 const ap = assign(ok(createWifiAccessPoint(registry, {name:"AP-COM"}), "AP-COM").asset, sales);
 access(swSales, 4, 20, port(ap));
 ok(configureWifiAp(registry, ap.id, {enabled:true, ssids:[{
  id:"nova", name:"NOVA-COM", enabled:true, security:"wpa2-personal", password:"Nova-fictive",
  bands:["5"], clientIsolation:false
 }]}), ap.name);
 ok(registry.setAssetManagementConfig(ap.id, {
  assetId:ap.id, mode:"static", address:"192.168.20.20", prefix:24, gateway:gateway(20), dns:[dns], lease:null
 }), ap.name + " gestion");
 const portable = asset(laptop, "PORT-COM", sales);
 ok(registry.setAssetClientWifi(portable.id, port(portable, "wifi"), {
  ssid:"NOVA-COM", security:"wpa2-personal", password:"Nova-fictive"
 }), portable.name + " Wi-Fi");
 queue("network.wifi.connect", portable, {portId:port(portable, "wifi"), apId:ap.id, ssidId:"nova"});
 dhcp(portable, "wifi");

 const infra = asset(infrastructure, "SRV-INFRA", servers);
 const service = asset(services, "SRV-SERVICES", servers);
 for (const [srv, index, number] of [[infra,3,10],[service,4,11]]) {
  access(core, index, 99, port(srv));
  staticHost(srv, 99, number);
 }
 ok(registry.setAssetDhcpServerConfig(infra.id, {assetId:infra.id, enabled:true, pools:[pool(10),pool(20)]}), "DHCP central");
 ok(registry.setAssetDnsServerConfig(infra.id, {assetId:infra.id, enabled:true, zones:[{
  domain:"nova.test", records:["srv-services","smtp","imap"].map(host => ({name:host + ".nova.test",type:"A",value:"192.168.99.11",ttl:120}))
 }]}), "DNS central");
 for (const name of ["ad-ds","smb","smtp","imap"]) {
  queue("network.setApplicationService", service, {portId:port(service), service:name, enabled:true});
 }

 const sites = [hub];
 for (const [country, city, vlan] of [["Belgique","Namur",101],["Espagne","Bilbao",102],["Irlande","Cork",103]]) {
  const area = place(city, place(country));
  const rack = place("Baie réseau", area);
  const office = place("Bureau", area);
  const label = city.toUpperCase();
  const bridge = city === "Bilbao" ? assign(ok(registry.createBoxComposite("BOX-BILBAO"), city).asset, rack) : null;
  const branch = router("RTR-" + label, rack, "94.81." + (vlan - 100) + ".5", gateway(vlan), 24, bridge);
  branch.networks = [subnet(vlan)];
  sites.push(branch);
  const sw = asset(l2, "SW-" + label, rack);
  const pc = asset(desktop, "PC-" + label, office);
  const print = asset(printer, "IMP-" + label, office);
  addVlan(sw, vlan);
  access(sw, 0, vlan, branch.inside);
  access(sw, 1, vlan, port(pc));
  access(sw, 2, vlan, port(print));
  staticHost(print, vlan, 20, []);
  ok(configureRouterDhcp(registry, branch.host.id, {enabled:true, pools:[{...pool(vlan),portId:branch.inside}]}), label + " DHCP");
  dhcp(pc);
 }
 const hubConfig = registry.getAsset(hub.host.id).routerConfig;
 hubConfig.vpnLanRoutes = {[hub.inside]:{nextHop:"10.0.0.2",networks:hub.networks}};
 ok(registry.setAssetRouterConfig(hub.host.id, hubConfig), "Routes VPN de Lyon");
 const coreRouting = registry.getAsset(core.id).routingConfig;
 coreRouting.vpnUplink = {vlan:90,nextHop:"10.0.0.1",networks:[...sites.slice(1).flatMap(site => site.networks),subnet(200)]};
 ok(registry.setAssetRoutingConfig(core.id, coreRouting), "Routes de retour VPN via le transit");
 const terminate = (local, remote) => ok(upsertSiteVpn(registry, local.host.id, {
  wanPortId:local.outside, lanPortIds:[local.inside], peerAddress:remote.address,
  localNetworks:local.networks, remoteNetworks:remote.networks, enabled:true,
  sharedKey:"nova-recette-" + [local.host.name, remote.host.name].sort().join("/"), metric:1
 }), local.host.name + " VPN " + remote.host.name).config;
 for (const [i, local] of sites.entries()) {
  for (const remote of sites.slice(i + 1)) {
   const left = terminate(local, remote);
   const right = terminate(remote, local);
   ok(upsertSiteVpn(registry, local.host.id, {...left, peerTunnelId:right.id}), local.host.name + " pair VPN");
   ok(upsertSiteVpn(registry, remote.host.id, {...right, peerTunnelId:left.id}), remote.host.name + " pair VPN");
  }
 }

 const home = place("Bureau", place("Rennes", france));
 const box = assign(ok(registry.createBoxComposite("BOX-DOMICILE"), "Box domicile").asset, home);
 internet(box.boxConfig.ports.wanPortId);
 const nomad = asset(desktop, "PORT-NOMADE", home);
 ok(registry.setAssetField(nomad.id, "type_ordinateur", "PC portable"), nomad.name);
 wire(box.boxConfig.ports.lanPortIds[0], port(nomad));
 dhcp(nomad);
 const phone = asset(mobile, "SMARTPHONE-NOMADE", place("Nomade mobile"));
 queue("network.cellular.configure", phone, {portId:port(phone, "cellular"), sim:"5G", active:true});

 const accounts = ["domicile","mobile"].map(username => ({username,password:"nova-vpn-" + username,enabled:true}));
 ok(configureRemoteVpn(registry, hub.host.id, {
  wanPortId:hub.outside, lanPortId:hub.inside, vpnNetwork:"192.168.200.0", vpnPrefix:24,
  transport:{protocol:"udp",port:37114}, accounts, dnsServers:[dns], enabled:true
 }), "VPN nomade Lyon");
 for (const [i, client] of [nomad,phone].entries()) {
  queue("network.vpn.remote.connect", client, {
   routerId:hub.host.id, clientPortId:port(client, i ? "cellular" : copper),
   serverAddress:hub.address, protocol:"udp", port:37114,
   username:accounts[i].username, password:accounts[i].password
  });
 }

 const [sender, recipient] = ["comptabilite","commercial"].map(user => user + "@nova.test");
 const mail = {
  outlook:true,
  servers:[{assetId:service.id, portId:port(service), hostNames:["smtp.nova.test"], scenario:{
   accounts:[sender, recipient].map(email => ({email,type:"imap",settings:{
    incomingHost:"imap.nova.test",incomingPort:"993",incomingSecurity:"ssl",
    incomingUsername:email,incomingPassword:"nova-mail-fictif",
    outgoingHost:"smtp.nova.test",outgoingPort:"587",outgoingSecurity:"starttls",
    outgoingUsername:email,outgoingPassword:"nova-mail-fictif"
   }})), messages:[]
  }}],
  sources:[{assetId:copier.id,portId:port(copier)}],
  smtpConfig:{[copier.id]:{
   email:sender,host:"smtp.nova.test",port:"587",security:"starttls",username:sender,password:"nova-mail-fictif"
  }},
  receivers:[computers[0],computers[2]].map((pc, i) => ({
   assetId:pc.id, portId:port(pc), serverId:service.id, email:[sender,recipient][i]
  }))
 };
 return {scenario:{
  format:"r2d3-assembly-scenario", schemaVersion:1, scenarioId:"reference-v26",
  scenarioVersion:"1.0.0", registry:registry.exportState(), mail, storage:{spaces:[]},
  identity:buildIdentity(computers, service, copier)
 }, commands};
}

export function startReference() {
 const {scenario, commands} = buildReference();
 const assembly = restoreReference(scenario);
 const observations = commands.map((command, i) => {
  const response = assembly.dispatch({commandVersion:1, id:"reference-" + (i + 1), ...command});
  if (response.status !== "applied" || response.result?.success === false) {
   throw new Error(command.type + " " + command.targetId + " — " + (response.message ?? response.result?.message));
  }
  if (["network.dhcp.request","network.cellular.configure"].includes(command.type) && response.result.dhcpStatus !== "lease") {
   throw new Error(command.type + " " + command.targetId + " — bail DHCP absent");
  }
  return {command, result:response.result};
 });
 return {assembly, scenario, observations};
}

export function restoreReference(scenario, savedState) {
 return createAssembly({scenario, savedState, identityModule, resolveSmbCredential:({login, password}) => {
  if (login === "SRV-SERVICES\\recette" && password === "nova-smb-fictif") {
   return {accountId:"account-5", credentialRevision:0};
  }
  return null;
 }});
}
