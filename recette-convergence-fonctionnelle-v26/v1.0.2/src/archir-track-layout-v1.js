// Orthogonal tracks are allocated before routing. Card bands contain only vertical
// leads (at their own card) and through tracks (outside every card column).
const PADDING = 24;


const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;

function clusterOrder(group,adjacency,mode,compare){
 const roots=[...group].sort((a,b)=>adjacency.get(b).size-adjacency.get(a).size||compare(a,b));
 const order=[],seen=new Set();
 const walk=id=>{
  if(seen.has(id))return;
  seen.add(id);order.push(id);
  const neighbors=[...adjacency.get(id)].sort((a,b)=>adjacency.get(b).size-adjacency.get(a).size||compare(a,b));
  for(const neighbor of neighbors)walk(neighbor);
 };
 if(mode==="bandwidth"){
  const root=roots.at(-1),queue=[root];
  seen.add(root);
  for(const id of queue){
   for(const node of [...adjacency.get(id)].sort((a,b)=>adjacency.get(a).size-adjacency.get(b).size||compare(a,b))){
    if(seen.has(node))continue;
    seen.add(node);queue.push(node);
   }
  }
  return queue.reverse();
 }
 for(const root of roots)walk(root);
 return order;
}

function placeComponents(groups, adjacency, mode, compare) {
 const positions = new Map();
 const sorted = groups.map(group => [...group].sort(compare))
  .sort((a, b) => b.length - a.length || compare(a[0], b[0]));
 // Place connected components in separate blocks and pack isolated assets.
 const aspect=mode==="wide"?1.5:mode==="flat"?2.2:1;
 const columns = Math.max(2, Math.ceil(Math.sqrt(sorted[0]?.length ?? 0)*aspect),
  Math.ceil(Math.sqrt(sorted.length)));
 let left = 0, top = 0, bandHeight = 0;
 for (const group of sorted) {
  const width = Math.min(group.length,Math.ceil(Math.sqrt(group.length)*aspect));
  const height = Math.ceil(group.length / width);
  if (left + width > columns) {
   top += bandHeight;
   left = 0;
   bandHeight = 0;
  }
  const slots = group.map((_, i) => ({ column: left + i % width, row: top + Math.floor(i / width) }));
  if(mode!=="nearest"){
   const order=clusterOrder(group,adjacency,mode,compare);
   for(const [i,id] of order.entries()){
    const slot=slots[i];
    positions.set(id,{...slot,column:(slot.row-top)%2===0?slot.column:left+width-1-(slot.column-left)});
   }
   left+=width;bandHeight=Math.max(bandHeight,height);
   continue;
  }
  const center = { column: left + (width - 1) / 2, row: top + (height - 1) / 2 };
  const ranked = [...group].sort((a, b) => adjacency.get(b).size - adjacency.get(a).size || compare(a, b));
  const queue = [[ranked[0], center]];
  const seen = new Set([ranked[0]]);
  for (const [id, near] of queue) {
   const distance = p => (near.column - p.column) ** 2 + (near.row - p.row) ** 2;
   let closest = 0;
   for (let i = 1; i < slots.length; i++) {
    if (distance(slots[i]) < distance(slots[closest])) closest = i;
   }
   const [position] = slots.splice(closest, 1);
   positions.set(id, position);
   const neighbors = [...adjacency.get(id)].sort((a, b) =>
    adjacency.get(b).size - adjacency.get(a).size || compare(a, b));
   for (const neighbor of neighbors) {
    if (seen.has(neighbor)) continue;
    seen.add(neighbor);
    queue.push([neighbor, position]);
   }
  }
  left += width;
  bandHeight = Math.max(bandHeight, height);
 }
 return positions;
}

function partitionTracks(items, span, clearance) {
 // Reuse a track only when intervals are disjoint with room for the strokes.
 const ends = [];
 const ordered = items.map(item => ({ item, ...span(item) }))
  .sort((a, b) => a.start - b.start || a.end - b.end);
 for (const { item, start, end } of ordered) {
  let index = ends.findIndex(previous => previous + clearance <= start);
  if (index < 0) index = ends.length;
  item.track = index;
  ends[index] = end;
 }
 return ends.length;
}

