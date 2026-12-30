import {validateUsersPhoto} from "./users-photo-v1.js";
// Users V1 : données propres au TP, jamais les objets externes.
const copy=x=>structuredClone(x);
const required=x=>{if(typeof x!=="string"||!x.trim())throw Error("Champ obligatoire");return x.trim()};
const optional=x=>x==null?"":typeof x==="string"?x.trim():(()=>{throw Error("Champ invalide")})();
const key=r=>JSON.stringify([r.engine,r.context,r.id]);
const ref=r=>({engine:required(r.engine),context:required(r.context),id:required(r.id)});
const unique=(xs,k=x=>x)=>{if(!Array.isArray(xs)||new Set(xs.map(k)).size!==xs.length)throw Error("Liste invalide ou doublon");return xs};
const supportLevel=x=>{if(![0,1,2].includes(x))throw Error("Niveau de technicien support invalide");return x};
const blank=()=>({format:"r2d3-users",version:1,nextId:1,services:[],users:[]});
function validate(raw){
 if(raw?.format!=="r2d3-users"||raw.version!==1||!Number.isSafeInteger(raw.nextId)||raw.nextId<1)throw Error("Sauvegarde Users invalide");
 const services=unique(raw.services.map(s=>({id:required(s.id),name:required(s.name)})),s=>s.id);
 unique(services,s=>s.name.toLowerCase());
 const users=unique(raw.users.map(u=>{
  if(typeof u.active!=="boolean")throw Error("Statut invalide");
  const serviceIds=unique(u.serviceIds.map(required));
  if(serviceIds.some(id=>!services.some(s=>s.id===id)))throw Error("Service inconnu");
  const email=optional(u.email);
  if(email&&!/^[^\s@]+@[^\s@]+$/.test(email))throw Error("Adresse électronique invalide");
  return {id:required(u.id),lastName:required(u.lastName),firstName:required(u.firstName),email,phone:optional(u.phone),mobile:optional(u.mobile),active:u.active,supportLevel:Object.hasOwn(u,"supportLevel")?supportLevel(u.supportLevel):0,photo:validateUsersPhoto(u.photo),serviceIds,assetIds:unique(u.assetIds.map(required)),accountRefs:unique(u.accountRefs.map(ref),key)};
 }),u=>u.id);
 const ids=unique([...services,...users].map(x=>x.id));
 if(ids.some(id=>!/^(user|service)-[1-9]\d*$/.test(id)||Number(id.split("-")[1])>=raw.nextId)||services.some(s=>!s.id.startsWith("service-"))||users.some(u=>!u.id.startsWith("user-")))throw Error("Identifiants invalides");
 return {format:"r2d3-users",version:1,nextId:raw.nextId,services,users};
}
export function createUsers({initialState,savedState,adapters={}}={}){
 const initial=validate(initialState??blank());let state=validate(savedState??initial);
 const change=fn=>{const next=copy(state);const result=fn(next);state=validate(next);return copy(result)};
 const find=(s,id)=>{const u=s.users.find(x=>x.id===id);if(!u)throw Error("Utilisateur inconnu");return u};
 const assets=()=> (adapters.listAssets?.()??[]).map(a=>({id:required(a.id),label:required(a.label)}));
 const accounts=()=> (adapters.listAccounts?.()??[]).map(a=>({...ref(a),login:required(a.login),label:optional(a.label)||a.login}));
 const checkNew=(old,next,available,k)=>{const known=new Set(available.map(k)),previous=new Set(old.map(k));if(next.some(x=>!known.has(k(x))&&!previous.has(k(x))))throw Error("Référence indisponible")};
 const patch=(u,p)=>{
  for(const field of ["lastName","firstName","email","phone","mobile","photo","supportLevel","serviceIds","assetIds","accountRefs"])if(Object.hasOwn(p,field))u[field]=copy(p[field]);
 };
 const update=(s,u,p)=>{const old=copy(u);patch(u,p);if(Object.hasOwn(p,"assetIds"))checkNew(old.assetIds,u.assetIds,assets().map(a=>a.id),x=>x);if(Object.hasOwn(p,"accountRefs"))checkNew(old.accountRefs,u.accountRefs,accounts(),key);return u};
 const normalize=x=>String(x).normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase();
 return {
  exportState:()=>copy(state),restore(raw){state=validate(raw??blank());},reset(){state=copy(initial)},
  listServices:()=>copy(state.services),listAssets:assets,listAccounts:accounts,
  addService(name){return change(s=>{const v={id:"service-"+s.nextId++,name};s.services.push(v);return v})},
  renameService(id,name){return change(s=>{const v=s.services.find(x=>x.id===id);if(!v)throw Error("Service inconnu");v.name=name;return v})},
  removeService(id){return change(s=>{if(s.users.some(u=>u.serviceIds.includes(id)))throw Error("Service encore utilisé");if(!s.services.some(x=>x.id===id))throw Error("Service inconnu");s.services=s.services.filter(x=>x.id!==id)})},
  addUser(p){return change(s=>{const u={id:"user-"+s.nextId++,active:true,supportLevel:0,lastName:"",firstName:"",email:"",phone:"",mobile:"",serviceIds:[],assetIds:[],accountRefs:[]};update(s,u,p);s.users.push(u);return u.id})},
  updateUser(id,p){change(s=>update(s,find(s,id),p));return copy(find(state,id))},
  setActive(id,active){change(s=>{find(s,id).active=active});return copy(find(state,id))},
  getUser:id=>copy(find(state,id)),
  getPhoto:id=>find(state,id).photo,
  listUsers({search="",status="all"}={}){
   if(!["all","active","inactive"].includes(status))throw Error("Filtre invalide");
   const catalog=new Map(accounts().map(a=>[key(a),a.login]));const q=normalize(search.trim());
   return copy(state.users.filter(u=>(status==="all"||u.active===(status==="active"))&&normalize([u.firstName,u.lastName,...u.accountRefs.map(r=>catalog.get(key(r))??"")].join(" ")).includes(q)));
  },
  usersForAsset:id=>copy(state.users.filter(u=>u.assetIds.includes(id))),
  setForAsset(assetId,userIds){
   if(!assets().some(a=>a.id===assetId))throw Error("Équipement indisponible");
   return change(s=>{
    const ids=new Set(unique(userIds,required));
    for(const id of ids)find(s,id);
    for(const u of s.users){
     const linked=u.assetIds.includes(assetId);
     if(!linked&&ids.has(u.id))u.assetIds.push(assetId);
     else if(linked&&!ids.has(u.id))u.assetIds=u.assetIds.filter(id=>id!==assetId);
    }
   });
  },
  removeAssetWith(assetId,remove){
   const next=copy(state);
   for(const u of next.users)u.assetIds=u.assetIds.filter(id=>id!==assetId);
   const validated=validate(next);
   const result=remove();
   if(result.status==="applied")state=validated;
   return result;
  },
  openAgdlp(r){const a=accounts().find(a=>key(a)===key(ref(r)));if(!a||a.engine!=="identity-access"||!adapters.openAgdlp)throw Error("Consultation AGDLP indisponible");return adapters.openAgdlp(ref(a))},
  canOpenAgdlp:r=>r.engine==="identity-access"&&typeof adapters.openAgdlp==="function"
 };
}
export const accountReferenceKey=key;
