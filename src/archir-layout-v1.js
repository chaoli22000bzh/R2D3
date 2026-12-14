import {internetAttachments} from "./archir-core-v1.js";
import {branchLayout} from "./archir-branch-layout-v1.js?v=1.0.10";
import {trackLayout} from "./archir-track-layout-v1.js?v=1.0.10";
import {EPS,CLEARANCE,box,bounds,bridgePieces,center,contact,distance,exitsCard,mix,overlaps,segment,
 segmentDistance,throughRectangle} from "./archir-geometry-v1.js?v=1.0.8";

const PADDING=24,ANCHOR_SPACE=11,PORT_MARGIN=12,BRIDGE_RADIUS=7,BRIDGE_RISE=7;
const STRATEGIES=["hierarchical","cloud-top","cloud-center","radial"];
const compare=(a,b)=>a<b?-1:a>b?1:0;
const shelfGap=38;
const CARD_GAP=36;
const REFINEMENT_LIMIT=80,SHORTCUT_LIMIT=120;
const COMPACT_GAP=28;
const axisAligned=([x,y],[u,v])=>Math.abs(x-u)<EPS||Math.abs(y-v)<EPS;


function topology(view){
 const nodes=new Map(view.nodes.map(node=>[node.id,node]));
 const keys=new Map(view.nodes.map(n=>[n.id,JSON.stringify([n.name??n.id,n.place??"",n.profile??""])]));
 const internetCount=view.internetAssetCount??new Set(internetAttachments(view.nodes,view.edges).map(([,peer])=>peer.node)).size;
 const internet=internetCount>=2?view.nodes.find(n=>n.kind==="internet")?.id:null;
 const byNode=(a,b)=>compare(keys.get(a),keys.get(b))||compare(a,b);
 const endOrder=(a,b)=>byNode(a.node,b.node)||compare(a.label??"",b.label??"")||compare(a.port??"",b.port??"");
 const sockets=new Map(view.nodes.map(n=>[n.id,new Map()]));
 for(const {ends:[a,b]} of view.edges)for(const [local,peer] of [[a,b],[b,a]]){
  const name=local.label;
  const previous=sockets.get(local.node).get(peer.node);
  if(name&&(!previous||compare(name,previous)<0))sockets.get(local.node).set(peer.node,name);
 }
 const collator=new Intl.Collator("fr",{numeric:true});
 const bySocket=(parent,a,b)=>collator.compare(sockets.get(parent).get(a)??"",sockets.get(parent).get(b)??"")||byNode(a,b);
 const byEdge=(a,b)=>endOrder(a.ends[0],b.ends[0])||endOrder(a.ends[1],b.ends[1])||compare(a.id,b.id);
 const adjacent=new Map([...nodes.keys()].map(id=>[id,new Set()]));
 const degrees=new Map([...nodes.keys()].map(id=>[id,0]));
 const edges=view.edges.map(edge=>endOrder(...edge.ends)>0?{...edge,ends:[...edge.ends].reverse()}:edge)
  .sort(byEdge);
 for(const {ends:[a,b]} of edges){
  degrees.set(a.node,degrees.get(a.node)+1);degrees.set(b.node,degrees.get(b.node)+1);
  if(a.node!==b.node){adjacent.get(a.node).add(b.node);adjacent.get(b.node).add(a.node);}
 }
 const groups=view.groups.map(group=>[...group].sort(byNode))
  .sort((a,b)=>Number(b.includes(internet))-Number(a.includes(internet))||b.length-a.length||byNode(a[0],b[0]));
 return {nodes,adjacent,degrees,edges,groups,byNode,byEdge,bySocket,internet};
}

function minimumSizes(graph,measure){
 return new Map([...graph.nodes].map(([id,node])=>{
  const label=measure(node.name??id), icon=node.switchLevel!=null?52:32;
  const degree=graph.degrees.get(id);
  return [id,{width:Math.max(node.kind==="network"?80:104,Math.ceil(label+(node.kind==="network"?24:icon+34)),2*PORT_MARGIN+Math.ceil(degree*.65)*ANCHOR_SPACE),
   height:Math.max(52,2*PORT_MARGIN+Math.ceil(degree*.32)*ANCHOR_SPACE)}];
 }));
}

function arrangeSiblings(children,adjacent,byNode){
 const byId=new Map(children.map(child=>[child.id,child]));
 const neighbors=new Map(children.map(({id})=>[id,[...adjacent.get(id)].filter(peer=>byId.has(peer)).sort(byNode)]));
 const result=[],seen=new Set();
 for(const child of children){
  if(seen.has(child.id))continue;
  const component=[child.id],members=new Set(component);
  for(const id of component)for(const peer of neighbors.get(id)){
   if(!members.has(peer)){members.add(peer);component.push(peer);}
  }
  component.sort((a,b)=>neighbors.get(a).length-neighbors.get(b).length||byNode(a,b));
  const pending=[component[0]];
  while(pending.length){
   const id=pending.pop();
   if(seen.has(id))continue;
   seen.add(id);result.push(byId.get(id));
   pending.push(...neighbors.get(id));
  }
 }
 return result;
}

function orderAcrossBranches(root,adjacent){
 const items=[],index=new Map();
 function visit(node){
  const first=items.length;
  items.push(node);
  for(const child of node.children)visit(child);
  index.set(node.id,[first,items.length]);
 }
 visit(root);
 for(const node of items){
  if(node.children.length<2)continue;
  const [left,right]=index.get(node.id);
  const barycenter=child=>{
   const [start,end]=index.get(child.id);
   let count=0,offset=0;
   for(let i=start;i<end;i++)for(const peer of adjacent.get(items[i].id)){
    const pos=index.get(peer)[0];
    if(pos<left||pos>=right){count++;offset+=pos<(left+right)/2?pos-left:pos-right+1;}
   }
   return count?offset/count:0;
  };
  const scores=new Map(node.children.map(child=>[child,barycenter(child)]));
  node.children.sort((a,b)=>scores.get(a)-scores.get(b));
 }
}

