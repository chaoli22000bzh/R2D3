// Adaptateurs vivants : seules les références et les libellés traversent la frontière.
export function createUsersAdapters({registry,assembly,identity,accountSources=[],openAgdlp}={}){
 const readAssets=()=>registry?registry.listAssets():assembly?assembly.query({type:"asset.list"}).assets:[];
 const readIdentity=()=>identity?identity.query({type:"account.list"}):assembly?assembly.query({type:"identity.query",request:{type:"account.list"}}):null;
 return {
  listAssets:()=>readAssets().map(a=>({id:a.id,label:a.name||a.id})),
  listAccounts(){
   const result=readIdentity(),items=result?.data?.items??[];
   return [...items.map(a=>({engine:"identity-access",context:a.ownerId,id:a.id,login:a.login,label:a.login+" ("+a.kind+" / "+a.ownerId+")"})),
    ...accountSources.flatMap(read=>read().map(({engine,context,id,login,label})=>({engine,context,id,login,label})))];
  },
  ...(typeof openAgdlp==="function"?{openAgdlp}: {})
 };
}
