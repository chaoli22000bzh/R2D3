import {trackLayout} from "./archir-track-layout-v1.js?v=1.0.6";

const GAP=46,ANCHOR_SPACE=12,PADDING=14;
const heightOf=items=>Math.max(0,items.reduce((height,item)=>height+item.size.height+GAP,0)-GAP);

export function branchLayout(view,graph,dimensions,mode,spacing){
 const leaves=new Map(),hubs=new Map();
 for(const edge of graph.edges){
  const [a,b]=edge.ends.map(end=>end.node);
  const leaf=graph.degrees.get(a)===1?a:b;
  const hub=leaf===a?b:a;
  if(graph.degrees.get(leaf)!==1||graph.degrees.get(hub)<2)continue;
  leaves.set(leaf,hub);
  if(!hubs.has(hub))hubs.set(hub,[]);
  hubs.get(hub).push({id:leaf,size:dimensions.get(leaf),edge});
 }
 if(!leaves.size)return null;
 const nodes=view.nodes.filter(node=>!leaves.has(node.id));
 const edges=graph.edges.filter(edge=>edge.ends.every(end=>!leaves.has(end.node)));
 const groups=view.groups.map(group=>group.filter(id=>!leaves.has(id)));
 const degrees=new Map(nodes.map(node=>[node.id,0]));
 for(const {ends} of edges)for(const {node} of ends)degrees.set(node,degrees.get(node)+1);
 const clusters=new Map(),sizes=new Map(dimensions);
 for(const [id,items] of hubs){
  const left=[],right=[];
  for(const item of items)(heightOf(left)<=heightOf(right)?left:right).push(item);
  const min=dimensions.get(id);
  const hub={width:degrees.get(id)?Math.max(min.width,spacing*(degrees.get(id)+2)):min.width,
   height:Math.max(min.height,2*PADDING+ANCHOR_SPACE*(Math.max(left.length,right.length)-1))};
  const leafWidth=Math.max(...items.map(item=>item.size.width));
  const width=hub.width+2*(leafWidth+GAP);
  const height=Math.max(hub.height,heightOf(left),heightOf(right))+2*PADDING;
  sizes.set(id,{width,height});clusters.set(id,{hub,left,right});
 }

 const drawing=trackLayout({nodes,edges,groups},sizes,mode,spacing);
 const cards=new Map(),fans=[];
 for(const [id,slot] of drawing.cards){
  const min=dimensions.get(id),degree=degrees.get(id);
  const cluster=clusters.get(id);
  const hub=cluster?.hub??{
   width:Math.min(slot.width,Math.max(min.width,degree?spacing*(degree+2):0)),
   height:min.height,
  };
  const x=slot.x+(slot.width-hub.width)/2,y=slot.y+(slot.height-hub.height)/2;
  cards.set(id,{...hub,x,y});
  if(!cluster)continue;
  const {left,right}=cluster;
  for(const [side,items] of [[-1,left],[1,right]]){
   const tip=side<0?x:x+hub.width;
   const rail=tip+side*GAP;
   let top=slot.y+(slot.height-heightOf(items))/2;
   for(const [i,{id:leaf,size,edge}] of items.entries()){
    const card={...size,x:side<0?rail-size.width:rail,y:top};
    cards.set(leaf,card);
    const points=[[tip,y+hub.height/2+(i-(items.length-1)/2)*ANCHOR_SPACE],[rail,top+size.height/2]];
    if(edge.ends[0].node!==id)points.reverse();
    fans.push({edge,points});
    top+=size.height+GAP;
   }
  }
 }
 for(const {edge,points} of drawing.links)for(const [i,{node}] of edge.ends.entries()){
  const slot=drawing.cards.get(node),card=cards.get(node),p=points[i?points.length-1:0];
  p[1]=p[1]===slot.y?card.y:card.y+card.height;
 }
 return {...drawing,cards,links:[...drawing.links,...fans].sort((a,b)=>a.edge.id<b.edge.id?-1:a.edge.id>b.edge.id?1:0),
  backbone:drawing.links};
}
