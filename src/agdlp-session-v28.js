// Uniquement les ouvertures locales de l'acteur courant. Le contrôleur distant
// et les sessions déjà présentes dans un JSON n'alimentent pas ce raccourci.
export function createAgdlpSessions(assembly,permits){
 const opened=new Set();
 const read=request=>assembly.query({type:"identity.query",request}).data;
 let selected=null;
 function choices(reference){
  if(!opened.size)return [];
  const sessions=read({type:"session.list"})?.items??[];
  const accounts=read({type:"account.list"})?.items??[];
  const available=[];
  for(const id of opened){
   const session=sessions.find(s=>s.id===id&&s.active);
   const asset=session&&assembly.query({type:"asset.get",targetId:session.machineId}).asset;
   const admin=session&&{type:"identity.administration",machineId:session.machineId,accountId:session.accountId};
   if(asset?.status!=="En service"||asset.poweredOn===false||!read(admin)?.allowed){
    opened.delete(id);
    continue;
   }
   if(reference&&(!permits("identity.agdlp",reference)||!read({...admin,reference})?.allowed))continue;
   const account=accounts.find(a=>a.id===session.accountId);
   available.push({id,label:asset.name+" / "+account.login+" ("+id+")"});
  }
  return available;
 }
 const local={...assembly,dispatch(command){
  const result=assembly.dispatch(command);
  if(command?.type==="identity.command"&&command.params?.request?.type==="session.open"&&
     result.status==="applied"&&result.result?.success){
   opened.add(result.result.data.session.id);
   selected=null;
  }
  return result;
 }};
 const unsubscribe=assembly.subscribe(()=>{
  if(!opened.size)return;
  choices();
  if(!opened.has(selected))selected=null;
 });
 function clear(){opened.clear();selected=null;}
 return {
  local,choices,clear,
  get id(){return selected;},
  select(reference,id){
   selected=null;
   const eligible=choices(reference);
   if(!eligible.length)throw Error("Une session Windows administrateur est requise pour ce compte. Ouvrez-la depuis le bureau du poste ou du serveur.");
   if(!id&&eligible.length===1)id=eligible[0].id;
   if(!eligible.some(s=>s.id===id))throw Error("Choisissez une session Windows habilitée pour ce compte.");
   selected=id;
  },
  valid(reference,id){return selected===id&&choices(reference).some(s=>s.id===id);},
  destroy(){clear();unsubscribe();}
 };
}
