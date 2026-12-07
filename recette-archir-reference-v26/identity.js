import template from "../recette-archir-v26/vendor/identity-access-v1/cybernet.json" with {type:"json"};

export function buildIdentity(computers, server, copier) {
 const bindings = new Map([
  ["asset-pc01", computers[0]], ["asset-pc02", computers[1]], ["asset-files", server]
 ]);
 const scenario = JSON.parse(JSON.stringify(template, (_, value) => bindings.get(value)?.id ?? value));
 const {state} = scenario;
 Object.assign(state.domain, {dnsName:"nova.test",shortName:"NOVA",controllerAssetIds:[server.id]});
 state.machineMemberships = state.machineMemberships.filter(member => !member.machineId.startsWith("asset-dc"));
 state.files.find(file => file.name === "Budget.txt").content = "Budget fictif Nova Services";
 const local = state.accounts.find(account => account.id === "account-5");
 Object.assign(local, {login:"recette",displayName:"Opérateur SMB de recette"});
 state.shares.find(share => share.id === "share-1").acl.push({
  principalId:local.id,level:"write",inheritable:false
 });
 state.folders.find(folder => folder.id === "folder-2").acl.push({
  principalId:local.id,level:"write",inheritable:true
 });
 const machines = [...bindings.values()].map(asset => ({
  assetId:asset.id, portId:asset.ports[0].id, kind:asset === server ? "server" : "computer"
 }));
 machines.push({assetId:copier.id, portId:copier.ports[0].id, kind:"mfc"});
 return {scenario, machines, servers:{"SRV-SERVICES":server.id}, scanPaths:{
  [copier.id]:[String.raw`\\SRV-SERVICES\Comptabilite`]
 }};
}
