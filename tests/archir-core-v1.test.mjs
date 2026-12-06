import test from "node:test";import assert from "node:assert/strict";import {orderPhysicalGroup,projectSemanticZoom,switchProfileLevel,projectActivePark,projectPhysicalPark,physicalPath,exploreViaSwitches} from "../src/archir-core-v1.js";
test("Projection : groupes, isolés, cordon libre et pont conservés",()=>{const assets=[{id:"a",name:"PC",profileId:"p"},{id:"b",name:"SW",profileId:"p"},{id:"c",name:"Stock",profileId:"p"}];const points=[{portId:"a1",assetId:"a"},{portId:"b1",assetId:"b"},{portId:"p1",infrastructureId:"p"},{portId:"p2",infrastructureId:"p"}];const cables=[{id:"1",ends:[{portId:"a1"},{portId:"p1"}]},{id:"2",ends:[{portId:"p2"},{portId:"b1"}]},{id:"3",ends:[null,null]}];const assembly={getSnapshot:()=>({registry:{profiles:[],places:[]}}),query:q=>({"asset.list":{assets},"infrastructure.list":{panels:[{id:"p",name:"Panneau"}],outlets:[]},"cable.points":{points},"cable.list":{cables}}[q.type])};const m=projectPhysicalPark(assembly);assert.equal(m.nodes.length,4);assert.deepEqual(m.groups.map(g=>g.length).sort(),[1,3]);assert.equal(m.edges[2].ends[0].node,null);});
import {physicalEdgePoints} from "../src/archir-core-v1.js";

import {createAssetRegistry} from "../src/asset-profiles.js";
import {createAssembly} from "../src/assembly-v1.js";
function fixture(){
 const r=createAssetRegistry();
 const must=x=>{assert.equal(x.success,true,x.message);return x;};
 function asset(name,count=1,switching=false){
  const p=must(r.createProfile(name)).profile;
  must(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"P",start:1,count,digits:1}));
  if(switching)must(r.setProfileNetworkCapability(p.id,"ethernet-switching",true));
  return must(r.createAsset(p.id,{name})).asset;
 }
 const a=asset("PC"),b=asset("Serveur"),s=asset("SW1",4,true),t=asset("SW2",4,true),host=asset("PC multi-interface",2),router=asset("Routeur",2);
 const place=must(r.createPlace({name:"Salle technique"})).place;
 const panel=must(r.createPanel({name:"Panneau",placeId:place.id,count:2,start:1})).panel;
 const outlet=must(r.createWallOutlet({name:"Prise",location:"Salle 101"})).outlet;
 const p=(a,i=0)=>a.ports[i].id;
 const wire=(x,y)=>must(r.connectNewCable(x,y,["rj45-male","rj45-male"])).cableId;
 const assembly=()=>createAssembly({scenario:{format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"archir-test",scenarioVersion:"1.0.0",registry:r.exportState()}});
 return {r,a,b,s,t,host,router,panel,outlet,p,wire,assembly,must};
}
test("Archir : switch conceptuel distinct de la continuité stricte",()=>{
 const {a,b,s,p,wire,assembly}=fixture();wire(p(a),p(s));wire(p(s,1),p(b));
 const h=assembly(),before=h.exportState(),x=exploreViaSwitches(h,p(a),p(b));
 assert.equal(x.connected,true);assert.equal(x.segments.filter(z=>z.kind==="switch").length,1);
 assert.equal(physicalPath(h,p(s),p(s,1)).connected,false);assert.equal(physicalPath(h,p(a),p(b)).connected,false);
 assert.deepEqual(h.exportState(),before);
});
test("Archir : deux switchs, prise, panneau, rupture et reprise",()=>{
 const {a,b,s,t,panel,outlet,p,wire,assembly}=fixture();
 const o=outlet.ports[0],q=panel.ports[0];
 wire(p(a),o.front.id);wire(o.back.id,q.back.id);wire(q.front.id,p(s));wire(p(t,1),p(b));
 const h=assembly(),find=()=>exploreViaSwitches(h,p(a),p(b));let x=find();
 assert.equal(x.connected,false);assert.ok(x.fromEnds.some(z=>z.portId===p(s,1)));assert.ok(x.toEnds.some(z=>z.portId===p(t)));
 assert.ok(x.fromReachable.some(z=>z.portId===q.front.id));assert.ok(!x.fromReachable.some(z=>z.portId===p(b)));
 const cmd=(i,type,targetId,params)=>h.dispatch({commandVersion:1,id:String(i),type,targetId,params,expectedRevision:h.getSnapshot().revision});
 const link=cmd(1,"cable.connect","registry",{fromPortId:p(s,1),toPortId:p(t)});assert.equal(link.status,"applied");
 x=find();assert.equal(x.connected,true);assert.equal(x.segments.filter(z=>z.kind==="switch").length,2);
 assert.ok(x.path.some(z=>z.portId===o.back.id));assert.ok(x.path.some(z=>z.portId===q.front.id));
 assert.equal(cmd(2,"cable.detach",link.result.cableId,{end:1}).status,"applied");assert.equal(find().connected,false);
 assert.equal(cmd(3,"cable.attach",link.result.cableId,{end:1,portId:p(t)}).status,"applied");assert.equal(find().connected,true);
});
test("Archir : aucune traversée interne fictive des hôtes ou routeurs",()=>{
 for(const key of ["host","router"]){const f=fixture(),{a,b,p,wire,assembly}=f;wire(p(a),p(f[key]));wire(p(f[key],1),p(b));assert.equal(exploreViaSwitches(assembly(),p(a),p(b)).connected,false);}
});
test("Archir : exploration bornée en présence d'une boucle",()=>{
 const {a,b,s,t,p,wire,assembly}=fixture();wire(p(a),p(s));wire(p(s,1),p(t));wire(p(s,2),p(t,1));wire(p(t,2),p(b));
 const x=exploreViaSwitches(assembly(),p(a),p(b));assert.equal(x.connected,true);assert.equal(new Set(x.fromReachable.map(z=>z.portId)).size,x.fromReachable.length);
});