function spanningTree(group,graph,strategy,orderMode){
 const {nodes,adjacent,degrees,byNode}=graph;
 const byDegree=(a,b)=>degrees.get(b)-degrees.get(a)||byNode(a,b);
 const cloud=group.find(id=>nodes.get(id).kind==="internet");
 const root=((strategy==="cloud-top"||strategy==="cloud-center")&&cloud)||[...group].sort(byDegree)[0];
 const tree=new Map([[root,{id:root,level:0,children:[]}]]);
 const order=[tree.get(root)];
 for(const parent of order){
  const byPeer=orderMode==="ports"?(a,b)=>degrees.get(b)-degrees.get(a)||graph.bySocket(parent.id,a,b):byDegree;
  for(const id of [...adjacent.get(parent.id)].sort(byPeer)){
   if(tree.has(id))continue;
   const node={id,level:parent.level+1,parent:parent.id,children:[]};
   tree.set(id,node);order.push(node);parent.children.push(node);
  }
 }
 for(const node of order){
  const byPlace=(a,b)=>compare(nodes.get(a).placeId??"",nodes.get(b).placeId??"")||byNode(a,b);
  node.children=arrangeSiblings(node.children,adjacent,orderMode==="places"?byPlace:byNode);
 }
 if(orderMode==="affinity")orderAcrossBranches(order[0],adjacent);
 const arranged=[order[0]];
 for(const node of arranged)arranged.push(...node.children);
 return {root:arranged[0],order:arranged};
}

function hierarchy({root,order},cards,wide){
 const rowHeights=[];
 for(const item of order){
  const card=cards.get(item.id);
  card.width=Math.max(card.width,2*PORT_MARGIN+item.children.length*ANCHOR_SPACE);
  rowHeights[item.level]=Math.max(rowHeights[item.level]??0,card.height);
 }
 for(const item of [...order].reverse()){
  const children=item.children;
  item.span=Math.max(cards.get(item.id).width+shelfGap,children.reduce((sum,child)=>sum+child.span,0));
 }
 if(wide&&root.children.length>1)cards.get(root.id).width=Math.max(cards.get(root.id).width,root.span-shelfGap);
 const tops=[0];
 for(const height of rowHeights)tops.push(tops.at(-1)+height+132);
 root.left=0;
 for(const item of order){
  const r=cards.get(item.id);
  r.x=item.left+(item.span-r.width)/2;
  r.y=tops[item.level]+(rowHeights[item.level]-r.height)/2;
  let left=item.left+(item.span-item.children.reduce((sum,child)=>sum+child.span,0))/2;
  for(const child of item.children){child.left=left;left+=child.span;}
 }
}

function radial({root,order},cards,large,rotation){
 const hub=cards.get(root.id);
 if(large){hub.width*=1.8;hub.height*=1.9;}
 const layers=[];
 for(const item of order){
  const r=cards.get(item.id), spokes=item.children.length;
  r.width=Math.max(r.width,2*PORT_MARGIN+Math.ceil(spokes/2)*ANCHOR_SPACE);
  r.height=Math.max(r.height,2*PORT_MARGIN+Math.ceil(spokes/3)*ANCHOR_SPACE);
  (layers[item.level]??=[]).push(item);
 }
 for(const item of [...order].reverse())item.weight=Math.max(1,item.children.reduce((sum,child)=>sum+child.weight,0));
 root.angle=rotation;root.angleSpan=2*Math.PI;
 for(const item of order){
  let angle=item.angle-item.angleSpan/2;
  for(const child of item.children){
   child.angleSpan=item.angleSpan*child.weight/item.weight;
   child.angle=angle+child.angleSpan/2;
   angle+=child.angleSpan;
  }
 }
 let radius=0,lastHalf=0;
 for(const layer of layers){
  const half=Math.max(...layer.map(item=>Math.hypot(cards.get(item.id).width,cards.get(item.id).height)/2));
  if(layer[0].level){
   const angles=layer.map(item=>item.angle).sort((a,b)=>a-b);
   const gap=angles.reduce((min,a,i)=>Math.min(min,(angles[i+1]??angles[0]+2*Math.PI)-a),Math.PI);
   radius=Math.max(radius+lastHalf+half+48,(half+18)/Math.sin(gap/2));
  }
  for(const item of layer){
   const r=cards.get(item.id);
   r.x=radius*Math.cos(item.angle)-r.width/2;r.y=radius*Math.sin(item.angle)-r.height/2;
  }
  lastHalf=half;
 }
}

