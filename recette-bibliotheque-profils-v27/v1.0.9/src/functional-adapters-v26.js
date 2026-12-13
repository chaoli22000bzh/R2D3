import {createD3Adapters} from "./d3-adapters-v1.js";

const normalize = value => String(value).normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export function createFunctionalAdapters({assembly,users}) {
 if (!assembly?.query || !users?.usersForAsset) throw Error("Autorités métier requises.");
 const asset = id => assembly.query({type:"asset.get",targetId:id}).asset;
 const listAssets = () => assembly.query({type:"asset.list"}).assets;
 const projectAsset = a => ({
  id:a.id, label:a.name, detail:[a.model,a.serialNumber].filter(Boolean).join(" · ")
 });
 const findAssets = (assets,query) => {
  const match=normalize(query.trim());
  return assets.map(projectAsset).filter(a=>normalize(a.label+" "+a.detail+" "+a.id).includes(match));
 };
 const projectUser = u => {
  const services = users.listServices().filter(s=>u.serviceIds.includes(s.id)).map(s=>s.name);
  return {
   id:u.id,
   label:[u.firstName,u.lastName].join(" "),
   detail:[u.email,services.join(", "),u.id,...(u.active?[]:["Inactif"])].filter(Boolean).join(" · ")
  };
 };
 const d3 = createD3Adapters({
  users:{
   get:id=>projectUser(users.getUser(id)),
   search:query=>users.listUsers({search:query}).map(projectUser)
  },
  assets:{
   get(id) { const result=asset(id);return result?projectAsset(result):null; },
   search:query=>findAssets(listAssets(),query),
   searchByUser(id,query) {
    const ids=new Set(users.getUser(id).assetIds);
    return findAssets(listAssets().filter(a=>ids.has(a.id)),query);
   }
  }
 });
 return {
  parc:{
   list:users.listUsers,
   listForAsset:users.usersForAsset,
   setForAsset(id,ids) {
    try { users.setForAsset(id,ids);return {status:"applied"}; }
    catch (error) { return {status:"rejected",code:"invalid_association",message:error.message}; }
   }
  },
  d3
 };
}
