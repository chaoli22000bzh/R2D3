// Ne retenir que les droits stockés par le moteur. Une entrée convertie peut
// coexister avec l'entrée directe du même principal sur le même dossier.
function collectNtfsRows(i,cmd,args,put){
 const creation=cmd==="folder.create";
 const inheritance=cmd==="ntfs.disableInheritance"||cmd==="ntfs.enableInheritance";
 const principals=new Map();
 for(const x of i.accounts)principals.set(x.id,{accountKind:x.kind});
 for(const x of i.groups)principals.set(x.id,{groupKind:x.kind});
 for(const folder of i.folders){
  if(!creation&&folder.id!==args.folderId)continue;
  if(creation)put("dossier",folder.id,folder,"machineId parentId name");
  if(inheritance){
   const mode=cmd==="ntfs.enableInheritance"?"enable":args.mode;
   put("heritage_ntfs",folder.id,folder,"inheritanceEnabled",{mode});
  }
  for(const entry of folder.acl??[]){
   if(!creation&&!inheritance&&entry.principalId!==args.principalId)continue;
   const principal=principals.get(entry.principalId);
   if(!principal)throw Error("Identité NTFS absente");
   const source=entry.converted===true?"converted":"explicit";
   const ref=folder.id+"/"+entry.principalId+(source==="converted"?"/converted":"");
   put("droit",ref,entry,"principalId level inheritable",{folderId:folder.id,...principal,source});
  }
 }
}