export function trackLayout(view, dimensions, mode="nearest", spacing=36) {
 const bar=view.internetBar;
 const nodes=view.nodes.filter(node=>node.id!==bar);
 const internetRoutes=bar?view.edges.filter(edge=>edge.ends.some(end=>end.node===bar)):[];
 const directEdges=new Set(internetRoutes);
 const edges=view.edges.filter(edge=>!directEdges.has(edge)).sort(view.byEdge ?? ((a,b)=>compare(a.id,b.id)));
 const direct=new Map();
 for(const edge of internetRoutes){
  const peer=edge.ends.find(end=>end.node!==bar);
  if(!peer)continue;
  if(!direct.has(peer.node))direct.set(peer.node,[]);
  direct.get(peer.node).push(edge);
 }
 const adjacency = new Map(nodes.map(node => [node.id, new Set()]));
 const endpoints = new Map(nodes.map(node => [node.id, []]));
 for (const edge of edges) {
  const [a, b] = edge.ends;
  if (a.node === b.node || direct.has(a.node) || direct.has(b.node)) continue;
  adjacency.get(a.node).add(b.node);
  adjacency.get(b.node).add(a.node);
 }
 const groups=bar?view.groups.map(group=>group.filter(id=>id!==bar&&!direct.has(id))).filter(group=>group.length):view.groups;
 const positions = placeComponents(groups, adjacency, bar&&mode==="nearest"?"wide":mode, view.byNode ?? compare);
 if(bar){
  for(const slot of positions.values())slot.row++;
  const peers=[...direct.keys()].sort(view.byNode??compare);
  for(const [column,id] of peers.entries())positions.set(id,{column,row:0});
 }
 const columnCount = Math.max(0, ...[...positions.values()].map(p => p.column + 1));
 const rowCount = Math.max(0, ...[...positions.values()].map(p => p.row + 1));
 const columns = Array.from({ length: columnCount }, () => ({ width: 0, routes: [] }));
 const rows = Array.from({ length: rowCount }, () => []);
 const rowHeights = Array(rowCount).fill(0);
 const routes = edges.map(edge => {
  const ends = edge.ends.map(end => ({ ...end, ...positions.get(end.node) }));
  const [a, b] = ends;
  for (const [end, peer] of [[a, b], [b, a]]) {
   end.top = end.row > peer.row;
   end.band = end.row - Number(end.top);
   endpoints.get(end.node).push({ end, peer });
  }
  const route = { edge, ends };
  if (a.band !== b.band) {
   route.column = Math.min(a.column, b.column);
   columns[route.column].routes.push(route);
  }
  return route;
 });
 for (const [id, ends] of endpoints) {
  const { column, row } = positions.get(id);
  const size = dimensions.get(id);
  columns[column].width = Math.max(columns[column].width, Math.ceil(size.width), (ends.length + 1) * spacing);
  rowHeights[row] = Math.max(rowHeights[row], Math.ceil(size.height));
 }
 let width = PADDING;
 for (const column of columns) {
  column.x = width;
  const tracks = partitionTracks(column.routes, ({ ends: [a, b] }) =>
   ({ start: Math.min(a.band, b.band), end: Math.max(a.band, b.band) }), 1);
  for (const route of column.routes) route.turn = column.x + column.width + spacing * (route.track + 1);
  width += column.width + spacing * (tracks + 2);
 }
 for (const [id, ends] of endpoints) {
  const { column: index } = positions.get(id);
  const column = columns[index];
  ends.sort((a, b) => a.peer.column - b.peer.column || a.peer.row - b.peer.row);
  ends.forEach(({ end }, i) => {
   const start = Math.floor((column.width - (ends.length - 1) * spacing) / (2 * spacing)) * spacing;
   end.x = column.x + start + i * spacing + (end.top ? spacing / 2 : 0);
  });
 }
 for (const route of routes) {
  const [a, b] = route.ends;
  if (route.turn === undefined) rows[a.band].push({ a, b, x1: a.x, x2: b.x });
  else for (const end of [a, b]) rows[end.band].push({ a: end, x1: end.x, x2: route.turn });
 }
 const barHeight=bar?dimensions.get(bar).height:0;
 let height = PADDING+(bar?barHeight+96:0);
 const rowTops = [];
 for (const [index, row] of rows.entries()) {
  const cardHeight = rowHeights[index];
  rowTops.push(height);
  const tracks = partitionTracks(row, ({ x1, x2 }) =>
   ({ start: Math.min(x1, x2), end: Math.max(x1, x2) }), spacing);
  for (const { a, b, track } of row) {
   a.lane = height + cardHeight + spacing * (track + 1);
   if (b) b.lane = a.lane;
  }
  height += cardHeight + spacing * (tracks + 2);
 }
 const networkIds = new Set(nodes.filter(node => node.kind === "network").map(node => node.id));
 const cards = new Map([...positions].map(([id, { column, row }]) => {
  const track = columns[column];
  const width = networkIds.has(id) ?
   Math.max(dimensions.get(id).width, (endpoints.get(id).length + 1) * spacing) : track.width;
  return [id, {
   x: track.x + (track.width - width) / 2, y: rowTops[row], width, height: rowHeights[row],
  }];
 }));
 const links = routes.map(({ edge, ends: [a, b], turn }) => {
  a.y = rowTops[a.row] + (a.top ? 0 : rowHeights[a.row]);
  b.y = rowTops[b.row] + (b.top ? 0 : rowHeights[b.row]);
  const points = [[a.x, a.y], [a.x, a.lane]];
  if (turn !== undefined) points.push([turn, a.lane], [turn, b.lane]);
  points.push([b.x, b.lane], [b.x, b.y]);
  return { edge, points };
 });
 if(bar){
  cards.set(bar,{x:PADDING,y:PADDING,width:width-2*PADDING,height:barHeight});
  for(const [peer,edges] of direct){
   const card=cards.get(peer);
   for(const [index,edge] of edges.entries()){
    const x=card.x+card.width/2+(index-(edges.length-1)/2)*Math.min(22,(card.width-24)/Math.max(1,edges.length-1));
    const points=[[x,PADDING+barHeight],[x,card.y]];
    if(edge.ends[0].node!==bar)points.reverse();
    links.push({edge,points});
   }
  }
 }
 return { cards, links, width: Math.max(260, width), height: Math.max(150, height) };
}
