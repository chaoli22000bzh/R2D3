/*
 * Verify the path commands actually emitted to SVG. Coordinates are canvas
 * units. The renderer uses integer or half-integer coordinates, so comparisons
 * are exact. A 3-unit margin covers the strongest edge plus the card outline.
 */
export function verifyGeometry({ cards, paths }, edges) {
 const errors = [], segments = [], breaks = [], anchors = new Set(), crossings = [];
 const nodes = new Map(cards.map(rect => [rect.id, rect]));
 const byId = new Map(edges.map(edge => [edge.id, edge]));
 const received = new Set();
 const box = (r, margin = 0) => [r.x - margin, r.y - margin, r.x + r.width + margin, r.y + r.height + margin];
 const pointOnBorder = ([x, y], r) => {
  const [l, t, right, bottom] = box(r);
  return x >= l && x <= right && y >= t && y <= bottom && (x === l || x === right || y === t || y === bottom);
 };
 const bounds = (a,b) => [Math.min(a[0],b[0]), Math.min(a[1],b[1]), Math.max(a[0],b[0]), Math.max(a[1],b[1])];
 const intersects = (a,b) => a[0]<=b[2]&&b[0]<=a[2]&&a[1]<=b[3]&&b[1]<=a[3];
 for (const [i, card] of cards.entries()) {
  for (const other of cards.slice(0, i)) {
   if (intersects(box(card),box(other))) errors.push("cartes superposées "+card.id+" "+other.id);
  }
 }
 for (const { id, d, hit } of paths) {
  const edge = byId.get(id);
  if (!edge || received.has(id)) { errors.push("liaison inconnue ou dupliquée "+id); continue; }
  received.add(id);
  if (hit && hit !== d) errors.push("zone de clic différente du tracé "+id);
  const pattern=/([ML]) (-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g;
  const tokens=[...d.matchAll(pattern)];
  if (tokens.length<2 || tokens.map(match=>match[0]).join(" ")!==d || tokens[0][1]!=="M"){
   errors.push("commande SVG inattendue "+id);continue;
  }
  const points=tokens.map(([,op,x,y])=>({op,point:[Number(x),Number(y)]}));
  const last=points.length-1, cardsAtEnds=edge.ends.map(e=>nodes.get(e.node));
  for (const [i,p] of [points[0].point,points[last].point].entries()) {
   const card=cardsAtEnds[i];
   if (!card || !pointOnBorder(p,card)) errors.push("extrémité incorrecte "+id+" "+i);
   if (anchors.has(p.join(","))) errors.push("ancrage partagé "+id);
   anchors.add(p.join(","));
  }
  for (const [i,card] of cardsAtEnds.entries()){
   if(!card)continue;
   const [x,y]=i===0?points[0].point:points[last].point;
   const [nextX,nextY]=i===0?points[1].point:points[last-1].point;
   const normal=(x===card.x&&nextX<x&&nextY===y)||(x===card.x+card.width&&nextX>x&&nextY===y)||
    (y===card.y&&nextY<y&&nextX===x)||(y===card.y+card.height&&nextY>y&&nextX===x);
   if(!normal)errors.push("sortie d’ancrage incorrecte "+id+" "+i);
  }
  for (let i=1;i<points.length;i++){
   const a=points[i-1].point,{op,point:b}=points[i];
   const rect=bounds(a,b);
   if (op==="M"){
    if (a[0]!==b[0]||Math.abs(a[1]-b[1])!==14) errors.push("interruption invalide "+id);
    breaks.push({id,x:a[0],y:(a[1]+b[1])/2});
   }else{
    if ((a[0]===b[0])===(a[1]===b[1])) errors.push("segment non orthogonal ou nul "+id);
    for(const card of cards){
     if ((i===1&&card===cardsAtEnds[0])||(i===last&&card===cardsAtEnds[1])) continue;
     if(intersects(rect,box(card,3))) errors.push("carte traversée "+id+" "+card.id);
    }
    segments.push({ id, rect, horizontal:a[1]===b[1] });
   }
  }
 }
 for (const edge of edges) if(!received.has(edge.id)) errors.push("liaison perdue "+edge.id);
 for (let i=0;i<segments.length;i++) {
  const a=segments[i];
  for(let j=0;j<i;j++){
   const b=segments[j];
   if(a.id===b.id||!intersects(a.rect,b.rect))continue;
   if(a.horizontal===b.horizontal){
    const axis=a.horizontal?0:1;
    const length=Math.min(a.rect[axis+2],b.rect[axis+2])-Math.max(a.rect[axis],b.rect[axis]);
    errors.push((length>0?"segment superposé ":"fausse jonction ")+a.id+" "+b.id);
   }else errors.push("croisement ambigu ou fausse jonction "+a.id+" "+b.id);
  }
 }
 for(const gap of breaks){
  const through=segments.filter(s=>s.id!==gap.id&&s.horizontal&&s.rect[1]===gap.y&&s.rect[0]<gap.x&&s.rect[2]>gap.x);
  if(through.length!==1)errors.push("croisement sans trait traversant "+gap.id);
  else crossings.push([gap.id,through[0].id]);
 }
 return { errors, crossings };
}

export function readGeometry(svg) {
 return {
  cards: [...svg.querySelectorAll("g[data-node-id]")].map(node=>{
   const rect=node.querySelector("rect"),matrix=node.transform.baseVal.getItem(0).matrix;
   return {id:node.dataset.nodeId,x:matrix.e,y:matrix.f,width:rect.width.baseVal.value,height:rect.height.baseVal.value};
  }),
  paths: [...svg.querySelectorAll("path[data-edge-id]")].map(path=>{
   const sibling=path.nextElementSibling;
   return {id:path.dataset.edgeId,d:path.getAttribute("d"),hit:sibling?.getAttribute("role")==="button"?sibling.getAttribute("d"):null};
  }),
 };
}
