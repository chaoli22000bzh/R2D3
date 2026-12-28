// Host supplies synchronous projections; D3 stores identifiers only.
export function createReferenceAdapter({get=()=>null,search=()=>[],searchByUser=null}={}) {
 const project=x=>x&&typeof x.id==='string'?{id:x.id,label:String(x.label??x.id),detail:String(x.detail??'')}:null;
 return Object.freeze({
  get(id){if(id==null)return null;try{const x=project(get(id));if(x?.id===id)return {...x,available:true};}catch{}return {id,label:id,detail:'Référence indisponible',available:false};},
  searchByUser(userId,query=''){if(!userId||typeof searchByUser!=='function')return [];try{return searchByUser(userId,String(query)).map(project).filter(Boolean).map(x=>({...x,available:true}));}catch{return [];}},
  supportsUserAssets:typeof searchByUser==='function',
  search(query=''){try{return search(String(query)).map(project).filter(Boolean).map(x=>({...x,available:true}));}catch{return [];}}
 });
}
export function createD3Adapters({users,assets}={}){return Object.freeze({users:createReferenceAdapter(users),assets:createReferenceAdapter(assets)});}

// Source de consultation dynamique : Users demeure seul propriétaire des personnes.
// Les acteurs système ne sont jamais candidats aux interventions.
export function createD3ActorSource(users,systemActors=[]){
 const systems=new Map();
 for(const a of systemActors){
  if(typeof a.id!=="string"||!a.id||a.id.startsWith("user-")||systems.has(a.id)||a.supportLevel||["N1","N2"].includes(a.role))throw Error("Acteur système invalide");
  systems.set(a.id,Object.freeze({id:a.id,label:String(a.label??a.id),kind:"system",active:true,supportLevel:0}));
 }
 const project=u=>({id:u.id,label:[u.firstName,u.lastName].join(" "),kind:"user",active:u.active,supportLevel:u.supportLevel});
 return Object.freeze({
  get(id){if(id==null)return null;if(systems.has(id))return {...systems.get(id)};try{return project(users.getUser(id))}catch{return null}},
  listTechnicians(){return users.listUsers({status:"active"}).filter(u=>[1,2].includes(u.supportLevel)).map(u=>({...project(u),firstName:u.firstName,lastName:u.lastName}))}
 });
}