function place(graph,sizes,strategy,orderMode,rotation,bar=false){
 const cards=new Map(),parents=new Map(),layered=strategy==="hierarchical"||strategy==="cloud-top";
 let x=PADDING,y=PADDING,bandHeight=0,width=0;
 let maxRow=Math.max(650,Math.sqrt(graph.nodes.size)*170);
 for(const group of graph.groups){
  const component=new Map(group.map(id=>[id,{...sizes.get(id)}]));
  const spanning=spanningTree(group,graph,strategy,orderMode);
  for(const {id,parent} of spanning.order)if(parent)parents.set(id,parent);
  if(layered)hierarchy(spanning,component,strategy==="cloud-top"&&graph.nodes.get(spanning.root.id).kind==="internet");
  else radial(spanning,component,strategy==="cloud-center"&&graph.nodes.get(spanning.root.id).kind==="internet",rotation);
  const rects=[...component.values()];
  const l=Math.min(...rects.map(r=>r.x)),t=Math.min(...rects.map(r=>r.y));
  const w=Math.max(...rects.map(r=>r.x+r.width))-l,h=Math.max(...rects.map(r=>r.y+r.height))-t;
  maxRow=Math.max(maxRow,w+2*PADDING);
  if(x+w+PADDING>maxRow&&x>PADDING){x=PADDING;y+=bandHeight+shelfGap;bandHeight=0;}
  for(const [id,r] of component)cards.set(id,{...r,x:x+r.x-l,y:y+r.y-t});
  x+=w+shelfGap;bandHeight=Math.max(bandHeight,h);width=Math.max(width,x-shelfGap+PADDING);
  if(bar&&group.includes(graph.internet)&&graph.groups.length>1){
   x=PADDING;y+=bandHeight+shelfGap;bandHeight=0;
  }
 }
 if(bar){
  const cloud=cards.get(graph.internet);
  cloud.width=Math.max(cloud.width,width-2*PADDING);
 }
 return {cards,parents,layered,internet:bar?graph.internet:null,width:Math.max(260,width),height:Math.max(150,y+bandHeight+PADDING)};
}

function sidePoint(r,side,value){
 if(side==="top")return [value,r.y];
 if(side==="bottom")return [value,r.y+r.height];
 if(side==="left")return [r.x,value];
 return [r.x+r.width,value];
}

function dock(r,toward){
 const [x,y]=center(r),dx=toward[0]-x,dy=toward[1]-y;
 const factor=Math.max(Math.abs(dx)/(r.width/2),Math.abs(dy)/(r.height/2));
 if(factor<EPS)return [x,r.y];
 const vertical=Math.abs(dx)/(r.width/2)>Math.abs(dy)/(r.height/2);
 const side=vertical?(dx<0?"left":"right"):(dy<0?"top":"bottom");
 return pointOnSide(r,side,vertical?y+dy/factor:x+dx/factor);
}

function pointOnSide(r,side,value){
 const horizontal=side==="top"||side==="bottom";
 const low=horizontal?r.x:r.y, extent=horizontal?r.width:r.height;
 return sidePoint(r,side,Math.max(low+PORT_MARGIN,Math.min(low+extent-PORT_MARGIN,value)));
}

function preferredAnchors(graph,placement,classic){
 const {cards,layered}=placement,bySide=new Map(),anchors=new Map();
 for(const edge of graph.edges){
  const pair=edge.ends.map(({node},i)=>{
   const card=cards.get(node),peer=cards.get(edge.ends[1-i].node);
   if(card===peer)return null;
   const [px,py]=center(peer),[x,y]=center(card);
   const point=dock(card,[px,py]);
   const side=node===placement.internet?"bottom":edge.ends[1-i].node===placement.internet?"top":layered&&Math.abs(py-y)>40?(py<y?"top":"bottom"):
    Math.abs(point[0]-card.x)<EPS?"left":Math.abs(point[0]-card.x-card.width)<EPS?"right":
     Math.abs(point[1]-card.y)<EPS?"top":"bottom";
   const horizontal=side==="top"||side==="bottom";
   const key=JSON.stringify([node,side]);
   if(!bySide.has(key))bySide.set(key,{card,side,horizontal,items:[]});
   const item={target:horizontal?px:py,node,peer:edge.ends[1-i].node,point:null};
   bySide.get(key).items.push(item);
   return item;
  });
  anchors.set(edge.id,pair);
 }
 for(const {card,side,horizontal,items} of bySide.values()){
  items.sort((a,b)=>a.target-b.target);
  const low=(horizontal?card.x:card.y)+PORT_MARGIN;
  const max=(horizontal?card.x+card.width:card.y+card.height)-PORT_MARGIN;
  if(items[0].node===placement.internet)continue;
  if(classic&&!items.every(item=>item.peer===placement.internet)){
   const spacing=Math.min(ANCHOR_SPACE,(max-low)/Math.max(1,items.length-1));
   let next=low;
   for(const [i,item] of items.entries()){
    const value=Math.max(next,Math.min(max-(items.length-i-1)*spacing,item.target));
    item.point=sidePoint(card,side,value);
    next=value+spacing;
   }
   continue;
  }
  const spacing=Math.min(2*ANCHOR_SPACE,(max-low)/Math.max(1,items.length-1));
  const first=(low+max-(items.length-1)*spacing)/2;
  for(const [i,item] of items.entries())item.point=sidePoint(card,side,first+i*spacing);
 }
 if(placement.internet){
  const cloud=cards.get(placement.internet);
  for(const pair of anchors.values()){
   const end=pair.findIndex(item=>item?.node===placement.internet);
   if(end!==-1)pair[end].point=sidePoint(cloud,"bottom",pair[1-end].point[0]);
  }
 }
 return anchors;
}

function routeSegments(points){
 return points.slice(1).map((p,i)=>segment(points[i],p));
}