test("Cartographie synthétique : continuité réelle via prise et panneau, sans cordon libre",()=>{
 const {r,a,s,panel,outlet,p,wire,assembly,must}=fixture();const o=outlet.ports[0],q=panel.ports[0];wire(p(a),o.front.id);wire(o.back.id,q.back.id);wire(q.front.id,p(s));must(r.createCable());const h=assembly();const m=projectActivePark(h);assert.ok(m.nodes.every(n=>n.kind==="asset"));assert.equal(m.edges.length,1);assert.equal(m.edges[0].cableIds.length,3);assert.ok(m.edges[0].ends.some(e=>e.node===a.id));assert.ok(m.edges[0].ends.some(e=>e.node===s.id));
});

test("Marquage switch selon capacités réelles",()=>{for(const [caps,mark] of [[["ethernet-switching"],"0"],[["ethernet-switching","vlan"],"L2"],[["ethernet-switching","vlan","inter-vlan-routing"],"L3"],[["inter-vlan-routing"],null]])assert.equal(switchProfileLevel({networkCapabilities:caps}),mark);assert.equal(switchProfileLevel({boxConfig:{},networkCapabilities:["ethernet-switching"]}),null);});

test("Archir : nuage Internet unique, accès implicites sans transit ni câble fictif",()=>{
 const {r,assembly,must}=fixture();const a=must(r.createBoxComposite("BOX1")).asset,b=must(r.createBoxComposite("BOX2")).asset;
 const h=assembly(),before=h.exportState(),m=projectActivePark(h),cloud=m.nodes.filter(n=>n.kind==="internet");assert.equal(cloud.length,1);
 const links=m.edges.filter(e=>e.kind==="internet");assert.equal(links.length,2);assert.ok(links.every(e=>e.cableIds.length===0&&e.ends[1].node===cloud[0].id));assert.deepEqual(new Set(links.map(e=>e.ends[0].node)),new Set([a.id,b.id]));
 assert.equal(physicalPath(h,a.boxConfig.ports.wanPortId,b.boxConfig.ports.wanPortId).connected,false);assert.equal(exploreViaSwitches(h,a.boxConfig.ports.lanPortIds[0],b.boxConfig.ports.lanPortIds[0]).connected,false);assert.deepEqual(h.exportState(),before);
});

test("Zoom : regroupement explicite des terminaux, puis des composantes locales sans traverser Internet",()=>{
 const f=fixture(),{r,a,b,s,t,p,wire,assembly,must}=f;const box=must(r.createBoxComposite("BOX")).asset;wire(p(a),p(s));wire(p(b),p(s,1));wire(p(s,2),box.boxConfig.ports.lanPortIds[0]);
 const h=assembly(),before=h.exportState(),m=projectActivePark(h),middle=projectSemanticZoom(m,"intermediate"),far=projectSemanticZoom(m,"overview");
 const group=middle.nodes.find(n=>n.kind==="group");assert.deepEqual(new Set(group.members.map(n=>n.id)),new Set([a.id,b.id]));assert.ok(middle.edges.some(e=>e.aggregate&&e.count===2&&e.cableIds.length===0));
 const local=far.nodes.find(n=>n.kind==="group");assert.deepEqual(new Set(local.members.map(n=>n.id)),new Set([a.id,b.id,s.id]));assert.ok(far.nodes.some(n=>n.id===box.id));assert.ok(far.nodes.some(n=>n.kind==="internet"));assert.ok(far.nodes.some(n=>n.id===t.id));assert.equal(projectSemanticZoom(m,"detail"),m);assert.deepEqual(h.exportState(),before);
});

