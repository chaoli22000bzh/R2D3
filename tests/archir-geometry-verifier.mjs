/*
 * Read the actual SVG commands, including the painted bridge and its gap.
 * 10⁻⁵ canvas units account for number serialization. The safety checks use
 * 3 canvas units at cards and 3.8 at bridges, including the sampling error.
 */
const epsilon=1e-5;
const sub=(a,b)=>a.map((value,i)=>value-b[i]);
const cross=(a,b)=>a[0]*b[1]-a[1]*b[0];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
const length=(a,b)=>Math.hypot(...sub(a,b));
const inter=(a,b,t)=>a.map((value,i)=>value+(b[i]-value)*t);
const limits=(a,b)=>[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[0],b[0]),Math.max(a[1],b[1])];
const box=(r,m=0)=>[r.x-m,r.y-m,r.x+r.width+m,r.y+r.height+m];
const overlap=(a,b,m=0)=>a[0]<=b[2]+m&&b[0]<=a[2]+m&&a[1]<=b[3]+m&&b[1]<=a[3]+m;
const inBox=([x,y],[l,t,r,b])=>x>=l-epsilon&&x<=r+epsilon&&y>=t-epsilon&&y<=b+epsilon;

function part(a,b){
 return {a,b,limits:limits(a,b),length:length(a,b)};
}

function intersect(a,b){
 if(!overlap(a.limits,b.limits,epsilon))return null;
 const u=sub(a.b,a.a),v=sub(b.b,b.a),w=sub(b.a,a.a),denominator=cross(u,v);
 if(Math.abs(denominator)<epsilon){
  if(Math.abs(cross(u,w))>epsilon)return null;
  const axis=Math.abs(u[0])>Math.abs(u[1])?0:1;
  const span=Math.min(a.limits[axis+2],b.limits[axis+2])-Math.max(a.limits[axis],b.limits[axis]);
  return span>epsilon?"overlap":span>=-epsilon?"touch":null;
 }
 const ta=cross(w,v)/denominator,tb=cross(w,u)/denominator;
 const e=epsilon/Math.min(a.length,b.length);
 if(Math.min(ta,tb)<-e||Math.max(ta,tb)>1+e)return null;
 return Math.min(ta,tb)>e&&Math.max(ta,tb)<1-e?"cross":"touch";
}

function crossesBox(s,r){
 if(!overlap(s.limits,r))return false;
 if(inBox(s.a,r)||inBox(s.b,r))return true;
 const points=[[r[0],r[1]],[r[2],r[1]],[r[2],r[3]],[r[0],r[3]]];
 return points.some((p,i)=>intersect(s,part(p,points[(i+1)%4])));
}

function outside([x,y],[u,v],r){
 const bounds=box(r),[l,t,right,bottom]=bounds;
 return inBox([x,y],bounds)&&((Math.abs(x-l)<epsilon&&u<x-epsilon)||(Math.abs(x-right)<epsilon&&u>x+epsilon)||
  (Math.abs(y-t)<epsilon&&v<y-epsilon)||(Math.abs(y-bottom)<epsilon&&v>y+epsilon));
}

function pointDistance(p,s){
 const v=sub(s.b,s.a), t=Math.max(0,Math.min(1,dot(sub(p,s.a),v)/dot(v,v)));
 return length(p,inter(s.a,s.b,t));
}

function near(a,b,margin){
 return overlap(a.limits,b.limits,margin)&&(intersect(a,b)||Math.min(pointDistance(a.a,b),pointDistance(a.b,b),
  pointDistance(b.a,a),pointDistance(b.b,a))<margin);
}

function parse(d){
 const raw=String.raw`-?(?:[0-9]+(?:\.[0-9]+)?)(?:e[+-]?[0-9]+)?`;
 const pattern=new RegExp(`(?:[ML] ${raw} ${raw}|Q ${raw} ${raw} ${raw} ${raw})`,"gi");
 const commands=d.match(pattern)??[];
 if(commands.length<2||commands.join(" ")!==d||!commands[0].startsWith("M "))return null;
 return commands.map(command=>{
  const [op,...coordinates]=command.split(" "),numbers=coordinates.map(Number);
  return {op,p:numbers.slice(-2),control:op==="Q"?numbers.slice(0,2):null};
 });
}

function curvePieces(a,q,b){
 const samples=Array.from({length:33},(_,i)=>{
  const t=i/32;
  const u=1-t;
  return a.map((v,axis)=>u*u*v+2*u*t*q[axis]+t*t*b[axis]);
 });
 return samples.slice(1).map((p,i)=>part(samples[i],p));
}

function onLine(p,s){
 return Math.abs(cross(sub(p,s.a),sub(s.b,s.a)))<=epsilon*s.length;
}

