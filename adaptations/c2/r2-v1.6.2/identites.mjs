// Projection temporaire. Seules les différences entre les deux lectures sont conservées.
export function collectIdentityRows(i,cmd,args,put){
 const groups=new Map(i.groups.map(g=>[g.id,g]));
 if(cmd==="group.addMember"||cmd==="group.removeMember"){
  const {groupId,memberType,memberId}=args;
  const edge=i.groupMemberships.find(x=>x.groupId===groupId&&x.memberType===memberType&&x.memberId===memberId);
  if(!edge)return;
  const groupKind=groups.get(groupId).kind;
  const ref=groupId+"/"+memberId;
  if(memberType==="account")put("membre",ref,edge,"groupId memberId",{groupKind});
  if(memberType==="group")put("imbrication",ref,edge,"groupId memberId",{groupKind,memberKind:groups.get(memberId).kind});
  return;
 }
 if(cmd==="ou.assignObject"){
  const {kind,objectId}=args;
  const target=kind==="account"?i.accounts.find(x=>x.id===objectId&&x.kind==="domain"):
   kind==="group"?i.groups.find(x=>x.id===objectId&&x.kind!=="machine-local"):
   kind==="machine"?i.machineMemberships.find(x=>x.machineId===objectId&&x.joined):null;
  if(target)put("affectation_ou",objectId,{kind,ouId:target.ouId??null},"kind ouId");
  return;
 }
 if(cmd.startsWith("ou.")){
  for(const x of i.organizationalUnits){
   if(cmd==="ou.create"||x.id===args.ouId)put("ou",x.id,x,"name",{parentId:x.parentId??null});
  }
  return;
 }
 if(cmd.startsWith("account.")){
  for(const x of i.accounts){
   if(cmd==="account.create"||x.id===args.accountId)
    put("compte",x.id,x,"ownerId enabled kind",cmd==="account.create"&&x.ouId?{ouId:x.ouId}:{});
  }
  return;
 }
 if(cmd.startsWith("group.")){
  for(const x of i.groups){
   if(cmd==="group.create"||x.id===args.groupId)
    put("groupe",x.id,x,"ownerId name kind",x.ouId?{ouId:x.ouId}:{});
  }
  return;
 }
 for(const x of i.folders){
  put("dossier",x.id,x,"machineId parentId name");
  for(const t of x.acl??[]){
   const group=groups.get(t.principalId);
   if(group)put("droit",x.id+"/"+t.principalId,t,"principalId level inheritable",{folderId:x.id,groupKind:group.kind});
  }
 }
}