test("Placement physique : évite le masquage d'une liaison Wi-Fi par un switch",()=>{
 const group=["PC","SW","AP","SRV","RTR"],edges=[["PC","SW"],["SW","AP"],["SW","SRV"],["SW","RTR"],["PC","AP"]].map(pair=>({ends:pair.map(node=>({node}))}));
 const order=orderPhysicalGroup(group,edges,3);
 assert.deepEqual([...order].sort(),[...group].sort());
 assert.deepEqual(orderPhysicalGroup(group,edges,3),order);
 const pos=id=>{const i=order.indexOf(id);return [i%3,Math.floor(i/3)];};
 const [a,b]=[pos("PC"),pos("AP")],s=pos("SW");
 assert.ok(!(a[1]===b[1]&&b[1]===s[1]&&s[0]>Math.min(a[0],b[0])&&s[0]<Math.max(a[0],b[0])));
 assert.deepEqual(orderPhysicalGroup(["a","b"],[],2),["a","b"]);
});

test("Cartographie mixte : cuivre passif, LC direct et occupation sans continuité",()=>{
 const {r,a,s,p,panel,outlet,assembly,must,wire}=fixture();
 const aLc=must(r.addExtension(a.id,{type:"ethernet-fibre",prefix:"LC",start:1,count:1})).ports[0];
 const swLc=must(r.addExtension(s.id,{type:"ethernet-fibre",prefix:"LC",start:1,count:1})).ports[0];
 const fibre=must(r.connectNewCable(aLc.id,swLc.id,["lc-plug","lc-plug"])).cableId;
 const [o,q]=[outlet.ports[0],panel.ports[0]];
 const copper=[wire(p(a),o.front.id),wire(o.back.id,q.back.id),wire(q.front.id,p(s))];
 const h=assembly(),initial=h.exportState(),model=projectActivePark(h);
 assert.deepEqual(model.edges.find(e=>e.medium==="cuivre").cableIds,copper);
 assert.deepEqual(model.edges.find(e=>e.medium==="fibre").cableIds,[fibre]);
 assert.equal(physicalPath(h,p(a),aLc.id).connected,false);
 assert.equal(physicalPath(h,aLc.id,swLc.id).connected,true);
 assert.deepEqual(h.exportState(),initial);
 const change=(id,type,params)=>assert.equal(h.dispatch({commandVersion:1,id,type,targetId:copper[2],params}).status,"applied");
 change("cut-mixed","cable.detach",{end:1});
 assert.equal(physicalPath(h,p(a),p(s)).connected,false);
 const broken=projectActivePark(h);
 assert.deepEqual(broken.looseCables.map(c=>c.id),[copper[2]]);
 assert.equal(broken.looseCables[0].ends[0].port,q.front.id);
 assert.equal(broken.edges.find(e=>e.medium==="fibre").id,fibre);
 change("restore-mixed","cable.attach",{end:1,portId:p(s)});
 assert.equal(physicalPath(h,p(a),p(s)).connected,true);
 assert.deepEqual(projectActivePark(h).edges,model.edges);
});

test("Placement dense : préserve une permutation déterministe et rapproche les voisins",()=>{
 const group=Array.from({length:240},(_,i)=>"actif-"+i);
 const links=group.slice(1).map((id,i)=>({ends:[{node:group[i]},{node:id}]}));
 const arranged=orderPhysicalGroup(group,links,12);
 assert.deepEqual(arranged,orderPhysicalGroup(group,links,12));
 assert.deepEqual(new Set(arranged),new Set(group));
 const pos=new Map(arranged.map((id,i)=>[id,i]));
 for(const [i,id] of group.slice(1,-1).entries())assert.ok(Math.abs(pos.get(id)-pos.get(group[i+2]))<=2);
});

test("INT-C04 · détour par les couloirs et concentrateur placé au milieu",()=>{
 const start={x:20,y:20},obstacle={x:270,y:20},end={x:520,y:20};
 const positions=new Map([["a",start],["b",obstacle],["c",end]]);
 assert.deepEqual(physicalEdgePoints(start,end,positions,212,100,38,38),
  [[126,70],[126,139],[501,139],[501,70],[626,70]]);
 const ids=["centre",...Array.from({length:8},(_,i)=>"terminal-"+i)];
 const edges=ids.slice(1).map(node=>({ends:[{node:"centre"},{node}]}));
 assert.equal(orderPhysicalGroup(ids,edges,3)[4],"centre");
});
