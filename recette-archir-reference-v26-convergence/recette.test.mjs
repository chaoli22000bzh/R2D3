import assert from "node:assert/strict";
import {test} from "node:test";
import {buildReference, restoreReference, startReference} from "./fixture.js";
import {createAssetRegistry} from "../src/asset-profiles.js";
import {createAssemblyVpn} from "../src/assembly-network-vpn-v1.js";
import {observePublicTransport} from "../src/assembly-internet-transport-v1.js";
import {projectActivePark} from "../src/archir-core-v1.js";
import {projectGeography} from "../src/archir-geography-v1.js";

test("Nova Services · recette native et VPN via le transit", {timeout:180000}, () => {
 const {assembly, scenario, observations} = startReference();
 assert.deepEqual(buildReference().scenario, scenario);
 const query = (type, options = {}) => assembly.query({type,...options});
 const inventory = query("asset.list").assets;
 const asset = name => inventory.find(item => item.name === name);
 const id = name => asset(name).id;
 const port = name => asset(name).ports[0].id;
 const endpoints = (source, target) => ({
  sourceId:id(source), sourcePortId:port(source), targetId:id(target), targetPortId:port(target)
 });
 const ping = (a,b) => query("network.ping",endpoints(a,b));
 assert.equal(inventory.length,30);
 const physical = projectActivePark(assembly);
 assert.equal(physical.nodes.filter(node => node.kind === "internet").length,1);
 assert.ok(physical.edges.every(edge => edge.cableIds.length || ["wifi","cellular"].includes(edge.kind)), JSON.stringify(physical.edges.filter(edge => !edge.cableIds.length)));
 const transit = physical.edges.filter(edge => [id("RTR-LYON"),id("SW-L3-LYON")].every(node => edge.ends.some(end => end.node === node)));
 assert.equal(transit.length,1);
 assert.deepEqual(asset("RTR-LYON").routerConfig.interfaces[asset("RTR-LYON").ports[1].id].address,"10.0.0.1");
 assert.equal(asset("SW-L3-LYON").routingConfig.interfaces["90"].address,"10.0.0.2");
 const geography = projectGeography(assembly);
 const french = geography.zones.find(zone => zone.name === "France");
 const lyon = french.children.find(zone => zone.name === "Lyon");
 assert.equal(lyon.count,14);
 assert.equal(lyon.children.find(zone => zone.name === "Bureau Commercial").assets.find(item => item.name === "CAM-COM").id,id("CAM-COM"));
 assert.equal(french.children.find(zone => zone.name === "Rennes").count,2);
 assert.equal(geography.zones.find(zone => zone.name === "Nomade mobile").count,1);

 const ethernet = query("archir.ethernet");
 assert.ok(ethernet.domains.length >= 5);
 assert.equal(query("network.layer2",endpoints("PC-CPT-01","PC-CPT-02")).success,true);
 assert.equal(query("network.layer2",endpoints("PC-CPT-01","PC-COM-01")).success,false);
 assert.equal(query("network.wifi.association",{targetId:id("PORT-COM"),portId:port("PORT-COM")}).success,true);
 for (const [sw, index, mode] of [["SW-L3-LYON",0,"access"],["SW-L3-LYON",1,"trunk"],
  ["SW-L3-LYON",2,"trunk"],["SW-COMMERCIAL",3,"access"],["SW-COMMERCIAL",4,"access"]]) {
  assert.equal(asset(sw).vlanConfig.ports[asset(sw).ports[index].id].mode,mode);
 }
 assert.deepEqual(observations.filter(o => o.result.dhcpStatus === "lease").map(o => o.result.configuration.address),[
  "192.168.10.100","192.168.10.101","192.168.20.100","192.168.20.101","192.168.20.102",
  "192.168.101.100","192.168.102.100","192.168.103.100","192.168.1.100","92.78.218.129"
 ]);

 const links = query("network.vpn.links").links;
 assert.equal(links.filter(link => link.kind === "site à site").length,6);
 const tunnels = query("network.vpn.tunnels").tunnels;
 const site = tunnels.filter(tunnel => tunnel.kind === "site à site");
 assert.equal(site.length,12);
 assert.ok(site.every(tunnel => tunnel.active && tunnel.peerTunnelId));
 for (const hub of site.filter(tunnel => tunnel.sourceId === id("RTR-LYON"))) {
  assert.deepEqual(hub.localNetworks.map(network => network.network),["192.168.10.0","192.168.20.0","192.168.40.0","192.168.99.0"]);
 }
 assert.deepEqual(tunnels.filter(tunnel => tunnel.kind === "nomade" && tunnel.active).map(tunnel => tunnel.vpnAddress),[
  "192.168.200.10","192.168.200.11"
 ]);
 const registry = createAssetRegistry(assembly.getSnapshot().registry);
 const endpoint = (name, portId = port(name)) => ({assetId:id(name),portId});
 const lyonWan = endpoint("RTR-LYON",asset("RTR-LYON").routerConfig.remoteVpn.wanPortId);
 const pat = observePublicTransport(registry,endpoint("PORT-NOMADE"),lyonWan);
 assert.equal(pat.success,true);
 assert.deepEqual(pat.nat,{internalAddress:"192.168.1.100",externalAddress:"92.66.255.50"});
 const bridge = observePublicTransport(registry,endpoint("RTR-BILBAO"),lyonWan);
 assert.equal(bridge.success,true);
 assert.equal(bridge.mode,"bridge");
 assert.equal(bridge.nat,undefined);
 assert.ok(query("archir.ipv4").edges.length);

 for (const [a,b] of [["PC-CPT-01","CAM-COM"],["PORT-COM","SRV-INFRA"],
  ["PC-NAMUR","PC-BILBAO"],["PC-NAMUR","PC-CORK"],["PC-BILBAO","PC-CORK"]]) {
  assert.equal(ping(a,b).success,true,a + " → " + b);
  assert.equal(ping(b,a).success,true,b + " → " + a);
 }
 for (const [a,b] of [["PC-NAMUR","PC-CPT-01"],["PC-BILBAO","SRV-INFRA"],["PC-CORK","PORT-COM"]]) {
  const forward = ping(a,b), reverse = ping(b,a);
  assert.equal(forward.success,true,JSON.stringify(forward));
  assert.equal(reverse.success,true,JSON.stringify(reverse));
 }
 function resolve(name) {
  return query("network.dns.resolve",{
   targetId:id(name),portId:port(name),name:"srv-services.nova.test",recordType:"A",serverAddress:"192.168.99.10"
  });
 }
 assert.equal(resolve("PC-CPT-01").address,"192.168.99.11");
 for (const name of ["PC-NAMUR","PC-BILBAO","PC-CORK"]) {
  assert.deepEqual(registry.listAssetNetworkInterfaces(id(name))[0].ipv4.dns,["192.168.99.10"]);
  assert.equal(resolve(name).address,"192.168.99.11",name);
 }
 const core = registry.getAsset(id("SW-L3-LYON"));
 const {vpnUplink} = core.routingConfig;
 const simulatedVpn = createAssemblyVpn(registry);
 const from = endpoint("PC-NAMUR"), to = endpoint("PC-CPT-01");
 assert.equal(registry.setAssetRoutingConfig(core.id,{
  ...core.routingConfig, vpnUplink:{...vpnUplink,networks:[]}
 }).success,true);
 assert.equal(simulatedVpn.reach(from,to).code,"vpn_return_down");
 assert.equal(registry.setAssetRoutingConfig(core.id,{
  ...core.routingConfig, accessRules:[{id:"transit-deny",sourceVlan:90,targetVlan:10,action:"deny",enabled:true}]
 }).success,true);
 assert.equal(simulatedVpn.reach(from,to).code,"access_denied");
 assert.equal(simulatedVpn.reach(to,from).success,true);
 for (const name of ["PORT-NOMADE","SMARTPHONE-NOMADE"]) {
  const request = {clientId:id(name),targetId:id("SRV-INFRA"),targetPortId:port("SRV-INFRA")};
  const reached = query("network.vpn.remote.ping",request);
  assert.equal(reached.success,true,JSON.stringify(reached));
  const session = query("network.vpn.remote.status",{clientId:id(name)}).session;
  assert.equal(query("network.ping",{...endpoints("SRV-INFRA",name),targetVpnAddress:session.vpnAddress}).success,true);
  assert.deepEqual(session.dnsServers,["192.168.99.10"]);
  assert.equal(resolve(name).address,"192.168.99.11",name);
 }
 for (const service of ["ad-ds","smb","smtp","imap"]) {
  assert.equal(query("network.applicationReachability",{...endpoints("PC-CPT-01","SRV-SERVICES"),service}).status,"reachable");
 }
 const directory = query("identity.query",{request:{type:"domain.status",sourceMachineId:id("PC-CPT-01")}});
 assert.equal(directory.data.directoryAvailable,true);
 const apply = (type, target, params) => {
  const response = assembly.dispatch({commandVersion:1,id:"test-"+type,targetId:id(target),type,params});
  assert.equal(response.status,"applied",JSON.stringify(response));
  assert.equal(response.result.success,true,JSON.stringify(response));
  return response.result;
 };
 apply("print.submit","MFC-CPT",{
  sourceAssetId:id("PC-CPT-01"),sourcePortId:port("PC-CPT-01"),targetPortId:port("MFC-CPT"),document:"recette.pdf",pages:1
 });
 apply("scan.submit","MFC-CPT",{destination:"smtp",to:"commercial@nova.test",document:"recette.pdf"});
 apply("scan.smb.authenticate","MFC-CPT",{
  server:"SRV-SERVICES", login:String.raw`SRV-SERVICES\recette`, password:"nova-smb-fictif"
 });
 const [path] = query("scan.smb.config",{targetId:id("MFC-CPT")}).paths;
 const smb = assembly.dispatch({commandVersion:1,id:"test-smb-deposit",type:"scan.submit",targetId:id("MFC-CPT"),
  params:{destination:"smb",path,document:"recette-smb.pdf"}});
 assert.equal(smb.result?.success,true,JSON.stringify(smb));
 const saved = assembly.exportState();
 assert.deepEqual(restoreReference(scenario,saved).exportState(),saved);
});
