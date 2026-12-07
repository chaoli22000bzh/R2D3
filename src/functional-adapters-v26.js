// Projections communes sur les autorités natives, sans registre concurrent.
import {createUsersAdapters} from "./users-adapters-v1.js";
import {createD3Adapters} from "./d3-adapters-v1.js";
export function createFunctionalAdapters({assembly,users,openAgdlp}){
 if(!assembly?.query||!users?.usersForAsset)throw Error("Autorités métier requises");
 const nativeUsers=createUsersAdapters({assembly,openAgdlp});
 const assets=()=>nativeUsers.listAssets();
 const people=()=>users.listUsers();
 const normalize=x=>String(x).normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase();
 const matches=(x,q)=>normalize(x).includes(normalize(q));
 const project=u=>({id:u.id,label:[u.firstName,u.lastName].join(" "),detail:u.active?"Actif":"Inactif"});
 const listForAsset=id=>users.usersForAsset(id);
 function setForAsset(id,ids){
  const before=users.exportState();
  try{
   if(!assets().some(a=>a.id===id)||!Array.isArray(ids)||new Set(ids).size!==ids.length)throw Error("Association invalide");
   const all=people();
   if(ids.some(uid=>!all.some(u=>u.id===uid)))throw Error("Utilisateur inconnu");
   for(const u of all){
    const had=u.assetIds.includes(id),want=ids.includes(u.id);
    if(had!==want)users.updateUser(u.id,{assetIds:want?[...u.assetIds,id]:u.assetIds.filter(a=>a!==id)});
   }
   return {status:"applied"};
  }catch(e){users.restore(before);return {status:"rejected",message:e.message};}
 }
 const d3=createD3Adapters({
  users:{get:id=>people().filter(u=>u.id===id).map(project)[0],search:q=>users.listUsers({search:q}).map(project)},
  assets:{get:id=>assets().find(a=>a.id===id),search:q=>assets().filter(a=>matches(a.label,q)),searchByUser:(id,q)=>assets().filter(a=>listForAsset(a.id).some(u=>u.id===id)&&matches(a.label,q))}
 });
 return {parc:{list:people,listForAsset,setForAsset},d3};
}