function measureCandidate(points,context,maxCrossings){
 const {rectangles,anchors,occupied,edge}=context;
 const [a,b]=edge.ends.map(p=>p.node);
 const [first,last]=[points[0],points.at(-1)];
 if([first,last].some((point,i)=>(anchors.get(i?b:a)??[]).some(other=>distance(point,other)<ANCHOR_SPACE-EPS)))return null;
 if(a===b&&distance(first,last)<ANCHOR_SPACE-EPS)return null;
 const segments=routeSegments(points);
 if(!exitsCard(first,points[1],rectangles.get(a))||!exitsCard(last,points.at(-2),rectangles.get(b)))return null;
 let crossings=0,length=0;
 for(const [i,line] of segments.entries()){
  if(line.length<2)return null;
  length+=line.length;
  for(const [node,rect] of rectangles){
   if((i===0&&node===a)||(i===segments.length-1&&node===b))continue;
   if(throughRectangle(line,box(rect,CLEARANCE)))return null;
  }
  for(const other of occupied){
   const intersection=contact(line,other);
   if(!intersection)continue;
   if(intersection.type!=="cross"||++crossings>maxCrossings)return null;
   const {t,s}=intersection;
   if(Math.min(t*line.length,(1-t)*line.length,s*other.length,(1-s)*other.length)<BRIDGE_RADIUS+1)return null;
  }
 }
 return {edge,points,segments,crossings,length,
  diagonal:Number(points.length===2&&!axisAligned(first,last))};
}

function directCandidates(a,b,pair,classic){
 const A=center(a),B=center(b);
 const options=[];
 if(pair?.every(Boolean))options.push(pair.map(anchor=>anchor.point));
 const delta=distance(A,B),offset=delta<EPS?[0,1]:[(A[1]-B[1])/delta,(B[0]-A[0])/delta];
 for(const k of [0,13,-13,26,-26,39,-39,52,-52]){
  const shifted=([x,y])=>[x+offset[0]*k,y+offset[1]*k];
  options.push([dock(a,shifted(B)),dock(b,shifted(A))]);
 }
 for(const side of ["top","bottom","left","right"]){
  const axis=side==="top"||side==="bottom"?0:1;
  const peer={top:"bottom",bottom:"top",left:"right",right:"left"}[side];
  const [offsetA,offsetB]=[axis===0?a.x:a.y,axis===0?b.x:b.y];
  const lo=Math.max(offsetA,offsetB)+PORT_MARGIN;
  const hi=Math.min(offsetA+(axis===0?a.width:a.height),offsetB+(axis===0?b.width:b.height))-PORT_MARGIN;
  if(lo>hi)continue;
  for(const value of classic?[]:[A[axis],B[axis]])if(value>=lo&&value<=hi)
   options.push([sidePoint(a,side,value),sidePoint(b,peer,value)]);
  for(const t of [.5,.25,.75,0,1]){
   const value=lo+(hi-lo)*t;
   options.push([sidePoint(a,side,value),sidePoint(b,peer,value)]);
  }
 }
 return options;
}

function availableDocks(r,target,used=[]){
 const options=[];
 for(const side of ["top","bottom","left","right"]){
  const horizontal=side==="top"||side==="bottom",low=(horizontal?r.x:r.y)+PORT_MARGIN;
  const length=(horizontal?r.width:r.height)-2*PORT_MARGIN;
  const count=Math.floor(length/ANCHOR_SPACE)+1;
  for(let i=0;i<count;i++){
   const point=sidePoint(r,side,low+length*i/Math.max(1,count-1));
   if(exitsCard(point,target,r)&&used.every(other=>distance(point,other)>=ANCHOR_SPACE-EPS))options.push(point);
  }
 }
 return options.sort((a,b)=>distance(a,target)-distance(b,target));
}

function routedDetour(context,a,b,lookAt,tryPoints){
 const {anchors,edge}=context;
 const [A,B]=[center(a),center(b)];
 const ad=availableDocks(a,lookAt,anchors.get(edge.ends[0].node));
 const bd=availableDocks(b,lookAt,anchors.get(edge.ends[1].node));
 const d=24;
 for(const p of ad.slice(0,4))for(const q of bd.slice(0,4)){
  tryPoints([p,lookAt,q]);
  const dx=Math.abs(p[0]-A[0])-a.width/2,dy=Math.abs(q[0]-B[0])-b.width/2;
  const forward=(point,c,horizontal)=>horizontal?[point[0]+Math.sign(point[0]-c[0])*d,point[1]]:
   [point[0],point[1]+Math.sign(point[1]-c[1])*d];
  const lead=forward(p,A,Math.abs(dx)<EPS),tail=forward(q,B,Math.abs(dy)<EPS);
  tryPoints([p,lead,lookAt,tail,q]);
 }
}

function searchRoute(context,preferred,maxBends=2,classic=false){
 const {rectangles,edge}=context;
 const [a,b]=edge.ends.map(e=>rectangles.get(e.node));
 if(a===b)return null;
 let best=null;
 function tryPoints(points){
  const candidate=measureCandidate(points,context,best?.crossings??Infinity);
  if(!candidate)return;
  if(classic)candidate.diagonal=0;
  candidate.anchorOffset=!classic&&preferred?.every(Boolean)?distance(points[0],preferred[0].point)+distance(points.at(-1),preferred[1].point):0;
  if(!best||routeOrder(candidate,best)<0)best=candidate;
 }
 const [A,B]=[center(a),center(b)];
 const direct=directCandidates(a,b,preferred,classic);
 for(const points of direct)tryPoints(points);
 if(best?.crossings===0||maxBends===0)return best;
 const [ax,ay]=A,[bx,by]=B;
 const nearby=[...rectangles.values()].filter(r=>r!==a&&r!==b&&overlaps(bounds(A,B),box(r),48));
 const detours=[[ax,by],[bx,ay],[ax,(ay+by)/2],[bx,(ay+by)/2]];
 const offset=22;
 for(const r of nearby){
  const [l,t,right,bottom]=box(r,offset);
  detours.push([l,t],[l,bottom],[right,t],[right,bottom]);
 }
 for(const point of detours)tryPoints([dock(a,point),point,dock(b,point)]);
 if(best?.crossings===0||maxBends<2)return best;
 const window=nearby.reduce(([l,t,r,d],card)=>[Math.min(l,card.x-offset),Math.min(t,card.y-offset),
  Math.max(r,card.x+card.width+offset),Math.max(d,card.y+card.height+offset)],
  [Math.min(ax,bx)-offset,Math.min(ay,by)-offset,Math.max(ax,bx)+offset,Math.max(ay,by)+offset]);
 for(const x of [window[0],window[2],ax,bx]){
  for(const shift of [0,-15,15,-32,32]){
   const p=[x,ay+shift],q=[x,by+shift];
   tryPoints([dock(a,p),p,q,dock(b,q)]);
  }
 }
 for(const y of [window[1],window[3],ay,by]){
  for(const shift of [0,-15,15,-32,32]){
   const p=[ax+shift,y],q=[bx+shift,y];
   tryPoints([dock(a,p),p,q,dock(b,q)]);
  }
 }
 if(!best&&maxBends>=2){
  const [l,t,r,d]=window;
  for(const [x,y] of [[l,t],[l,d],[r,t],[r,d],[(l+r)/2,t],[(l+r)/2,d],[l,(t+d)/2],[r,(t+d)/2]]){
   routedDetour(context,a,b,[x,y],tryPoints);
  }
 }
 return best;
}

