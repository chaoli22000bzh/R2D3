import test from "node:test";
import assert from "node:assert/strict";
import {createCloudCore} from "../src/cloud-core-v1.js";
import {createCloudNetworkObserver,createCloudScanClient} from "../src/cloud-scan-client-v1.js";
import {createEngine} from "../src/r2d3-core.js";
const url="https://cloud.cybernet.example";
const accounts=[{id:"julie",login:"jmartin@example.test",password:"demo-julie",label:"Julie Martin",enabled:true,folders:[{id:"scan-j",path:"/Numerisations",files:[]}]},{id:"pierre",login:"pdupont@example.test",password:"demo-pierre",label:"Pierre Dupont",enabled:true,folders:[{id:"scan-p",path:"/Numerisations",files:[]}]}];
const node=(id,address,config={})=>({id,kind:"pc-windows",name:id,ports:[{id:"eth0",type:"rj45"}],config:{ipv4:{interfaceId:"eth0",mode:"static",address,prefix:24},...config},runtime:{}});
function fixture(){
 const objects=[node("mfc","192.168.10.20",{networkOptions:{gateway:null,dns:["192.168.10.53"]}}),node("dns","192.168.10.53",{dnsEnabled:true,dnsZone:{domain:"cybernet.example",records:[{name:"cloud.cybernet.example",type:"A",value:"192.168.10.60"}]}}),node("cloud","192.168.10.60",{applicationServices:{https:true}}),{id:"sw",kind:"ethernet-switch",name:"SW",ports:["0","1","2"].map(id=>({id,type:"rj45"})),config:{},runtime:{}}];
 const network=createEngine({format:"r2d3-scenario",schemaVersion:1,scenarioId:"cloud-scan",scenarioVersion:"1.0.0",capabilities:{network:true},objects,links:["mfc","dns","cloud"].map((id,i)=>({id:"cable-"+id,kind:"ethernet-cable",connected:true,endpoints:[{objectId:id,portId:"eth0"},{objectId:"sw",portId:String(i)}]}))});
 const observe=createCloudNetworkObserver({networkEngine:network,targetId:"cloud"}),cloud=createCloudCore({service:{url,enabled:true},accounts,observe});
 const client=createCloudScanClient({cloudEngine:cloud,sourceId:"mfc"});
 let seq=0;const change=(type,targetId,params)=>assert.equal(network.dispatch({id:"cmd-"+(++seq),commandVersion:1,type,targetId,params}).status,"applied");
 return {network,observe,cloud,client,change};
}
const julie={url,login:accounts[0].login,password:accounts[0].password},pierre={url,login:accounts[1].login,password:accounts[1].password};
test("Cloud scan : réseau réel simulé, isolation des dossiers et restauration sans session",()=>{
 const {cloud,client,observe}=fixture();
 assert.equal(client.authenticate({...julie,password:"bad"}).code,"auth_failed");
 assert.equal(client.authenticate(julie).success,true);
 assert.deepEqual(client.listFolders().folders,[{id:"scan-j",path:"/Numerisations"}]);
 assert.equal(client.deposit({folderId:"scan-p"},"x.pdf").code,"folder_not_found");
 assert.equal(client.deposit({folderId:"scan-j"},"x.pdf").success,true);
 assert.equal(client.deposit({folderId:"scan-j"},"x.pdf").code,"file_exists");
 assert.equal(client.authenticate(pierre).success,true);
 assert.deepEqual(client.listFiles("scan-p").files,[]);
 assert.equal(client.listFiles("scan-j").code,"folder_not_found");
 const saved=cloud.exportState(),restored=createCloudCore({saved,observe});
 const next=createCloudScanClient({cloudEngine:restored,sourceId:"mfc"});
 assert.equal(next.listFolders().code,"session_invalid");
 assert.equal(next.authenticate(julie).success,true);
 assert.deepEqual(next.listFiles("scan-j").files,["x.pdf"]);
 assert.deepEqual(restored.exportState(),saved);
});
test("Cloud scan : DNS, liaison, HTTPS et indisponibilité vérifiés au dépôt",()=>{
 const {cloud,client,change}=fixture();assert.equal(client.authenticate(julie).success,true);
 const deposit=()=>client.deposit({folderId:"scan-j"},"x.pdf");
 change("network.setLinkConnected","cable-dns",{connected:false});assert.equal(deposit().networkCode,"dns_failed");
 change("network.setLinkConnected","cable-dns",{connected:true});
 change("network.setLinkConnected","cable-mfc",{connected:false});assert.equal(deposit().code,"network_unreachable");
 change("network.setLinkConnected","cable-mfc",{connected:true});
 change("network.setApplicationService","cloud",{service:"https",enabled:false});assert.equal(deposit().code,"network_unreachable");
 change("network.setApplicationService","cloud",{service:"https",enabled:true});
 cloud.setServiceEnabled(false);assert.equal(deposit().code,"service_unavailable");cloud.setServiceEnabled(true);
 assert.deepEqual(client.listFiles("scan-j").files,[]);assert.equal(deposit().success,true);
 client.disconnect();assert.equal(deposit().code,"session_invalid");
});
