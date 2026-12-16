import {confirmC2} from "./c2-modal-v1.js";
import {byAssetName} from "./asset-name-order.js";
/* Administration pédagogique : les autorisations sont évaluées par Identity Access. */
export function mountAssemblyIdentityAdmin({root,assembly,session,commandId,assetId,accountId,role=null}){
 const doc=root.ownerDocument,el=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const q=request=>assembly.query({type:"identity.query",request}),items=type=>q({type}).data?.items??[];
 const notice=el("p");notice.setAttribute("role","status");
 if(!session){root.replaceChildren(el("p","Ouvrez une session Windows."));return {destroy(){root.replaceChildren();}};}
 const body=el("div");body.className="identity-admin-surface";root.replaceChildren(el("h3","Administration des identités"),notice,body);
 function command(type,params){const r=assembly.dispatch({commandVersion:1,id:commandId(),type:"identity.command",targetId:"identity",params:{request:{type,actorSessionId:session.id,params}},expectedRevision:assembly.getSnapshot().revision});const result=r.status==="applied"?r.result:r;notice.textContent=result.code??result.message??"";notice.dataset.success=String(result.success===true);return result;}
 const field=(title,node)=>{const l=el("label",title+" ");node.setAttribute("aria-label",title);l.append(node);return l;};
 const input=()=>{const n=el("input");n.required=true;return n;};
 const select=choices=>{const n=el("select");for(const [v,t] of choices)n.add(new Option(t,v));return n;};
 const button=(title,fn)=>{const b=el("button",title);b.type="button";b.onclick=fn;return b;};
 function refresh(){
  const selected=new Map([...body.querySelectorAll("select[data-asset-picker]")].map(picker=>[picker.dataset.assetPicker,picker.value]));
  const assetPicker=(name,choices)=>{
   const picker=select(choices);picker.dataset.assetPicker=name;
   if(choices.some(([id])=>id===selected.get(name)))picker.value=selected.get(name);
   return picker;
  };
  body.replaceChildren();
  const accounts=items("account.list"),groups=items("group.list"),ous=items("ou.list"),domain=q({type:"domain.status",sourceMachineId:assetId}).data?.domain;
  const assets=[...assembly.query({type:"asset.list"}).assets].sort(byAssetName);
  const labelOwner=id=>assets.find(a=>a.id===id)?.name??domain?.shortName??id;
  const accountOptions=accounts.map(a=>[a.id,labelOwner(a.ownerId)+" / "+a.login]);
  const groupOptions=groups.map(g=>[g.id,labelOwner(g.ownerId)+" / "+g.name]);
  const principals=[...accountOptions,...groupOptions];
  function section(title){const d=el("section");d.append(el("h4",title));
   const visible=!role||role==="smb"&&["Dossiers locaux et permissions NTFS","Partages SMB"].includes(title)||["identity","ad-ds"].includes(role)&&(["Comptes","Groupes","Rôles administratifs"].includes(title)||role==="ad-ds"&&(title==="Unités d'organisation"||title.startsWith("Domaine ")));
   if(visible)body.append(d);return d;}
  const ac=section("Comptes"),a=select(accountOptions),login=input(),scope=select([["local","Local"],...(domain?[["domain","Domaine"]]:[])]);
  if(accountId&&accounts.some(account=>account.id===accountId)){
   a.value=accountId;
   const ids=q({type:"identity.groups",accountId,machineId:assetId}).data?.groupIds??[];
   const memberships=el("ul");
   for(const id of ids)memberships.append(el("li",groupOptions.find(([key])=>key===id)?.[1]??id));
   ac.append(el("p","Groupes effectifs du compte associé"),memberships);
  }
  ac.append(field("Compte",a),field("Identifiant",login),field("Portée",scope),button("Créer le compte",()=>command("account.create",{kind:scope.value,ownerId:scope.value==="domain"?domain.id:assetId,login:login.value})),button("Renommer",()=>command("account.rename",{accountId:a.value,login:login.value})),button("Activer",()=>command("account.setEnabled",{accountId:a.value,enabled:true})),button("Désactiver",()=>command("account.setEnabled",{accountId:a.value,enabled:false})),button("Verrouiller",()=>command("account.setLocked",{accountId:a.value,locked:true})),button("Déverrouiller",()=>command("account.setLocked",{accountId:a.value,locked:false})),button("Réinitialiser le secret",()=>command("account.resetCredential",{accountId:a.value})),button("Supprimer le compte",()=>command("account.delete",{accountId:a.value})));
  const gsec=section("Groupes"),g=select(groupOptions),name=input(),kind=select([["machine-local","Local machine"],...(domain?[["domain-global","Global domaine"],["domain-local","Local domaine"]]:[])]),member=select(principals);
  gsec.append(field("Groupe",g),field("Nom",name),field("Type",kind),button("Créer le groupe",()=>command("group.create",{kind:kind.value,ownerId:kind.value==="machine-local"?assetId:domain.id,name:name.value})),button("Renommer le groupe",()=>command("group.rename",{groupId:g.value,name:name.value})),button("Supprimer le groupe",()=>command("group.delete",{groupId:g.value})),field("Membre",member));
  for(const [title,type] of [["Ajouter le membre","group.addMember"],["Retirer le membre","group.removeMember"]])gsec.append(button(title,()=>command(type,{groupId:g.value,memberId:member.value,memberType:accounts.some(a=>a.id===member.value)?"account":"group"})));
  const members=el("ul");function showMembers(){members.replaceChildren(...(q({type:"group.members",groupId:g.value}).data?.members??[]).map(m=>el("li",principals.find(([id])=>id===m.memberId)?.[1]??m.memberId)));}g.onchange=showMembers;showMembers();gsec.append(members);
  if(domain){
   const osec=section("Unités d'organisation"),ou=select(ous.map(o=>[o.id,o.name])),parent=select([["","Racine"],...ous.map(o=>[o.id,o.name])]),oname=input(),object=assetPicker("object",[...principals,...assets.map(a=>[a.id,a.name])]);
   osec.append(field("OU",ou),field("Nom",oname),field("Parent",parent),button("Créer OU",()=>command("ou.create",{name:oname.value,parentId:parent.value||null})),button("Renommer OU",()=>command("ou.rename",{ouId:ou.value,name:oname.value})),button("Déplacer OU",()=>command("ou.move",{ouId:ou.value,parentId:parent.value||null})),button("Supprimer OU",()=>command("ou.delete",{ouId:ou.value})),field("Objet",object),button("Affecter à OU",()=>command("ou.assignObject",{ouId:ou.value||null,objectId:object.value,kind:accounts.some(a=>a.id===object.value)?"account":groups.some(g=>g.id===object.value)?"group":"machine"})));
   const dsec=section("Domaine "+domain.shortName),machine=assetPicker("machine",assets.map(a=>[a.id,a.name]));dsec.append(field("Machine",machine),button("Joindre au domaine",()=>command("domain.joinMachine",{machineId:machine.value})),button("Quitter le domaine",()=>command("domain.leaveMachine",{machineId:machine.value})));
  }
  const roles=section("Rôles administratifs"),principal=select(principals),roleScope=select([["machine","Machine"],["domain","Domaine"]]);
  roles.append(field("Identité",principal),field("Portée",roleScope));for(const [title,type] of [["Accorder","administrator.grant"],["Retirer","administrator.revoke"]])roles.append(button(title,()=>command(type,{principalId:principal.value,scope:roleScope.value,...(roleScope.value==="machine"?{machineId:assetId}:{})})));
  const fs=section("Dossiers locaux et permissions NTFS"),folders=items("folder.list").filter(f=>f.machineId===assetId),folder=assetPicker("folder",folders.map(f=>[f.id,f.name])),parent=select([["","Racine"],...folders.map(f=>[f.id,f.name])]),folderName=input(),ace=select(principals),level=select([["read","Lecture"],["write","Écriture"],["admin","Contrôle total"]]),inherit=el("input");inherit.type="checkbox";inherit.checked=true;
  const acl=el("ul"),showAcl=()=>{acl.replaceChildren(...(folders.find(f=>f.id===folder.value)?.acl??[]).map(e=>el("li",(principals.find(([id])=>id===e.principalId)?.[1]??e.principalId)+" : "+e.level)));};folder.onchange=showAcl;showAcl();
  fs.append(field("Dossier",folder),field("Parent",parent),field("Nom",folderName),button("Créer le dossier",()=>command("folder.create",{machineId:assetId,parentId:parent.value||null,name:folderName.value})),button("Renommer le dossier",()=>command("folder.rename",{folderId:folder.value,name:folderName.value})),button("Supprimer le dossier",async()=>{if(await confirmC2("Supprimer ce dossier ?",doc,"Supprimer"))command("folder.delete",{folderId:folder.value});}),field("Identité",ace),field("Permission",level),field("Héritable",inherit),button("Appliquer NTFS",()=>command("ntfs.setPermission",{folderId:folder.value,principalId:ace.value,level:level.value,inheritable:inherit.checked})),button("Retirer NTFS",()=>command("ntfs.removePermission",{folderId:folder.value,principalId:ace.value})),acl);
  const smb=section("Partages SMB"),shares=items("share.list").filter(s=>s.machineId===assetId),chosenShare=assetPicker("share",shares.map(s=>[s.id,s.name])),shareFolder=assetPicker("share-folder",folders.map(f=>[f.id,f.name])),shareName=input(),shareAce=select(principals),shareLevel=select([["read","Lecture"],["write","Écriture"],["admin","Contrôle total"]]);
  const shareAcl=el("ul"),showShareAcl=()=>{shareAcl.replaceChildren(...(shares.find(s=>s.id===chosenShare.value)?.acl??[]).map(e=>el("li",(principals.find(([id])=>id===e.principalId)?.[1]??e.principalId)+" : "+e.level)));};chosenShare.onchange=showShareAcl;showShareAcl();
  smb.append(field("Partage",chosenShare),field("Dossier partagé",shareFolder),field("Nom",shareName),button("Créer le partage",()=>command("share.create",{machineId:assetId,folderId:shareFolder.value,name:shareName.value})),button("Renommer le partage",()=>command("share.rename",{shareId:chosenShare.value,name:shareName.value})),button("Supprimer le partage",async()=>{if(await confirmC2("Supprimer ce partage ?",doc,"Supprimer"))command("share.delete",{shareId:chosenShare.value});}),field("Identité",shareAce),field("Permission de partage",shareLevel),button("Appliquer le droit de partage",()=>command("share.setPermission",{shareId:chosenShare.value,principalId:shareAce.value,level:shareLevel.value})),button("Retirer le droit de partage",()=>command("share.removePermission",{shareId:chosenShare.value,principalId:shareAce.value})),shareAcl);
  const rules=section("Lecteurs réseau"),rule=select(items("driveRule.list").map(r=>[r.id,r.letter+":"])),share=select(items("share.list").map(s=>[s.id,s.name])),who=select(principals),letter=input();letter.maxLength=1;
  rules.append(field("Règle",rule),field("Identité",who),field("Partage",share),field("Lettre",letter),button("Créer la règle",()=>command("driveRule.create",{principalId:who.value,shareId:share.value,letter:letter.value.toUpperCase()})),button("Modifier la règle",()=>command("driveRule.update",{ruleId:rule.value,principalId:who.value,shareId:share.value,letter:letter.value.toUpperCase()})),button("Supprimer la règle",()=>command("driveRule.delete",{ruleId:rule.value})));
 }
 const unsub=assembly.subscribe(refresh);refresh();return {destroy(){unsub();root.replaceChildren();}};
}