function routeOrder(a,b){
 return a.crossings-b.crossings||a.points.length-b.points.length||
  (a.diagonal??0)-(b.diagonal??0)||(a.anchorOffset??0)-(b.anchorOffset??0)||a.length-b.length;
}

function collectAnchors(links){
 const anchors=new Map();
 for(const {edge,points} of links){
  for(const [i,{node}] of edge.ends.entries()){
   if(!anchors.has(node))anchors.set(node,[]);
   anchors.get(node).push(i?points.at(-1):points[0]);
  }
 }
 return anchors;
}

function naturalLinks(graph,placement,{classic=false}={}){
 const {cards,parents}=placement;
 const preferred=preferredAnchors(graph,placement,classic);
 const treeEdge=({ends:[a,b]})=>parents.get(a.node)===b.node||parents.get(b.node)===a.node;
 const score=({ends:[a,b]})=>distance(center(cards.get(a.node)),center(cards.get(b.node)));
 const internetEdge=edge=>edge.ends.some(end=>end.node===placement.internet);
 const edges=[...graph.edges].sort((a,b)=>Number(internetEdge(b))-Number(internetEdge(a))||Number(treeEdge(b))-Number(treeEdge(a))||score(a)-score(b)||graph.byEdge(a,b));
 const links=[],occupied=[],anchors=new Map();
 for(const edge of edges){
  const context={rectangles:cards,edge,occupied,anchors};
  const proposed=preferred.get(edge.id),points=proposed?.every(Boolean)?proposed.map(anchor=>anchor.point):null;
  const treeRoute=placement.layered&&treeEdge(edge)&&points?measureCandidate(points,context,0):null;
  const route=(classic||internetEdge(edge)?treeRoute:null)??searchRoute(context,proposed,2,classic);
  if(!route)return null;
  occupied.push(...route.segments);
  links.push(route);
  for(const [node,points] of collectAnchors([route])){
   if(!anchors.has(node))anchors.set(node,[]);
   anchors.get(node).push(...points);
  }
 }
 return links.sort((a,b)=>graph.byEdge(a.edge,b.edge));
}

function crossingsFor(links){
 const all=links.flatMap(link=>link.segments.map(line=>({link,line})));
 const hits=[];
 for(const [i,a] of all.entries()){
  for(let j=0;j<i;j++){
   const b=all[j];
   if(a.link===b.link)continue;
   const hit=contact(a.line,b.line);
   if(!hit)continue;
   if(hit.type!=="cross")return null;
   hits.push({a:a.line,b:b.line,t:hit.t,s:hit.s});
  }
 }
 return {all,hits};
}

function bridgeAt(line,t,side){
 const ratio=BRIDGE_RADIUS/line.length;
 const start=mix(line.start,line.end,t-ratio),end=mix(line.start,line.end,t+ratio);
 const middle=mix(line.start,line.end,t),dx=line.end[0]-line.start[0],dy=line.end[1]-line.start[1];
 const control=[middle[0]-side*dy/line.length*2*BRIDGE_RISE,middle[1]+side*dx/line.length*2*BRIDGE_RISE];
 return {t,start,control,end,pieces:bridgePieces(start,control,end)};
}

