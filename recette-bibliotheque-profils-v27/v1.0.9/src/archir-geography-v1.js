import {byAssetName} from "./asset-name-order.js";

export function projectGeography(assembly){
 const {places}=assembly.query({type:"place.list"});
 const {assets}=assembly.query({type:"asset.list"});
 const zones=new Map(places.map(place=>[place.id,{...place,children:[],assets:[],count:0}]));
 const roots=[],unplaced=[];
 for(const zone of zones.values()){
  const parent=zones.get(zone.parentId);
  if(parent)parent.children.push(zone);
  else roots.push(zone);
 }
 for(const asset of [...assets].sort(byAssetName)){
  const zone=zones.get(asset.placeId);
  (zone?.assets??unplaced).push(asset);
 }
 const order=[...roots];
 for(const zone of order){
  zone.children.sort(byAssetName);
  order.push(...zone.children);
 }
 for(const zone of order.reverse()){
  zone.count=zone.assets.length+zone.children.reduce((sum,child)=>sum+child.count,0);
 }
 const ipv4=assembly.query({type:"archir.ipv4"});const byAsset=new Map(assets.map(a=>[a.id,a]));
 const endpoint=id=>{const a=byAsset.get(id),zone=zones.get(a?.placeId);const path=[];let z=zone;while(z){path.unshift(z.name);z=zones.get(z.parentId);}return {id,name:a?.name??id,place:path.join(" / ")||"Sans localisation"};};
 const vpn=(ipv4.edges??[]).filter(e=>e.kind==="vpn").map(e=>({id:e.id,active:e.active,label:e.label,ends:e.ends.map(x=>endpoint(x.node))}));
 const unresolved=(ipv4.unresolved??[]).map(e=>({...e,endpoint:endpoint(e.assetId)}));
 return {zones:roots.sort(byAssetName),unplaced,...(vpn.length?{vpn}:{}),...(unresolved.length?{unresolved}:{})};
}

export function renderGeography(container,{model,assetCard,closedPlaces}){
 const d=container.ownerDocument;
 const zones=d.createElement("div");
 zones.className="archir-zones archir-geography";
 function render(zone,parent){
  const key=zone.id??"";
  const section=d.createElement("details"),title=d.createElement("summary");
  section.className="archir-zone";
  section.dataset.placeId=key;
  section.open=!closedPlaces.has(key);
  title.onclick=event=>{
   event.preventDefault();
   section.open=!section.open;
   if(section.open)closedPlaces.delete(key);
   else closedPlaces.add(key);
  };
  const name=d.createElement("strong");
  name.textContent=zone.name;
  title.append(name,d.createTextNode(" · "+zone.count+" équipement"+(zone.count===1?"":"s")));
  section.append(title);
  if(zone.assets.length){
   const cards=d.createElement("div");
   cards.className="archir-cards";
   for(const asset of zone.assets)cards.append(assetCard(asset.id));
   section.append(cards);
  }
  for(const child of zone.children)render(child,section);
  parent.append(section);
 }
 for(const zone of model.zones)render(zone,zones);
 if(model.unplaced.length)render({name:"Sans localisation",count:model.unplaced.length,assets:model.unplaced,children:[]},zones);
 if(!zones.children.length)zones.textContent="Aucun lieu ni équipement dans le parc.";
 container.replaceChildren(zones);
 if(model.vpn?.length||model.unresolved?.length){
  const section=d.createElement("section");section.className="archir-zone archir-vpn-geography";const heading=d.createElement("h3");heading.textContent="Tunnels VPN";section.append(heading);const legend=d.createElement("p");legend.textContent="Liaisons logiques · aucun cordon physique";section.append(legend);
  for(const tunnel of model.vpn??[]){const row=d.createElement("div");row.className="archir-vpn-relation";row.dataset.vpnState=tunnel.active?"active":"inactive";row.dataset.vpnId=tunnel.id;
   const end=e=>{const n=d.createElement("div"),place=d.createElement("small");place.textContent=e.place;n.append(assetCard(e.id),place);return n;};
   const middle=d.createElement("div"),line=d.createElement("span");line.className="archir-vpn-line";line.textContent=tunnel.label;middle.append(line);row.append(end(tunnel.ends[0]),middle,end(tunnel.ends[1]));section.append(row);}
  for(const v of model.unresolved??[]){const p=d.createElement("p");p.textContent=[v.endpoint.place,v.endpoint.name,"VPN "+v.state,"Pair indéterminé",v.network,v.reason].filter(Boolean).join(" · ");section.append(p);}
  container.append(section);
 }
}
