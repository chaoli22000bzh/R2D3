import {byAssetName} from "../../recette-archir-v26/src/asset-name-order.js";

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
 return {zones:roots.sort(byAssetName),unplaced};
}

export function renderGeography(container,{model,assetCard,closedPlaces}){
 const d=container.ownerDocument;
 const zones=d.createElement("div");
 zones.className="archir-zones";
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
  if(zone.children.length){
   const children=d.createElement("div");
   children.className="archir-place-children";
   for(const child of zone.children)render(child,children);
   section.append(children);
  }
  parent.append(section);
 }
 for(const zone of model.zones)render(zone,zones);
 if(model.unplaced.length)render({name:"Sans localisation",count:model.unplaced.length,assets:model.unplaced,children:[]},zones);
 if(!zones.children.length)zones.textContent="Aucun lieu ni équipement dans le parc.";
 container.replaceChildren(zones);
}