function decorate(layout){
 for(const link of layout.links){
  link.segments=routeSegments(link.points);
 }
 const crossingData=crossingsFor(layout.links);
 if(!crossingData)return null;
 const {all,hits}=crossingData,drawnBridges=[];
 const rectangles=[...layout.cards.values()].map(r=>box(r,CLEARANCE));
 const intervalFree=(line,from,to)=>from>EPS&&to<1-EPS&&
  [...line.bridges,...line.gaps].every(item=>item.to+EPS<from||item.from-EPS>to);
 const reserve=(line,t,under,s)=>{
  const radius=BRIDGE_RADIUS/line.length,from=t-radius,to=t+radius;
  if(!intervalFree(line,from,to))return false;
  const sign=line.start[0]<line.end[0]||line.start[0]===line.end[0]&&line.start[1]<line.end[1]?1:-1;
  for(const side of [sign,-sign]){
   const arc=bridgeAt(line,t,side);
   const closest=arc.pieces.map(piece=>contact(piece,under)).filter(hit=>hit?.type==="cross");
   // A symmetric arc may cross at the joint of its two middle chords.
   const touch=arc.pieces.find(piece=>contact(piece,under)?.type==="touch");
   const u=closest[0]?.s??(touch?(distance(under.start,touch.end)+distance(under.start,touch.start))/
    (2*under.length):s);
   const gapSize=7/under.length;
   const gap={from:u-gapSize,to:u+gapSize};
   if(!intervalFree(under,gap.from,gap.to))continue;
   const left=segment(under.start,mix(under.start,under.end,gap.from));
   const right=segment(mix(under.start,under.end,gap.to),under.end);
   const region=[
    Math.min(arc.start[0],arc.end[0],arc.control[0]),Math.min(arc.start[1],arc.end[1],arc.control[1]),
    Math.max(arc.start[0],arc.end[0],arc.control[0]),Math.max(arc.start[1],arc.end[1],arc.control[1]),
   ];
   if(rectangles.some(rect=>overlaps(region,rect)&&arc.pieces.some(piece=>throughRectangle(piece,rect))))continue;
   const tooClose=other=>overlaps(region,other.bounds,4)&&arc.pieces.some(piece=>
    overlaps(piece.bounds,other.bounds,4)&&segmentDistance(piece,other)<4);
   if(tooClose(left)||tooClose(right)||all.some(({line:other})=>other!==line&&other!==under&&tooClose(other)))continue;
   if(drawnBridges.some(other=>overlaps(region,other.region,4)&&other.pieces.some(tooClose)))continue;
   line.bridges.push({...arc,from,to});
   under.gaps.push({...gap,start:left.end,end:right.start});
   drawnBridges.push({region,pieces:arc.pieces});
   return true;
  }
  return false;
 };
 for(const {a,b,t,s} of hits){
  const aFirst=Math.abs(a.start[0]-a.end[0])<Math.abs(b.start[0]-b.end[0]);
  if(!(aFirst?reserve(a,t,b,s)||reserve(b,s,a,t):reserve(b,s,a,t)||reserve(a,t,b,s)))return null;
 }
 for(const link of layout.links)link.path=drawPath(link);
 return {...layout,crossings:hits.length};
}

function drawPath(link){
 const commands=["M "+link.points[0].join(" ")];
 for(const line of link.segments){
  const crossings=[...line.bridges,...line.gaps].sort((a,b)=>a.from-b.from);
  for(const item of crossings){
   commands.push("L "+item.start.join(" "),item.control
    ?"Q "+item.control.join(" ")+" "+item.end.join(" "):"M "+item.end.join(" "));
  }
  commands.push("L "+line.end.join(" "));
 }
 return commands.join(" ");
}

function orientLayout(layout,inputs){
 const reverseCrossing=item=>({...item,start:item.end,end:item.start,from:1-item.to,to:1-item.from});
 const links=layout.links.map(link=>{
  const edge=inputs.get(link.edge.id);
  if(edge===link.edge)return link;
  const points=[...link.points].reverse();
  const segments=[...link.segments].reverse().map(line=>({...segment(line.end,line.start),
   bridges:line.bridges.map(reverseCrossing),gaps:line.gaps.map(reverseCrossing)}));
  const oriented={...link,edge,points,segments};
  return {...oriented,path:drawPath(oriented)};
 });
 return {...layout,links};
}

function totalCost(layout){
 const length=layout.links.reduce((sum,link)=>sum+link.segments.reduce((s,line)=>s+line.length,0),0);
 const bends=layout.links.reduce((sum,link)=>sum+link.points.length-2,0);
 const aligned=layout.links.filter(({points})=>points.length===2&&axisAligned(...points)).length;
  // Compare area and length together, giving aligned straight routes a modest
 // preference without rewarding a long canvas merely for one extra alignment.
 const area=layout.width*layout.height;
 return [layout.crossings,bends,length+area/1000-24*aligned,area];
}

function fitCanvas(layout){
 const nodes=[...layout.cards.values()];
 const points=layout.links.flatMap(link=>link.points);
 const minX=Math.min(PADDING,...nodes.map(r=>r.x),...points.map(p=>p[0]-BRIDGE_RISE));
 const minY=Math.min(PADDING,...nodes.map(r=>r.y),...points.map(p=>p[1]-BRIDGE_RISE));
 const dx=PADDING-minX,dy=PADDING-minY;
 if(dx||dy){
  for(const rect of nodes){rect.x+=dx;rect.y+=dy;}
  for(const p of points){p[0]+=dx;p[1]+=dy;}
 }
 const maxX=Math.max(...nodes.map(r=>r.x+r.width),...points.map(p=>p[0]+BRIDGE_RISE));
 const maxY=Math.max(...nodes.map(r=>r.y+r.height),...points.map(p=>p[1]+BRIDGE_RISE));
 layout.width=Math.max(260,Math.ceil(maxX+PADDING));
 layout.height=Math.max(150,Math.ceil(maxY+PADDING));
 return layout;
}

// Each pair needs clearance on at least one axis. Keep the card dimensions and
// contract only the distance between their centers. Routes are then recomputed.
function compactPlacement(placement){
 const rectangles=[...placement.cards.values()];
 let scale=0;
 for(const [i,a] of rectangles.entries()){
  const [x,y]=center(a);
  for(let j=i+1;j<rectangles.length;j++){
   const b=rectangles[j],[u,v]=center(b);
   const horizontal=((a.width+b.width)/2+CARD_GAP)/Math.abs(x-u);
   if(placement.layered&&horizontal<=1)continue;
   const vertical=((a.height+b.height)/2+CARD_GAP)/Math.abs(y-v);
   scale=Math.max(scale,placement.layered?vertical:Math.min(horizontal,vertical));
  }
 }
 if(scale>=.95)return null;
 const xScale=placement.layered?1:scale;
 // Leave some room above the geometric minimum for cable approaches.
 const yScale=placement.layered?(1+scale)/2:scale;
 return {...placement,cards:new Map([...placement.cards].map(([id,r])=>{
  const [x,y]=center(r);
  return [id,{...r,x:PADDING+(x-PADDING)*xScale-r.width/2,y:PADDING+(y-PADDING)*yScale-r.height/2}];
 }))};
}

