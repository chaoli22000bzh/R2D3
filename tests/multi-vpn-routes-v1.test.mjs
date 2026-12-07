import test from "node:test";
import assert from "node:assert/strict";
import {selectVpnPath} from "../src/assembly-network-vpn-routes-v1.js";
const a={network:"192.168.10.0",prefix:24},c={network:"192.168.30.0",prefix:24};
const edge=(from,to,id,metric,localNetworks=[a],remoteNetworks=[c])=>({from,to,tunnelId:id,peerTunnelId:id,metric,localNetworks,remoteNetworks});
test("MULTI-VPN V02 : métriques, alternative, retour au direct et absence de boucle",()=>{
 const ab=edge("A","B","ab",1),bc=edge("B","C","bc",1),ac=edge("A","C","ac",1),ba=edge("B","A","ba",1);
 const choose=edges=>selectVpnPath(edges,"A","C","192.168.10.10","192.168.30.10");
 assert.deepEqual(choose([bc,ba,ab,ac]).path.map(x=>x.tunnelId),["ac"]);
 assert.deepEqual(choose([bc,ba,ab]).path.map(x=>x.tunnelId),["ab","bc"]);
 assert.deepEqual(choose([ac,ba,bc,ab]).path.map(x=>x.tunnelId),["ac"]);
 assert.deepEqual(choose([bc,ab,{...ac,metric:9}]).path.map(x=>x.tunnelId),["ab","bc"]);
 assert.equal(choose([ab,ba]).success,false);
 assert.equal(choose([ab,{...bc,remoteNetworks:[a]}]).success,false);
});