export function verifyGeometry({cards,paths},edges){
 const errors=[],crossings=[],received=new Set(),nodes=new Map(cards.map(rect=>[rect.id,rect]));
 const byId=new Map(edges.map(edge=>[edge.id,edge])),endsByNode=new Map();
 const drawn=[],skeleton=[],arcs=[],gaps=[];
 for(const [i,r] of cards.entries()){
  for(const other of cards.slice(0,i)){
   if(overlap(box(r),box(other)))errors.push("cartes superposées "+r.id+" "+other.id);
  }
 }
 for(const {id,d,hit} of paths){
  const edge=byId.get(id);
  if(!edge||received.has(id)){errors.push("liaison inconnue ou dupliquée "+id);continue;}
  received.add(id);
  if(hit!=null&&hit!==d)errors.push("zone de clic différente du tracé "+id);
  const items=parse(d);
  if(!items){errors.push("commande SVG inattendue "+id);continue;}
  const first=items[0].p,last=items.at(-1).p;
  const own=edge.ends.map(end=>nodes.get(end.node));
  for(const [i,p] of [first,last].entries()){
   const rect=own[i],toward=i===0?items[1].p:items.at(-2).p;
   if(!rect||!inBox(p,box(rect))||!box(rect).some((value,axis)=>Math.abs(value-p[axis%2])<epsilon)){
    errors.push("extrémité incorrecte "+id+" "+i);
   }else if(!outside(p,toward,rect))errors.push("sortie d’ancrage incorrecte "+id+" "+i);
   const node=edge.ends[i].node,prior=endsByNode.get(node)??[];
   if(prior.some(other=>length(p,other)<10-epsilon))errors.push("ancrage partagé "+id);
   endsByNode.set(node,[...prior,p]);
  }
  let run=null;
  for(let i=1;i<items.length;i++){
   const {op,p,control}=items[i],a=items[i-1].p,chord=part(a,p);
   if(chord.length<epsilon){errors.push("segment nul "+id);continue;}
   const previous=run;
   if(previous&&onLine(p,previous)&&dot(sub(previous.b,previous.a),sub(p,a))>0){
    Object.assign(run,part(run.a,p));
   }else{
    run={...chord,id,arcs:[],gaps:[]};skeleton.push(run);
   }
   if(op!=="L"&&(!previous||run!==previous||!items[i+1]||!onLine(items[i+1].p,run))){
    errors.push("franchissement sans segment porteur "+id);
   }
   let pieces=[];
   if(op==="M"){
    if(Math.abs(chord.length-14)>epsilon)errors.push("interruption invalide "+id);
    const gap={...chord,id,matched:0,run};
    gaps.push(gap);run.gaps.push(gap);
   }else if(op==="Q"){
    const mid=inter(a,p,.5),rise=length(control,mid),orthogonal=dot(sub(control,mid),sub(p,a));
    if(rise<13.9||rise>14.1||Math.abs(orthogonal)>epsilon*chord.length||Math.abs(chord.length-14)>epsilon){
     errors.push("arc invalide "+id);
    }
    pieces=curvePieces(a,control,p);
    const arc={...chord,id,pieces,matched:0,run};
    arcs.push(arc);run.arcs.push(arc);
   }else pieces=[chord];
   for(const piece of pieces){
    for(const card of cards){
     if((i===1&&card===own[0])||(i===items.length-1&&card===own[1]))continue;
     if(crossesBox(piece,box(card,3)))errors.push("carte traversée "+id+" "+card.id);
    }
    if(op==="L")drawn.push({...piece,id});
   }
  }
 }
 for(const edge of edges)if(!received.has(edge.id))errors.push("liaison perdue "+edge.id);
 for(const [i,a] of skeleton.entries()){
  for(let j=0;j<i;j++){
   const b=skeleton[j];
   if(a.id===b.id)continue;
   const hit=intersect(a,b);
   if(!hit)continue;
   if(hit==="overlap"){errors.push("segment superposé "+a.id+" "+b.id);continue;}
   if(hit==="touch"){errors.push("fausse jonction "+a.id+" "+b.id);continue;}
   const explanation=(over,under)=>over.arcs.filter(arc=>intersect(arc,under)==="cross")
    .flatMap(arc=>under.gaps.filter(gap=>arc.pieces.some(piece=>intersect(piece,gap))).map(gap=>[arc,gap]));
   const explained=[...explanation(a,b),...explanation(b,a)];
   if(explained.length!==1){errors.push("croisement sans arc et interruption associés "+a.id+" "+b.id);continue;}
   const [[arc,gap]]=explained;
   arc.matched++;gap.matched++;crossings.push([arc.id,gap.id]);
  }
 }
 for(const arc of arcs){
  if(arc.matched!==1)errors.push("arc sans croisement unique "+arc.id);
  for(const s of drawn){
   if(s.id===arc.id||!overlap(arc.limits,s.limits,12))continue;
   if(arc.pieces.some(piece=>near(piece,s,3.8)))errors.push("arc trop proche d’une liaison "+arc.id+" "+s.id);
  }
 }
 for(const [i,arc] of arcs.entries())for(const other of arcs.slice(0,i)){
  if(arc.id!==other.id&&overlap(arc.limits,other.limits,18)&&arc.pieces.some(a=>other.pieces.some(b=>near(a,b,3.8)))){
   errors.push("arcs trop proches "+arc.id+" "+other.id);
  }
 }
 for(const gap of gaps)if(gap.matched!==1)errors.push("interruption sans arc unique "+gap.id);
 return {errors,crossings};
}

export function readGeometry(svg) {
 return {
  cards: [...svg.querySelectorAll("g[data-node-id]")].map(node=>{
   const rect=node.querySelector("rect");
   const [x,y]=node.getAttribute("transform").slice("translate(".length,-1).split(" ").map(Number);
   return {id:node.dataset.nodeId,x,y,width:Number(rect.getAttribute("width")),height:Number(rect.getAttribute("height"))};
  }),
  paths: [...svg.querySelectorAll("path[data-edge-id]")].map(path=>{
   const sibling=path.nextElementSibling;
   return {id:path.dataset.edgeId,d:path.getAttribute("d"),hit:sibling?.getAttribute("role")==="button"?sibling.getAttribute("d"):null};
  }),
 };
}