// Fold unused space independently on both axes. Preserve card dimensions,
// ordering and separation where cards share a row or column.
function tightenPlacement(layout,xFactor,yFactor){
 const cards=new Map([...layout.cards].map(([id,r])=>[id,{...r}]));
 for(const [axis,extent,other,depth,factor] of [
  ["x","width","y","height",xFactor],["y","height","x","width",yFactor],
 ]){
  const ordered=[...cards.values()].sort((a,b)=>a[axis]-b[axis]);
  const start=ordered[0]?.[axis]??PADDING;
  const placed=[];
  for(const card of ordered){
   const original=card[axis];
   let next=start+(original-start)*factor;
   for(const [previous,position] of placed){
    if(card[other]>=previous[other]+previous[depth]+COMPACT_GAP||
     previous[other]>=card[other]+card[depth]+COMPACT_GAP)continue;
    const clearance=Math.min(COMPACT_GAP,original-position-previous[extent]);
    next=Math.max(next,previous[axis]+previous[extent]+clearance);
   }
   placed.push([card,original]);
   card[axis]=next;
  }
 }
 return {...layout,cards};
}

function compareCosts(a,b){
 for(const [i,value] of a.entries())if(value!==b[i])return value-b[i];
 return 0;
}

function refinementCost(layout){
 const length=layout.links.reduce((sum,link)=>sum+link.segments.reduce((s,line)=>s+line.length,0),0);
 const bends=layout.links.reduce((sum,link)=>sum+link.points.length-2,0);
 const diagonal=layout.links.reduce((sum,{points})=>points.length!==2||axisAligned(...points)?sum:
  sum+40+Math.min(Math.abs(points[1][0]-points[0][0]),Math.abs(points[1][1]-points[0][1]))*.25,0);
 return {rank:[layout.crossings,bends,length+layout.width*layout.height/750+diagonal],length};
}

function compactChoice(baseline,variants){
 const reference=refinementCost(baseline);
 let best=baseline,bestCost=reference,referenceAvoidable;
 for(const candidate of variants){
  if(!candidate||candidate.crossings>baseline.crossings||
   candidate.width>baseline.width||candidate.height>baseline.height)continue;
  const cost=refinementCost(candidate);
  if(cost.rank[1]>reference.rank[1]||cost.length>reference.length+EPS||
   compareCosts(cost.rank,bestCost.rank)>=0)continue;
  if(cost.rank[1]){
   referenceAvoidable??=countAvoidableBends(baseline);
   if(countAvoidableBends(candidate)>referenceAvoidable)continue;
  }
  best=candidate;bestCost=cost;
 }
 return best;
}

function* placementVariants(graph,candidates){
 // Bound extra routing work to one representative per placement family.
 const families=new Set();
 for(const placement of candidates){
  if(families.has(placement.strategy))continue;
  families.add(placement.strategy);
  for(const [xFactor,yFactor] of [[.58,.58],[.60,.64],[.64,.64],[.83,.83]])for(const classic of [false,true]){
   const position=tightenPlacement(placement,xFactor,yFactor);
   const links=naturalLinks(graph,position,{classic});
   if(links)yield decorate(fitCanvas({...position,links}));
  }
 }
}

function* trackVariants(sketch){
 for(const spacing of [32,34]){
  const candidate=decorate(fitCanvas({...sketch.create(spacing),strategy:sketch.strategy}));
  if(candidate)yield improveTracks(candidate);
 }
}

function improveTracks(layout){
 // Keep a valid sketch throughout. Each shortcut competes with the existing
 // route while every other line retains its relative position and anchors.
 let current=layout;
 for(const original of layout.links){
  if(original.points.length===2||current.links.length>SHORTCUT_LIMIT)continue;
  const others=current.links.filter(link=>link.edge.id!==original.edge.id);
  const occupied=others.flatMap(link=>link.segments);
  const context={rectangles:current.cards,edge:original.edge,occupied,anchors:collectAnchors(others)};
  const route=searchRoute(context,null,1,true);
  if(!route||route.points.some(([x,y])=>x<BRIDGE_RISE||y<BRIDGE_RISE||
   x>current.width-BRIDGE_RISE||y>current.height-BRIDGE_RISE))continue;
  const old=measureCandidate(original.points,context,Infinity);
  if(old&&routeOrder(route,old)>=0)continue;
  const links=current.links.map(link=>({edge:link.edge,points:link===original||
   link.edge.id===original.edge.id?route.points:link.points}));
  const next=decorate({...current,links});
  if(next)current=next;
 }
 return current;
}

function orthogonalCost(layout){
 const rows=[],columns=[];
 let length=0,bends=0;
 for(const link of layout.links){
  bends+=link.points.length-2;
  for(const s of routeSegments(link.points)){
   const vertical=s.start[0]===s.end[0];
   (vertical?columns:rows).push(s.bounds);
   length+=s.length;
  }
 }
 let count=0;
 for(const [x,top,,bottom] of columns)for(const [left,y,right] of rows){
  if(x>left&&x<right&&y>top&&y<bottom)count++;
 }
 return {count,bends,length};
}

