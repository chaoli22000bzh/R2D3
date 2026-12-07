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