export function layoutPhysicalPark(view,{strategy="auto",measure=name=>[...name].length*9,spacious=false}={}){
 const graph=topology(view),sizes=minimumSizes(graph,measure),candidates=[];
 const inputs=new Map(view.edges.map(edge=>[edge.id,edge]));
 const refine=graph.edges.length<=REFINEMENT_LIMIT;
 if(graph.internet&&["auto","cloud-top"].includes(strategy)){
  // Un tracé valide peut encore présenter des croisements évitables.
  // Chercher parmi les ordres existants avant de retenir un tracé non optimal.
  let bestNatural=null;
  for(const mode of ["places","ports","affinity","name"]){
   const position=place(graph,sizes,"cloud-top",mode,0,true);
   for(const classic of (refine?[false,true]:[false])){
    const links=naturalLinks(graph,position,{classic});
    if(!links)continue;
    const candidate=decorate(fitCanvas({...position,links,strategy:"cloud-top",internetBar:graph.internet}));
    if(!candidate)continue;
    if(candidate.crossings===0&&candidate.links.every(link=>link.points.length===2))
     return orientLayout(candidate,inputs);
    if(!bestNatural||compareCosts(totalCost(candidate),totalCost(bestNatural))<0)bestNatural=candidate;
   }
  }
  if(bestNatural)return orientLayout(bestNatural,inputs);
  const stableView={...view,edges:graph.edges,groups:graph.groups,byNode:graph.byNode,byEdge:graph.byEdge,internetBar:graph.internet};
  for(const spacing of [32,44,52]){
   const drawing=trackLayout(stableView,sizes,"wide",spacing);
   const candidate=decorate({...drawing,strategy:"tracks",internetBar:graph.internet});
   if(candidate)return orientLayout(candidate,inputs);
  }
  const fallback=layoutPhysicalPark(view,{strategy:"radial",measure});
  return {...fallback,internetPlacementWarning:true};
 }
 for(const name of STRATEGIES){
  if(strategy!=="auto"&&strategy!==name)continue;
  const layered=name==="hierarchical"||name==="cloud-top";
  const arrangements=layered?[["name",0],["affinity",0]]:[["name",-Math.PI/2]];
  if(layered&&view.nodes.some(n=>n.placeId))arrangements.push(["places",0]);
  if(refine)arrangements.push(...(layered?[["ports",0]]:[["ports",-Math.PI/2],["ports",0],["affinity",-Math.PI/2]]));
  for(const [orderMode,rotation] of arrangements){
   const placed=place(graph,sizes,name,orderMode,rotation);
   if(spacious){for(const r of placed.cards.values()){r.x*=1.45;r.y*=1.65;}}
   const compact=refine&&!spacious?compactPlacement(placed):null;
   const routings=refine?[[placed,true],[placed,false]]:[[placed,true]];
   if(compact)routings.push([compact,false],[compact,true]);
   for(const [position,classic] of routings){
    const cards=new Map([...position.cards].map(([id,r])=>[id,{...r}]));
    const links=naturalLinks(graph,{...position,cards},{classic});
    if(!links)continue;
    const candidate=decorate(fitCanvas({...position,cards,links,strategy:name}));
    if(candidate)candidates.push(candidate);
   }
  }
 }
 if(candidates.length){
  const costs=new Map(candidates.map(candidate=>[candidate,totalCost(candidate)]));
  candidates.sort((a,b)=>compareCosts(costs.get(a),costs.get(b)));
  const best=refine&&strategy==="auto"&&!spacious?compactChoice(candidates[0],placementVariants(graph,candidates)):candidates[0];
  return orientLayout(best,inputs);
 }
 const modes=strategy==="auto"?["nearest","depth","bandwidth","wide","flat"]:["nearest"];
 const sketches=modes.flatMap(mode=>{
  const stableView={...view,edges:graph.edges,groups:graph.groups,byNode:graph.byNode,byEdge:graph.byEdge};
  const create=(spacing)=>trackLayout(stableView,sizes,mode,spacing);
  const branch=(spacing)=>branchLayout(stableView,graph,sizes,mode,spacing);
  const drawing=create(36),cluster=strategy==="auto"?branch(36):null;
  const options=[{drawing,create,strategy:"tracks",score:orthogonalCost(drawing)}];
  if(cluster)options.push({drawing:cluster,create:branch,strategy:"branches",
   score:orthogonalCost({...cluster,links:cluster.backbone})});
  return options;
 });
 sketches.sort((a,b)=>a.score.count-b.score.count||a.score.bends-b.score.bends||a.score.length-b.score.length);
 for(const sketch of sketches){
  const render=drawing=>decorate({...drawing,strategy:sketch.strategy});
  const fallback=render(sketch.drawing)??render(sketch.create(44));
  if(!fallback)continue;
  if(strategy!=="auto")return orientLayout({...fallback,requestedStrategy:strategy},inputs);
  const baseline=improveTracks(fallback);
  const best=graph.edges.length<=SHORTCUT_LIMIT?compactChoice(baseline,trackVariants(sketch)):baseline;
  return orientLayout(best,inputs);
 }
 return {...sketches[0].drawing,links:[],unrouted:graph.edges,strategy:"unrouted"};
}

export function countAvoidableBends(layout,{checkBridges=true}={}){
 let count=0;
 for(const link of layout.links){
  if(link.points.length===2)continue;
  const others=layout.links.filter(other=>other!==link);
  const occupied=others.flatMap(other=>other.segments??routeSegments(other.points));
  const context={rectangles:layout.cards,edge:link.edge,occupied,anchors:collectAnchors(others)};
  const candidate=searchRoute(context,null,Math.min(1,link.points.length-3));
  if(!candidate||candidate.points.length>=link.points.length)continue;
  const crossings=(link.segments??routeSegments(link.points)).reduce((sum,line)=>sum+occupied.filter(other=>contact(line,other)?.type==="cross").length,0);
  if(candidate.crossings>crossings)continue;
  const links=layout.links.map(other=>({edge:other.edge,points:other===link?candidate.points:other.points}));
  if(!checkBridges||decorate({...layout,links}))count++;
 }
 return count;
}
