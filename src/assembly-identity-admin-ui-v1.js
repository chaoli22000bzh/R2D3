import {consoleFrame,qualified,outcome} from "./assembly-identity-session-ui-v1.js";
import {confirmC2} from "./c2-modal-v1.js";
import {byAssetName} from "./asset-name-order.js";
/* Administration pédagogique : les autorisations sont évaluées par Identity Access. */
function mountOriginalAdmin({root,assembly,session,commandId,assetId,accountId,role=null,complements=false,protectedLocalObjects=[]}){
 const doc=root.ownerDocument,el=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const q=request=>assembly.query({type:"identity.query",request}),items=type=>q({type}).data?.items??[];
 const notice=el("p");notice.setAttribute("role","status");
 if(!session){root.replaceChildren(el("p","Ouvrez une session Windows."));return {destroy(){root.replaceChildren();}};}
 const body=el("div");body.className="identity-admin-surface";root.replaceChildren(el("h3","Administration des identités"),notice,body);
 function command(type,params){
  const target=type.startsWith('account.')?params.accountId:type.startsWith('administrator.')?params.principalId:null
  if(target&&protectedLocalObjects.some(o=>o.type==='account'&&o.id===target)){
   notice.textContent='Ce compte local est protégé.';return
  }
 const r=assembly.dispatch({commandVersion:1,id:commandId(),type:"identity.command",targetId:"identity",params:{request:{type,actorSessionId:session.id,params}},expectedRevision:assembly.getSnapshot().revision});const result=r.status==="applied"?r.result:r;notice.textContent=outcome(result);notice.dataset.success=String(result.success===true);return result;}
 const field=(title,node)=>{const l=el("label",title+" ");node.setAttribute("aria-label",title);l.append(node);return l;};
 const input=()=>{const n=el("input");n.required=true;return n;};
 const select=choices=>{const n=el("select");for(const [v,t] of choices)n.add(new Option(t,v));return n;};
 const button=(title,fn)=>{const b=el("button",title);b.type="button";b.onclick=fn;return b;};
 let driveDraft=null,activeShare="";
 const drafts=new Map();
 function refresh(){
  const focused=doc.activeElement;
  const caret=focused?.dataset?.smbName&&body.contains(focused)?{id:activeShare,value:focused.value,start:focused.selectionStart,end:focused.selectionEnd,direction:focused.selectionDirection}:null;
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
  const accountOptions=accounts.map(a=>[a.id,qualified(assembly,assetId,a)]);
  const groupOptions=groups.map(g=>[g.id,labelOwner(g.ownerId)+" / "+g.name]);
  const principals=[...accountOptions,...groupOptions];
  function section(title){const d=el("section");d.append(el("h4",title));
   const visible=!role||role==="smb"&&["Dossiers locaux et permissions NTFS","Partages SMB","Lecteurs réseau"].includes(title)||["identity","ad-ds"].includes(role)&&(["Comptes","Groupes","Rôles administratifs"].includes(title)||role==="ad-ds"&&(title==="Unités d'organisation"||title.startsWith("Domaine ")));
   if(visible&&(!complements||["Lecteurs réseau","Rôles administratifs"].includes(title)))body.append(d);return d;}
  const ac=section("Comptes"),a=select(accountOptions),login=input(),scope=select([["local","Local"],...(domain?[["domain","Domaine"]]:[])]);
  if(accountId&&accounts.some(account=>account.id===accountId)){
   a.value=accountId;
   const ids=q({type:"identity.groups",accountId,machineId:assetId}).data?.groupIds??[];
   const memberships=el("ul");
   for(const id of ids)memberships.append(el("li",groupOptions.find(([key])=>key===id)?.[1]??id));
   ac.append(el("p","Groupes effectifs du compte associé"),memberships);
  }
  ac.append(field("Compte",a),field("Identifiant",login),field("Portée",scope),button("Créer le compte",()=>command("account.create",{kind:scope.value,ownerId:scope.value==="domain"?domain.id:assetId,login:login.value})),button("Renommer",()=>command("account.rename",{accountId:a.value,login:login.value})),button("Activer",()=>command("account.setEnabled",{accountId:a.value,enabled:true})),button("Désactiver",()=>command("account.setEnabled",{accountId:a.value,enabled:false})),button("Verrouiller",()=>command("account.setLocked",{accountId:a.value,locked:true})),button("Déverrouiller",()=>command("account.setLocked",{accountId:a.value,locked:false})),button("Réinitialiser le secret",()=>command("account.resetCredential",{accountId:a.value})),button("Supprimer le compte",()=>command("account.delete",{accountId:a.value})));
  // Conserver les références dans cette vue uniquement. Une cible disparue
  // exige un nouveau choix explicite, même après un second rafraîchissement.
  function identityPicker(key,choices){
   const picker=assetPicker(key,choices);
   if(selected.has(key)&&!choices.some(([id])=>id===selected.get(key)))picker.selectedIndex=-1;
   return picker;
  }
  const gsec=section("Groupes"),g=identityPicker("group",groupOptions),name=input(),kind=select([["machine-local","Local machine"],...(domain?[["domain-global","Global domaine"],["domain-local","Local domaine"]]:[])]),member=identityPicker("member",principals);
  gsec.append(field("Groupe",g),field("Nom",name),field("Type",kind),button("Créer le groupe",()=>command("group.create",{kind:kind.value,ownerId:kind.value==="machine-local"?assetId:domain.id,name:name.value})),button("Renommer le groupe",()=>command("group.rename",{groupId:g.value,name:name.value})),button("Supprimer le groupe",()=>command("group.delete",{groupId:g.value})),field("Membre",member));
  const groupButtons=[...gsec.querySelectorAll("button")].slice(1);
  const memberButtons=[];
  for(const [title,type] of [["Ajouter le membre","group.addMember"],["Retirer le membre","group.removeMember"]])memberButtons.push(button(title,()=>command(type,{groupId:g.value,memberId:member.value,memberType:accounts.some(a=>a.id===member.value)?"account":"group"})));
  gsec.append(...memberButtons);
  function updateButtons(){
   for(const b of groupButtons)b.disabled=!g.value;
   for(const b of memberButtons)b.disabled=!g.value||!member.value;
  }
  member.onchange=updateButtons;
  const members=el("ul");function showMembers(){updateButtons();if(!g.value){members.replaceChildren();return;}members.replaceChildren(...(q({type:"group.members",groupId:g.value}).data?.members??[]).map(m=>el("li",principals.find(([id])=>id===m.memberId)?.[1]??m.memberId)));}g.onchange=showMembers;showMembers();gsec.append(members);
  if(domain){
   const choices=ous.map(o=>[o.id,o.name]);
   const osec=section("Unités d'organisation"),ou=identityPicker("ou",choices);
   const parent=identityPicker("ouParent",[["","Racine"],...choices]),oname=input();
   const object=identityPicker("object",[...principals,...assets.map(a=>[a.id,a.name])]);
   const create=button("Créer OU",()=>command("ou.create",{name:oname.value,parentId:parent.value||null}));
   const rename=button("Renommer OU",()=>command("ou.rename",{ouId:ou.value,name:oname.value}));
   const move=button("Déplacer OU",()=>command("ou.move",{ouId:ou.value,parentId:parent.value||null}));
   const remove=button("Supprimer OU",()=>command("ou.delete",{ouId:ou.value}));
   const assign=button("Affecter à OU",()=>{
    if(!ou.value||!object.value)return;
    const kind=accounts.some(a=>a.id===object.value)?"account":groups.some(g=>g.id===object.value)?"group":"machine";
    command("ou.assignObject",{ouId:ou.value,objectId:object.value,kind});
   });
   function updateOU(){
    create.disabled=parent.selectedIndex<0;
    rename.disabled=remove.disabled=!ou.value;
    move.disabled=!ou.value||parent.selectedIndex<0;
    assign.disabled=!ou.value||!object.value;
   }
   ou.onchange=parent.onchange=object.onchange=updateOU;
   updateOU();
   osec.append(field("OU",ou),field("Nom",oname),field("Parent",parent),create,rename,move,remove,field("Objet",object),assign);
   const dsec=section("Domaine "+domain.shortName),machine=assetPicker("machine",assets.map(a=>[a.id,a.name]));dsec.append(field("Machine",machine),button("Joindre au domaine",()=>command("domain.joinMachine",{machineId:machine.value})),button("Quitter le domaine",()=>command("domain.leaveMachine",{machineId:machine.value})));
  }
  const roles=section("Rôles administratifs"),principal=select(principals.filter(([id])=>!protectedLocalObjects.some(o=>o.type==="account"&&o.id===id))),roleScope=select([["machine","Machine"],["domain","Domaine"]]);
  roles.append(field("Identité",principal),field("Portée",roleScope));for(const [title,type] of [["Accorder","administrator.grant"],["Retirer","administrator.revoke"]])roles.append(button(title,()=>command(type,{principalId:principal.value,scope:roleScope.value,...(roleScope.value==="machine"?{machineId:assetId}:{})})));
  const fs=section("Dossiers locaux et permissions NTFS"),folders=items("folder.list").filter(f=>f.machineId===assetId),folder=assetPicker("folder",folders.map(f=>[f.id,f.name])),parent=select([["","Racine"],...folders.map(f=>[f.id,f.name])]),folderName=input(),ace=select(principals),level=select([["read","Lecture"],["write","Écriture"],["admin","Contrôle total"]]),inherit=el("input");inherit.type="checkbox";inherit.checked=true;
  const acl=el("ul"),showAcl=()=>{acl.replaceChildren(...(folders.find(f=>f.id===folder.value)?.acl??[]).map(e=>el("li",(principals.find(([id])=>id===e.principalId)?.[1]??e.principalId)+" : "+e.level)));};folder.onchange=showAcl;showAcl();
  fs.append(field("Dossier",folder),field("Parent",parent),field("Nom",folderName),button("Créer le dossier",()=>command("folder.create",{machineId:assetId,parentId:parent.value||null,name:folderName.value})),button("Renommer le dossier",()=>command("folder.rename",{folderId:folder.value,name:folderName.value})),button("Supprimer le dossier",async()=>{if(await confirmC2("Supprimer ce dossier ?",doc,"Supprimer"))command("folder.delete",{folderId:folder.value});}),field("Identité",ace),field("Permission",level),field("Héritable",inherit),button("Appliquer NTFS",()=>command("ntfs.setPermission",{folderId:folder.value,principalId:ace.value,level:level.value,inheritable:inherit.checked})),button("Retirer NTFS",()=>command("ntfs.removePermission",{folderId:folder.value,principalId:ace.value})),acl);
  const smb=section("Partages SMB"),shares=items("share.list").filter(s=>s.machineId===assetId);
  const chosenShare=select([["","Nouveau partage"],...shares.map(s=>[s.id,s.name])]);
  const shareFolder=select([["","Choisir un dossier"],...folders.map(f=>[f.id,f.name])]);
  const shareName=input(),shareAce=select([["","Choisir une identité"],...principals]);
  const shareLevel=select([["read","Lecture"],["write","Écriture"],["admin","Contrôle total"]]);
  const shareAcl=el("ul"),byId=id=>shares.find(x=>x.id===id);
  const blank=()=>({folderId:"",name:"",principalId:"",level:"read"});
  // Un brouillon par cible, limité à cette console et à cette session.
  for(const [id,d] of drafts){
   const item=byId(id);
   if(id&&(!item||item.folderId!==d.folderId||item.name!==d.original))drafts.delete(id);
  }
  if(activeShare&&!byId(activeShare))activeShare="";
  const addShare=button("Créer le partage",()=>{
   if(addShare.disabled)return;
   const result=command("share.create",{machineId:assetId,folderId:shareFolder.value,name:shareName.value});
   if(result.success){
    drafts.delete("");activeShare=result.data?.share?.id??"";refresh();
   }
  });
  const renameShare=button("Renommer le partage",()=>{
   if(renameShare.disabled)return;
   const id=chosenShare.value;
   if(command("share.rename",{shareId:id,name:shareName.value}).success){drafts.delete(id);refresh();}
  });
  const deleteShare=button("Supprimer le partage",async()=>{
   const item=byId(chosenShare.value);
   if(!item||!await confirmC2("Supprimer le partage "+item.name+" ?",doc,"Supprimer"))return;
   if(smb.isConnected&&chosenShare.value===item.id)command("share.delete",{shareId:item.id});
  });
  const applyShare=button("Appliquer le droit de partage",()=>command("share.setPermission",{shareId:chosenShare.value,principalId:shareAce.value,level:shareLevel.value}));
  const revokeShare=button("Retirer le droit de partage",()=>command("share.removePermission",{shareId:chosenShare.value,principalId:shareAce.value}));
  function syncShare(){
   const item=byId(activeShare),valid=!!shareFolder.value&&!!shareName.value.trim();
   drafts.set(activeShare,{original:item?.name,folderId:item?.folderId??shareFolder.value,name:shareName.value,principalId:shareAce.value,level:shareLevel.value});
   addShare.disabled=!!item||!valid;
   renameShare.disabled=!item||!valid||item.name===shareName.value;
   deleteShare.disabled=shareAce.disabled=shareLevel.disabled=!item;
   applyShare.disabled=revokeShare.disabled=!item||!shareAce.value;
  }
  function displayShare(){
   const item=byId(activeShare),draft=drafts.get(activeShare)??blank();
   chosenShare.value=activeShare;
   // Le moteur ne déplace pas un partage lors d'un renommage.
   shareFolder.disabled=!!item;
   const folderId=item?.folderId??draft.folderId;
   shareFolder.value=folders.some(f=>f.id===folderId)?folderId:"";
   shareName.value=drafts.has(activeShare)?draft.name:(item?.name??"");
   shareAce.value=principals.some(([id])=>id===draft.principalId)?draft.principalId:"";
   shareLevel.value=draft.level;
   shareAcl.replaceChildren(...(item?.acl??[]).map(e=>el("li",(principals.find(([id])=>id===e.principalId)?.[1]??e.principalId)+" : "+e.level)));
   syncShare();
  }
  chosenShare.onchange=()=>{activeShare=chosenShare.value;displayShare();};
  shareName.oninput=shareFolder.onchange=shareAce.onchange=shareLevel.onchange=syncShare;
  shareName.dataset.smbName="1";
  smb.append(field("Partage",chosenShare),field("Dossier partagé",shareFolder),field("Nom",shareName),addShare,renameShare,deleteShare,field("Identité",shareAce),field("Permission de partage",shareLevel),applyShare,revokeShare,shareAcl);
  displayShare();
  if(caret&&caret.id===activeShare&&caret.value===shareName.value&&smb.isConnected){
   shareName.focus({preventScroll:true});shareName.setSelectionRange(caret.start,caret.end,caret.direction);
  }
  const rules=section("Lecteurs réseau");
  const entries=items("driveRule.list"),allShares=items("share.list");
  const rule=select([["","Nouveau mappage"],...entries.map(r=>[r.id,r.letter+":"])]);
  const who=select([["","Choisir une identité"],...principals]);
  const share=select([["","Choisir un partage"],...allShares.map(s=>[s.id,s.name])]);
  const letter=input();letter.maxLength=1;
  const stamp=r=>JSON.stringify([r.id,r.letter,r.principalId,r.shareId]);
  const load=r=>({id:r?.id??"",stamp:r?stamp(r):"",principalId:r?.principalId??"",shareId:r?.shareId??"",letter:r?.letter??""});
  const current=entries.find(r=>r.id===driveDraft?.id);
  if(!driveDraft||driveDraft.id&&(!current||stamp(current)!==driveDraft.stamp))driveDraft=load(null);
  const create=button("Créer le mappage",()=>save(false));
  const update=button("Modifier le mappage",()=>save(true));
  const remove=button("Supprimer le mappage",async()=>{
   const r=entries.find(x=>x.id===rule.value);
   if(!r||!await confirmC2("Supprimer le mappage "+r.letter+": ?",doc,"Supprimer"))return;
   if(!rules.isConnected||rule.value!==r.id)return;
   command("driveRule.delete",{ruleId:r.id});
  });
  function sync(){
   driveDraft={...driveDraft,principalId:who.value,shareId:share.value,letter:letter.value};
   const valid=who.value&&share.value&&/^[a-zA-Z]$/.test(letter.value);
   create.disabled=!!rule.value||!valid;
   update.disabled=!rule.value||!valid;
   remove.disabled=!rule.value;
  }
  function show(){
   rule.value=driveDraft.id;who.value=driveDraft.principalId;share.value=driveDraft.shareId;letter.value=driveDraft.letter;sync();
  }
  function save(edit){
   if(edit?update.disabled:create.disabled)return;
   const data={principalId:who.value,shareId:share.value,letter:letter.value.toUpperCase()};
   const result=command(edit?"driveRule.update":"driveRule.create",edit?{...data,ruleId:rule.value}:data);
   if(result.success){const id=edit?rule.value:result.data?.rule?.id;driveDraft=load(items("driveRule.list").find(r=>r.id===id));refresh();}
  }
  rule.onchange=()=>{driveDraft=load(entries.find(x=>x.id===rule.value));show();};
  who.onchange=share.onchange=letter.oninput=sync;
  rules.append(field("Mappage",rule),field("Identité",who),field("Partage",share),field("Lettre",letter),create,update,remove);
  show();
 }
 const unsub=assembly.subscribe(refresh);refresh();return {destroy(){unsub();root.replaceChildren();}};
}

function mountDomainConsole(ui,{root,assembly,assetId,session,commandId}){
 const doc=root.ownerDocument;
 ui.innerHTML=`<style>*{box-sizing:border-box}#console{--paper:white;--ui:#f1f1f1;--line:#c7c7c7;--ink:#151515;--btn:#e6e6e6;--edge:#979797;--hover:#e6f4ff;--sel:#cde8ff;--focus:#0078d7;--sub:#415873;margin:0;height:100%;background:#cedae4;color:var(--ink);font:14px "Segoe UI",Arial,sans-serif;display:flex;flex-direction:column;user-select:none}
#console.dark{color-scheme:dark;--paper:#202224;--ui:#292b2e;--line:#505458;--ink:#f3f4f6;--btn:#393d41;--edge:#858990;--hover:#29465b;--sel:#165379;--focus:#62bcff;--sub:#bfd9ef;background:#101b25}
header,.title,nav,footer,.row,.tools,.tabs{display:flex;align-items:center}header{background:#123450;color:white;padding:8px 16px;gap:20px;font-size:14px}header b{font-size:18px;border-right:1px solid #718699;padding-right:15px}header button{background:#006cbd;color:white;border:1px solid #64b2ef;border-radius:4px;padding:5px 13px}header button:hover{background:#075897}.push{margin-left:auto}main{margin:12px 15px;flex:1;min-height:0;display:flex;flex-direction:column;background:var(--paper);border:1px solid var(--edge);box-shadow:0 4px 14px #0002}
.title{height:34px;background:var(--paper);padding-left:9px;gap:6px;flex-shrink:0}.title span{padding:0 16px;color:var(--sub)}
button,input,select{color:inherit;font:inherit;border:1px solid var(--edge);background:var(--btn);padding:4px 12px}button:hover:enabled,tr:hover,aside summary:hover{background:var(--hover);border-color:var(--focus)}button:active:enabled{background:var(--sel);transform:translateY(1px)}button:disabled{opacity:.5}button:focus-visible,summary:focus-visible,tr:focus-visible{outline:1px dotted currentColor;outline-offset:-3px}
nav button,.tools button,summary button,.title button,#menu button{background:none;border-color:transparent;padding:3px 9px}nav{padding-left:3px;border-bottom:1px solid var(--line)}.tools{background:var(--ui);gap:1px;padding:2px 6px;border-bottom:1px solid var(--line)}.tools button{padding:3px 5px}.tools i{height:21px;border-left:1px solid var(--line);margin:0 5px}svg{width:18px;height:18px;vertical-align:middle;flex-shrink:0}.workspace{display:grid;grid-template-columns:clamp(265px,26%,365px) 1fr;flex:1;min-height:0}aside,section{overflow:auto}aside{border-right:4px ridge var(--ui);padding:5px 2px;white-space:nowrap}details{margin-left:19px}aside>details{margin:0}summary{cursor:default;color:var(--sub);line-height:26px}summary span,aside button{color:var(--ink)}aside button{display:block;background:none;border:1px solid transparent;margin-left:33px;padding:3px 5px}aside svg,td svg{margin-right:5px}table{width:100%;border-collapse:collapse;white-space:nowrap;text-align:left}th{font-weight:400;border-right:1px solid var(--line);border-bottom:1px solid var(--line);color:var(--sub);padding:5px 8px}td{padding:3px 8px}tr.sel,aside button.sel,button.active{background:var(--sel);outline:1px solid var(--focus);outline-offset:-1px}footer{background:var(--ui);padding:5px 10px;border-top:1px solid var(--line);gap:14px;font-size:13px}footer span+span{border-left:1px solid var(--line);padding-left:14px}dialog,#menu{background:var(--ui);color:inherit;border:1px solid var(--edge);padding:0;box-shadow:0 12px 34px #0004}dialog{width:min(485px,96vw);max-height:96vh}dialog::backdrop{background:#00000008}dialog .title button{font-size:18px;width:44px}dialog .title button:hover{background:#c42b1c;color:white}.inner{padding:13px}.tabs{align-items:end}.tabs button{border-color:var(--line);padding:4px 10px}.tabs .current{background:var(--paper);padding-top:7px;border-bottom-color:var(--paper);margin-bottom:-1px;z-index:1}.panel{background:var(--paper);border:1px solid var(--line);padding:16px;min-height:min(350px,58vh)}.row{gap:7px;margin-top:10px}.end{justify-content:end}.row button{min-width:86px}.yes{outline:2px solid var(--focus);outline-offset:-2px}.box table{white-space:normal;overflow-wrap:anywhere}.box td:first-child{min-width:135px}.box{height:min(240px,36vh);overflow:auto;border:1px solid var(--edge);margin-top:5px;background:var(--paper)}input,select{background:var(--paper);width:100%;margin:5px 0 11px;padding:4px}fieldset{border:1px solid var(--line);margin:12px 0;padding:10px}fieldset label{display:block;margin:5px}input[type=radio]{width:auto;margin:0 6px}#menu{position:fixed;z-index:3;padding:3px;min-width:195px}#menu button{display:block;width:100%;text-align:left;padding:5px 24px}hr{border:none;border-top:1px solid var(--line)}p{line-height:1.55}.muted{color:var(--sub)}.note{min-height:18px;color:var(--sub);margin-top:7px}
tr:focus-visible,button:focus-visible,summary:focus-visible,.box:focus-visible,#list:focus-visible{outline:2px solid var(--focus);outline-offset:-2px}
tr.sel td:first-child{box-shadow:inset 4px 0 var(--focus)}
dialog .title,.panel .row,footer span,.inner label{overflow-wrap:anywhere}
dialog .title{height:auto;min-height:34px}
#target,#msg{max-width:31%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.box{height:min(222px,34vh)}.note{font-size:13px}
#console{margin:auto;width:min(1220px,97vw);height:min(800px,95vh);padding:0;max-height:97vh;max-width:99vw}
#console:not([open]){display:none}
#launch{background:#0966ac;color:white;border:1px solid #447da5;border-radius:4px;padding:7px 12px;font:14px "Segoe UI",sans-serif}
#launch:hover{background:#07518a}
#launch:active{background:#12406a}
#console main{margin:0}
#console .workspace{grid-template-columns:min(30%,295px) minmax(0,1fr)}
#tree button{margin:0;max-width:100%;overflow:hidden;text-overflow:ellipsis}
#console .tools{flex-wrap:wrap}
#console td{max-width:320px;overflow:hidden;text-overflow:ellipsis}
#console #msg{max-width:none;white-space:normal;flex:1}
#console .error{border-left:4px solid #e58b25;padding:7px;background:var(--paper);overflow-wrap:anywhere}
#console .title button{margin-left:auto}
#console dialog{width:min(580px,94vw);overflow:auto}
#console .panel{min-height:180px}
#console .inner{overflow-wrap:anywhere}
#console .box{height:184px}
#console .box table{white-space:normal}
#console .row{flex-wrap:wrap}
#console select,#console option{color:var(--ink);background:var(--paper)}
#console .tools button:disabled{opacity:.42}
#console .tools button:hover:enabled{background:var(--hover)}
#console .tools svg{margin-right:4px}
#console #menu button:disabled{opacity:.45}
#console #menu{max-height:85vh;overflow:auto}
</style>
<button id="launch">Utilisateurs et ordinateurs Active Directory</button>
<dialog id="console" aria-label="Utilisateurs et ordinateurs Active Directory"><main>
<div class="title" id="caption"></div>
<nav><button id="file">Fichier</button><button id="action">Action</button><button id="view">Affichage</button></nav>
<div class="tools" id="tools"></div>
<div class="workspace"><aside id="tree"></aside><section><table><thead><tr><th>Nom</th><th>Type</th><th>Informations</th></tr></thead><tbody id="list"></tbody></table></section></div>
<footer><span id="count"></span><span id="msg" role="status"></span><span id="domain"></span></footer></main>
<div id="menu" hidden></div></dialog>`;
const folder='<path fill="#edb442" stroke="#ba8627" d="M1 3h8l3 3h11v14H1z"/><path fill="#ffda79" d="M2 9h21v10H2z"/>',person='<path fill="#2479bc" stroke="#15588e" d="M2 21v-4q7-8 14 0v4z"/><circle cx="9" cy="8" r="5" fill="#ffd7a3" stroke="#925925"/><path fill="#74522c" d="M4 8q0-9 10-4v4l-3-3z"/>'
function icon(k){return '<svg viewBox="0 0 24 24" aria-hidden="true">'+({folder,ou:folder+'<path stroke="#885e19" fill="#fff3cd" d="M9 10h10v8H9zM11 13h6m-6 2h5"/>',user:person,group:'<path fill="#519368" d="M11 19V14q6-7 12 0v5z"/><circle cx="17" cy="7" r="4" fill="#eab782" stroke="#654129"/>'+person,pc:'<path fill="#758798" d="M1 2h22v16H1zM10 17h4v4h5v2H5v-2h5z"/><path fill="#72caef" d="M3 4h18v12H3z"/>',domain:'<path fill="#6688a1" stroke="#34526c" d="M9 1h6v8H9zM2 14h6v8H2zm14 0h6v8h-6zM12 9v3H5v2m7-2h7v2"/>',refresh:'<path fill="none" stroke="#48914b" stroke-width="2.5" d="M20 10a8 8 0 1 0 0 5M20 3v7h-7"/>',prop:'<path fill="white" stroke="#666" d="M4 2h16v20H4z"/><path stroke="#2483c3" stroke-width="2" d="M7 7h10M7 11h10M7 15h7"/>',up:folder+'<path fill="#287b38" d="M12 3l7 8h-5v7h-4v-7H5z"/>',back:'<path fill="#3789cd" d="M1 12L11 2v7h12v6H11v7z"/>',next:'<path fill="#3789cd" d="M23 12L13 2v7H1v6h12v7z"/>'}[k]||folder)+'</svg>'}
function highlight(lines,ids,selected){
 const index=ids.indexOf(selected)
 lines.forEach((r,i)=>{r.tabIndex=i===index?0:-1;r.classList.toggle('sel',i===index);r.setAttribute('aria-selected',i===index)})
}
function listKeys(box,lines,ids,get,choose,open){
 box.onkeydown=e=>{
  const i=ids.indexOf(get())
  if(e.key==='Enter'&&i>=0){e.preventDefault();open(ids[i]);return}
  if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key)||!ids.length)return
  e.preventDefault()
  const j=e.key==='Home'?0:e.key==='End'?ids.length-1:i<0?(e.key==='ArrowDown'?0:ids.length-1):Math.max(0,Math.min(ids.length-1,i+(e.key==='ArrowDown'?1:-1)))
  choose(ids[j]);lines[j].focus()
 }
}
 const $=id=>ui.getElementById(id), frame=$('console'), menu=$('menu');
const detachFrame=consoleFrame(frame,assembly,assetId,session)

 const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const node=(tag,text)=>{const n=doc.createElement(tag);if(text!=null)n.textContent=text;return n};
 function button(name,fn,parent,disabled=false){
  const n=node('button',name);n.type='button';n.onclick=fn;n.disabled=disabled;parent.append(n);return n;
 }
 const q=(type,args={})=>assembly.query({type:'identity.query',request:{type,...args}}).data;
 const items=type=>q(type+'.list')?.items||[];
 const saved=new Map(), selections=new Map(), past=[], future=[];
 let dir=null, data, stamp='', busy=false, destroyed=false;
 const selected=()=>data.objects.get(saved.get(dir));
 const label=o=>o.login||o.name;
 const types={account:'Utilisateur',ou:'Unité d’organisation',global:'Groupe de sécurité · Global',local:'Groupe de sécurité · Domaine local'};
 function project(){
  const status=q('domain.status',{sourceMachineId:assetId}), domain=status?.domain;
  const active=items('session').find(s=>s.id===session.id&&s.machineId===assetId&&s.active);
  const accounts=items('account'), actor=accounts.find(a=>a.id===active?.accountId);
  const blocked=!active||active.accountId!==session.accountId?'Session fermée ou remplacée.':!actor?.enabled||actor.locked?'Compte désactivé ou verrouillé.':!domain?'Aucun domaine configuré.':!status.directoryAvailable?'Contrôleur de domaine indisponible.':
   !q('identity.administration',{machineId:assetId,accountId:actor.id,reference:{engine:'identity-access',id:actor.id,context:actor.ownerId}})?.allowed||actor.kind!=='domain'?'Cette session ne permet pas d’administrer le domaine.':'';
  const objects=new Map(),edges=new Map();
  if(!blocked){
   for(const o of items('ou'))objects.set(o.id,{...o,type:'ou',parent:o.parentId??null});
   for(const a of accounts)if(a.kind==='domain'&&a.ownerId===domain.id)objects.set(a.id,{...a,type:'account',parent:a.ouId??null});
   for(const g of items('group'))if(g.ownerId===domain.id&&['domain-global','domain-local'].includes(g.kind)){
    objects.set(g.id,{...g,type:g.kind.slice(7),parent:g.ouId??null});
    edges.set(g.id,q('group.members',{groupId:g.id})?.members.map(m=>m.memberId)??[]);
   }
  }
  
  const memberships=blocked?[]:q('domain.machineMemberships',{sourceMachineId:assetId,actorSessionId:session.id})?.items||[];
  return {domain,actor,objects,edges,blocked,memberships};
 }
 const inspect=state=>JSON.stringify([state.blocked,state.domain,state.memberships,[...state.objects],[...state.edges]]);
 const ous=()=>[...data.objects.values()].filter(o=>o.type==='ou');
 function path(id){
  const names=[];while(id&&data.objects.has(id)){const o=data.objects.get(id);names.unshift(label(o));id=o.parent}
  return [data.domain?.dnsName,...names].join('/');
 }
 const say=(text,error=false)=>{const n=$('msg');n.textContent=text;n.classList.toggle('error',error)};
 const dialogs=()=>[...frame.querySelectorAll('dialog[open]')];
 function refresh(force=false){
  if(destroyed||busy||!frame.open)return;
  const next=project(),key=inspect(next);
  if(!force&&key===stamp)return;
  const recovered=data?.blocked&&!next.blocked;
  const changed=stamp&&key!==stamp;
  data=next;stamp=key;
  if(recovered)say('Accès au domaine rétabli.');
  if(changed&&dialogs().length){
   for(const d of dialogs().reverse())d.close();
   say('Annuaire modifié. Les changements provisoires ont été abandonnés. Vérifiez la cible.',true);
  }
  if(dir&&!data.objects.has(dir)){dir=null;saved.clear();say('Unité indisponible. Sélectionnez une nouvelle cible.',true)}
  if(data.blocked){selections.clear();saved.clear();past.length=future.length=0;say(data.blocked,true)}
  else if(changed&&!dialogs().length&&!$('msg').classList.contains('error'))say('Annuaire actualisé.');
  draw();
 }
 // Seuls les gestes explicites suivent le chemin de commande tracé par l’hôte.
 function send(type,params){
  if(destroyed||!frame.open||data.blocked||inspect(project())!==stamp){refresh(true);return {success:false,code:'revision_conflict'}}
  busy=true;
  try{
   const r=assembly.dispatch({commandVersion:1,id:commandId(),type:'identity.command',targetId:'identity',
    params:{request:{type,actorSessionId:session.id,params}},expectedRevision:assembly.getSnapshot().revision});
   return r.status==='applied'?r.result:{success:false,code:r.code};
  }finally{busy=false;data=project();stamp=inspect(data)}
 }
 const errors={
  account_referenced:'Ce compte est utilisé. Vérifiez les sessions, groupes, rôles et permissions.',
  group_referenced:'Ce groupe est utilisé. Vérifiez les membres, les rôles, les permissions et les lecteurs.',
  organizational_unit_not_empty:'Déplacez d’abord les objets et les sous-unités.',
  invalid_parent_ou:'Une unité ne peut pas être déplacée sous elle-même ou sous un descendant.',
  administrator_required:'Vous ne disposez pas des droits nécessaires pour cette opération.',
  administrator_already_granted:'Ce rôle est déjà attribué.',administrator_not_found:'Cette attribution de rôle est introuvable.',
  membership_exists:'Ce membre appartient déjà au groupe.',membership_scope_invalid:'Ce type de membre est incompatible avec le groupe.',
  machine_not_domain_member:'Cet ordinateur ne fait pas partie du domaine.',membership_unchanged:'Cet ordinateur est déjà dans cet état.',
  revision_conflict:'Les données ont changé. Actualisez la console et recommencez.',
  forbidden:'Cette action n’est pas autorisée dans la séance.',domain_controller_unavailable:'Contrôleur de domaine indisponible.'
 };
 const message=code=>errors[code]||(/duplicate/.test(code)?'Nom invalide ou déjà utilisé pour cette catégorie.':'Opération refusée. Vérifiez la cible, la session et vos droits.');
 function status(d,text,error=false){const n=d.querySelector('.note');n.textContent=text;n.classList.toggle('error',error)}
 function win(title,html,ok,apply){
  const d=node('dialog');d.setAttribute('aria-label',title);
  d.innerHTML='<div class="title">'+esc(title)+'</div><div class="inner"><div class="content">'+html+'</div><div class="note" role="status"></div><div class="row end"></div></div>';
  button('×',()=>d.close(),d.firstChild).setAttribute('aria-label','Fermer');
  d.addEventListener('keydown',e=>{
   if(e.key==='Enter'&&e.target.matches('input:not([type=radio]),select')){e.preventDefault();d.querySelector('.yes')?.click()}
  });
  const bar=d.querySelector('.end');
  if(ok)button('OK',()=>ok(d),bar).className='yes';
  button(ok?'Annuler':'Fermer',()=>d.close(),bar);
  if(apply)d.apply=button('Appliquer',()=>apply(d),bar,true);
  frame.append(d);d.onclose=()=>d.remove();d.showModal();
  (d.querySelector('input:not(:disabled),select:not(:disabled)')||bar.children[ok?1:0]).focus();return d;
 }
 function execute(d,type,params){
  const result=send(type,params);
  if(!result.success){
   const denied=type==='domain.joinMachine'&&result.code==='administrator_required';
   status(d,denied?'Pour joindre cet ordinateur, il faut les droits d’administration sur la machine et sur le domaine.':message(result.code),true);return;
  }
  const created=result.data?.account||result.data?.group||result.data?.ou;
  if(created)saved.set(dir,created.id);
  d.close();refresh(true);say(data.blocked||'Commande appliquée.',!!data.blocked);
 }
 function table(box,objects,id,choose,open,context){
  const ids=objects.map(o=>o.id);
  box.innerHTML=objects.map(o=>'<tr><td>'+icon(o.type==='account'?'user':o.type==='ou'?'ou':'group')+esc(o.displayName||label(o))+'</td><td>'+types[o.type]+'</td><td>'+esc(box===$('list')?(o.login?[o.login,!o.enabled?'Désactivé':'',o.locked?'Verrouillé':''].filter(Boolean).join(' · '):''):path(o.parent))+'</td></tr>').join('');
  const rows=[...box.rows];
  function mark(k){id=ids.includes(k)?k:null;highlight(rows,ids,id);box.tabIndex=id?-1:0;choose(id)}
  rows.forEach((tr,i)=>{
   tr.onclick=()=>{mark(ids[i]);tr.focus()};
   tr.ondblclick=()=>open(ids[i]);
   if(context)tr.oncontextmenu=e=>{e.preventDefault();tr.onclick();context(e)};
  });
  listKeys(box,rows,ids,()=>id,mark,open);mark(id);
 }
 function go(id,record=true){
  if(id&&!data.objects.has(id))return;
  if(record&&id!==dir){past.push(dir);future.length=0}
  dir=id;say('');draw();($('list').querySelector('.sel')||$('list')).focus();
 }
 function draw(){
  menu.hidden=true;
  for(const stack of [past,future])for(let i=stack.length-1;i>=0;i--)if(stack[i]&&!data.objects.has(stack[i]))stack.splice(i,1);
  const focus=$('list').contains(ui.activeElement),tree=$('tree'),top=tree.scrollTop;
  tree.replaceChildren();$('domain').textContent=data.domain?.shortName||'';
  if(!data.blocked){
   function branch(id,depth){
    const b=button('',()=>go(id),tree);b.innerHTML=icon(id?'ou':'domain')+esc(id?label(data.objects.get(id)):data.domain.dnsName);
    b.style.paddingLeft=(6+depth*16)+'px';b.classList.toggle('sel',id===dir);
    for(const o of ous().filter(x=>x.parent===id))branch(o.id,depth+1);
   }
   branch(null,0);tree.scrollTop=top;
  }
  const rows=[...data.objects.values()].filter(o=>o.parent===dir).sort((a,b)=>(a.displayName||label(a)).localeCompare(b.displayName||label(b),'fr'));
  $('count').textContent=rows.length+' objet(s)';
  table($('list'),rows,saved.get(dir),id=>{saved.set(dir,id);tools()},open,e=>popup(e,'action'));
  if(focus)($('list').querySelector('.sel')||$('list')).focus();
 }
 function open(id){const o=data.objects.get(id);if(o)o.type==='ou'?go(id):properties(o)}
 function tools(){
  const t=$('tools');t.replaceChildren();
  const add=(i,name,fn,off)=>{const b=button('',fn,t,!!off);b.innerHTML=icon(i)+name;b.title=name};
  add('back','Précédent',()=>{future.push(dir);go(past.pop(),false)},!past.length);
  add('next','Suivant',()=>{past.push(dir);go(future.pop(),false)},!future.length);
  add('up','Parent',()=>go(data.objects.get(dir)?.parent??null),!dir);
  add('prop','Propriétés',()=>properties(selected()),!selected());
  for(const [i,n,k] of [['user','Utilisateur','account'],['group','Groupe','group'],['ou','Unité d’organisation','ou']])add(i,n,()=>edit(k),data.blocked);
  add('refresh','Actualiser',()=>refresh(true));
 }
 function popup(e,mode){
  menu.replaceChildren();const o=selected();
  function add(text,fn,off=false){button(text,()=>{menu.hidden=true;fn()},menu,off)}
  if(mode==='file')add('Fermer',()=>frame.close());
  if(mode==='view')add('Actualiser',()=>refresh(true));
  if(mode==='action'){
   add('Propriétés',()=>properties(o),!o);
   add('Renommer',()=>edit(o.type,o),!o);
   add('Déplacer…',()=>move(o),!o);
   add('Supprimer',()=>confirm(o,'Supprimer',o.type==='account'?'account.delete':o.type==='ou'?'ou.delete':'group.delete'),!o);
   if(o?.login){
    add(o.enabled?'Désactiver':'Activer',()=>confirm(o,o.enabled?'Désactiver':'Activer','account.setEnabled',{enabled:!o.enabled}));
    add(o.locked?'Déverrouiller':'Verrouiller',()=>confirm(o,o.locked?'Déverrouiller':'Verrouiller','account.setLocked',{locked:!o.locked}));
    add('Réinitialiser le code fictif',()=>confirm(o,'Réinitialiser le code de','account.resetCredential'));
   }
   if(o&&o.type!=='ou')for(const [v,k] of [['Accorder','grant'],['Retirer','revoke']])add(v+' le rôle administrateur du domaine',()=>confirm(o,v+' le rôle administrateur du domaine pour','administrator.'+k,{scope:'domain',principalId:o.id}));
   add('Ordinateurs du domaine…',machines,!!data.blocked);
  }
  menu.hidden=false;
  menu.style.left=Math.max(0,Math.min(e.clientX,doc.defaultView.innerWidth-menu.offsetWidth))+'px';
  menu.style.top=Math.max(0,Math.min(e.clientY,doc.defaultView.innerHeight-menu.offsetHeight))+'px';
  menu.querySelector(':enabled')?.focus();
 }
 const kind=o=>o.type==='account'?'account':o.type==='ou'?'ou':'group';
 function confirm(o,verb,type,params={}){
  win(verb,'<p>'+esc(verb+' « '+label(o)+' » ?')+'</p>',d=>execute(d,type,type.startsWith('administrator')?params:{[kind(o)+'Id']:o.id,...params}));
 }
 const destinations=()=>'<option value="">Racine du domaine</option>'+ous().map(o=>'<option value="'+esc(o.id)+'">'+esc(path(o.id))+'</option>').join('');
 function move(o){
  win('Déplacer '+label(o),'<label>Destination<select>'+destinations()+'</select></label>',d=>{
   const ouId=d.querySelector('select').value||null;
   if(o.type==='ou')execute(d,'ou.move',{ouId:o.id,parentId:ouId});
   else execute(d,'ou.assignObject',{ouId,objectId:o.id,kind:kind(o)});
  });
 }
 function machines(){
  const assets=assembly.query({type:'asset.list'}).assets.filter(a=>q('identity.machine',{machineId:a.id})?.machine);
  const d=win('Ordinateurs du domaine','<p data-current-ou role="status"></p><label>Ordinateur<select><option value="">Choisir un ordinateur</option>'+assets.map(a=>'<option value="'+esc(a.id)+'">'+esc(a.name)+'</option>').join('')+'</select></label><label>Destination<select>'+destinations()+'</select></label><div class="row"></div>');
  for(const [text,type] of [['Joindre','domain.joinMachine'],['Quitter','domain.leaveMachine'],['Affecter à l’unité','ou.assignObject']]){
   button(text,()=>{
    const [m,u]=d.querySelectorAll('select');if(!m.value)return status(d,'Choisissez un ordinateur.',true);
    if(!q('identity.machine',{machineId:m.value})?.machine)return status(d,'Ordinateur indisponible. Rouvrez la liste.',true);
    win(text,'<p>'+esc(text+' · '+m.selectedOptions[0].text+(type==='ou.assignObject'?' → '+u.selectedOptions[0].text:''))+' ?</p>'+(type==='domain.leaveMachine'?'<p>Après la sortie du domaine, le compte devra disposer de droits sur cet ordinateur pour le joindre à nouveau.</p>':''),c=>{
     execute(c,type,type==='ou.assignObject'?{kind:'machine',objectId:m.value,ouId:u.value||null}:{machineId:m.value});if(!c.open)d.close();
    });
   },d.querySelector('.content .row'));
  }
  const [machine,destination]=d.querySelectorAll('select')
  const current=d.querySelector('[data-current-ou]')
  const buttons=d.querySelectorAll('.content .row button')
  function display(){
   const entry=data.memberships.find(m=>m.machineId===machine.value)
   current.textContent=!machine.value?'Sélectionnez un ordinateur.':!entry?'État indisponible.':
    !entry.joined?'Hors du domaine':entry.ouId?'Unité actuelle · '+path(entry.ouId):'Racine du domaine'
   destination.disabled=!entry?.joined
   destination.value=entry?.ouId||''
   buttons[0].disabled=!entry||entry.joined
   buttons[1].disabled=buttons[2].disabled=!entry?.joined
  }
  machine.onchange=display
  display()
 }
 function edit(k,o){
  const type=o?kind(o):k;
  const d=win(o?'Renommer '+label(o):'Nouvel objet · '+({account:'Utilisateur',group:'Groupe',ou:'Unité d’organisation'})[type],
   '<p>'+esc(path(dir))+'</p><label>'+(type==='account'?'Identifiant':'Nom')+'<input maxlength="159" value="'+esc(o?label(o):'')+'"></label>'+
   (type==='account'?'<label>Nom complet<input value="'+esc(o?.displayName)+'"></label>':'')+
   (type==='group'&&!o?'<fieldset><legend>Étendue du groupe</legend><label><input type="radio" name="scope" value="domain-global" checked>Globale</label><label><input type="radio" name="scope" value="domain-local">Domaine local</label><label><input type="radio" disabled>Universelle</label></fieldset><fieldset><legend>Type</legend><label><input type="radio" checked disabled>Sécurité</label><label><input type="radio" disabled>Distribution</label></fieldset>':''),
   d=>{
    const [input,full]=d.querySelectorAll('input'),name=input.value.trim();
    if(!name||/[\\/\x00-\x1f]/.test(name))return status(d,'Saisissez un nom sans barre oblique ni caractère de contrôle.',true);
    const params=type==='account'?{login:name,displayName:full.value.trim()||name}:{name};
    if(o)params[type+'Id']=o.id;
    else if(type==='ou')params.parentId=dir;
    else Object.assign(params,{kind:type==='account'?'domain':d.querySelector(':checked').value,ownerId:data.domain.id,ouId:dir});
    execute(d,type+(o?'.rename':'.create'),params);
   });d.querySelector('input').select();
 }
 function properties(o,readOnly=false){
  if(!o)return;
  const group=kind(o)==='group',members='Membres';
  const tabs=['Général',...(group?[members]:[]),...(o.type==='ou'?[]:['Membre de'])];
  let draft=[...(data.edges.get(o.id)||[])],tab=tabs[0];
  const d=win('Propriétés de '+label(o),'',()=>apply(true),()=>apply(false));
  const diff=()=>{
   const base=data.edges.get(o.id)||[];
   return [...base.filter(x=>!draft.includes(x)).map(x=>[x,'removeMember']),...draft.filter(x=>!base.includes(x)).map(x=>[x,'addMember'])];
  };
  function apply(close){
   let count=0;
   for(const [memberId,action] of diff()){
    const m=data.objects.get(memberId);
    if(!m)return refresh(true);
    const r=send('group.'+action,{groupId:o.id,memberType:kind(m),memberId});
    if(!r.success){
     if(d.open){paint();status(d,(count?count+' modification(s) déjà appliquée(s). ':'')+message(r.code),true)}
     return;
    }
    count++;
    if(data.blocked){d.close();refresh(true);return}
   }
   if(count){draw();say('Appartenances mises à jour.')}
   if(close)d.close();else{paint();status(d,'Modifications appliquées.')}
  }
  function paint(){
   const content=d.querySelector('.content');content.innerHTML='<div class="tabs"></div><div class="panel"></div>';
   const panel=content.lastChild;
   for(const name of tabs){
    const b=button(name,()=>{tab=name;paint();content.querySelector('.current').focus()},content.firstChild);
    if(name===tab)b.className='current';
   }
   if(group)button('Géré par',null,content.firstChild,true);
   d.apply.disabled=readOnly||!diff().length;
   if(tab==='Général'){
    panel.innerHTML='<p>'+esc(types[o.type])+'</p><p>'+esc(path(o.id))+'</p>';
    if(group)panel.insertAdjacentHTML('beforeend','<fieldset><legend>Étendue du groupe</legend>'+['Domaine local','Globale','Universelle'].map((name,i)=>'<label><input disabled type="radio" '+(i===(o.type==='global'?1:0)?'checked':'')+'>'+name+'</label>').join('')+'</fieldset>');
    if(o.login)panel.append(node('p',o.displayName+' · '+(o.enabled?'Activé':'Désactivé')+' · '+(o.locked?'Verrouillé':'Non verrouillé')));
    return;
   }
   const direct=tab===members,key=JSON.stringify([o.id,tab]);
   const ids=direct?draft:[...data.edges].filter(([,arr])=>arr.includes(o.id)).map(([id])=>id);
   panel.innerHTML=tab+'<div class="box"><table><thead><tr><th>Nom</th><th>Type</th><th>Emplacement</th></tr></thead><tbody></tbody></table></div><div class="row"></div>';
   const bar=panel.lastChild,show=id=>properties(data.objects.get(id),true);
   let del;
   if(direct&&!readOnly){
    button('Ajouter…',()=>{
     const candidates=[...data.objects.values()].filter(x=>x.type===(o.type==='global'?'account':'global')&&!draft.includes(x.id)&&x.id!==o.id);
     const pick=win('Sélectionner un membre','<p>'+esc(o.type==='global'?'Utilisateurs du domaine':'Groupes globaux du domaine')+'</p><label>Objet<select size="7">'+candidates.map(x=>'<option value="'+esc(x.id)+'">'+esc((x.displayName||x.name)+(x.login?' ('+x.login+')':'')+' · '+path(x.parent))+'</option>').join('')+'</select></label>',q=>{
      const id=q.querySelector('select').value;
      if(!id)return;
      draft.push(id);selections.set(key,id);q.close();paint();status(d,'Ajout préparé.');
     });
     const list=pick.querySelector('select');list.selectedIndex=-1;pick.querySelector('.yes').disabled=true;
     list.onchange=()=>pick.querySelector('.yes').disabled=!list.value;
     list.ondblclick=()=>pick.querySelector('.yes').click();
     if(!candidates.length)status(pick,'Aucun autre membre compatible.');
    },bar);
    del=button('Supprimer',()=>{
     const id=selections.get(key),m=data.objects.get(id);if(!m)return;
     win('Retirer un membre','<p>'+esc('Retirer '+(m.displayName||m.name)+(m.login?' ('+m.login+')':'')+' du groupe '+o.name+' ?')+'</p>',q=>{
      draft=draft.filter(x=>x!==id);selections.delete(key);q.close();paint();status(d,'Retrait préparé.');
     });
    },bar);
   }
   const prop=button('Propriétés',()=>show(selections.get(key)),bar);
   table(panel.querySelector('tbody'),ids.map(id=>data.objects.get(id)).filter(Boolean),selections.get(key),id=>{
    selections.set(key,id);prop.disabled=!id;if(del)del.disabled=!id;
   },show);
  }
  paint();d.querySelector('.current').focus();
 }
 function theme(){frame.classList.toggle('dark',(doc.documentElement.dataset.ctpTheme||'').includes('dark'))}
 const observer=new MutationObserver(theme);
 observer.observe(doc.documentElement,{attributes:true,attributeFilter:['data-ctp-theme']});theme();
 $('launch').onclick=()=>{
  frame.showModal();refresh(true);
  const a=assembly.query({type:'asset.list'}).assets.find(x=>x.id===assetId);
  $('caption').innerHTML=icon('domain')+'Utilisateurs et ordinateurs Active Directory <span>'+esc(a?.name||assetId)+' · '+esc(qualified(assembly,assetId,data.actor))+'</span>';
  button('×',()=>frame.close(),$('caption')).setAttribute('aria-label','Fermer la console');
 };
 for(const name of ['file','action','view'])$(name).onclick=e=>popup(e,name);

 frame.onpointerdown=e=>{if(!menu.contains(e.target))menu.hidden=true};
 frame.onkeydown=e=>{
  if(e.key==='F5'){e.preventDefault();e.stopPropagation();refresh(true);return}
  if(dialogs().length)return;
  if(!menu.hidden&&['ArrowDown','ArrowUp'].includes(e.key)){
   e.preventDefault();const choices=[...menu.querySelectorAll('button:enabled')];
   choices[(choices.indexOf(ui.activeElement)+(e.key==='ArrowDown'?1:-1)+choices.length)%choices.length]?.focus();return;
  }
  if(e.key==='Escape'&&!menu.hidden){e.preventDefault();menu.hidden=true;return}
  if(e.key==='F2'&&selected()){e.preventDefault();edit(selected().type,selected())}
 };
 const unsub=assembly.subscribe(()=>refresh());
 return ()=>{destroyed=true;detachFrame();observer.disconnect();unsub();for(const d of dialogs().reverse())d.close();frame.close()};
}


function mountLocal(ui,{root,assembly,session,commandId,assetId,protectedLocalObjects=[]}){
 const document=root.ownerDocument;
 ui.innerHTML=`<style>*{box-sizing:border-box}#local{color-scheme:light;--paper:white;--ui:#f1f1f1;--line:#c7c7c7;--ink:#151515;--btn:#e6e6e6;--edge:#979797;--hover:#e6f4ff;--sel:#cde8ff;--focus:#0078d7;--sub:#415873;margin:0;height:100dvh;background:#cedae4;color:var(--ink);font:14px "Segoe UI",Arial,sans-serif;display:flex;flex-direction:column;user-select:none}
#local.dark{color-scheme:dark;--paper:#202224;--ui:#292b2e;--line:#505458;--ink:#f3f4f6;--btn:#393d41;--edge:#858990;--hover:#29465b;--sel:#165379;--focus:#62bcff;--sub:#bfd9ef;background:#101b25}
header,.title,nav,footer,.row,.tools,.tabs{display:flex;align-items:center}header{background:#123450;color:white;padding:8px 16px;gap:20px;font-size:14px}header b{font-size:18px;border-right:1px solid #718699;padding-right:15px}header button{background:#006cbd;color:white;border:1px solid #64b2ef;border-radius:4px;padding:5px 13px}header button:hover{background:#075897}.push{margin-left:auto}main{margin:12px 15px;flex:1;min-height:0;display:flex;flex-direction:column;background:var(--paper);border:1px solid var(--edge);box-shadow:0 4px 14px #0002}
.title{height:34px;background:var(--paper);padding-left:9px;gap:6px;flex-shrink:0}.title span{padding:0 16px;color:var(--sub)}
button,input,select{color:inherit;font:inherit;border:1px solid var(--edge);background:var(--btn);padding:4px 12px}button:hover:enabled,tr:hover,aside summary:hover{background:var(--hover);border-color:var(--focus)}button:active:enabled{background:var(--sel);transform:translateY(1px)}button:disabled{opacity:.5}button:focus-visible,summary:focus-visible,tr:focus-visible{outline:1px dotted currentColor;outline-offset:-3px}
nav button,.tools button,summary button,.title button,#menu button{background:none;border-color:transparent;padding:3px 9px}nav{padding-left:3px;border-bottom:1px solid var(--line)}.tools{background:var(--ui);gap:1px;padding:2px 6px;border-bottom:1px solid var(--line)}.tools button{padding:3px 5px}.tools i{height:21px;border-left:1px solid var(--line);margin:0 5px}svg{width:18px;height:18px;vertical-align:middle;flex-shrink:0}.workspace{display:grid;grid-template-columns:clamp(265px,26%,365px) 1fr;flex:1;min-height:0}aside,section{overflow:auto}aside{border-right:4px ridge var(--ui);padding:5px 2px;white-space:nowrap}details{margin-left:19px}aside>details{margin:0}summary{cursor:default;color:var(--sub);line-height:26px}summary span,aside button{color:var(--ink)}aside button{display:block;background:none;border:1px solid transparent;margin-left:33px;padding:3px 5px}aside svg,td svg{margin-right:5px}table{width:100%;border-collapse:collapse;white-space:nowrap;text-align:left}th{font-weight:400;border-right:1px solid var(--line);border-bottom:1px solid var(--line);color:var(--sub);padding:5px 8px}td{padding:3px 8px}tr.sel,aside button.sel,button.active{background:var(--sel);outline:1px solid var(--focus);outline-offset:-1px}footer{background:var(--ui);padding:5px 10px;border-top:1px solid var(--line);gap:14px;font-size:13px}footer span+span{border-left:1px solid var(--line);padding-left:14px}dialog,#menu{background:var(--ui);color:inherit;border:1px solid var(--edge);padding:0;box-shadow:0 12px 34px #0004}dialog{width:min(485px,96vw);max-height:96vh}dialog::backdrop{background:#00000008}dialog .title button{font-size:18px;width:44px}dialog .title button:hover{background:#c42b1c;color:white}.inner{padding:13px}.tabs{align-items:end}.tabs button{border-color:var(--line);padding:4px 10px}.tabs .current{background:var(--paper);padding-top:7px;border-bottom-color:var(--paper);margin-bottom:-1px;z-index:1}.panel{background:var(--paper);border:1px solid var(--line);padding:16px;min-height:min(350px,58vh)}.row{gap:7px;margin-top:10px}.end{justify-content:end}.row button{min-width:86px}.yes{outline:2px solid var(--focus);outline-offset:-2px}.box table{white-space:normal;overflow-wrap:anywhere}.box td:first-child{min-width:135px}.box{height:min(240px,36vh);overflow:auto;border:1px solid var(--edge);margin-top:5px;background:var(--paper)}input,select{background:var(--paper);width:100%;margin:5px 0 11px;padding:4px}fieldset{border:1px solid var(--line);margin:12px 0;padding:10px}fieldset label{display:block;margin:5px}input[type=radio]{width:auto;margin:0 6px}#menu{position:fixed;z-index:3;padding:3px;min-width:195px}#menu button{display:block;width:100%;text-align:left;padding:5px 24px}hr{border:none;border-top:1px solid var(--line)}p{line-height:1.55}.muted{color:var(--sub)}.note{min-height:18px;color:var(--sub);margin-top:7px}
tr:focus-visible,button:focus-visible,summary:focus-visible,.box:focus-visible,#list:focus-visible{outline:2px solid var(--focus);outline-offset:-2px}
tr.sel td:first-child{box-shadow:inset 4px 0 var(--focus)}
dialog .title,.panel .row,footer span,.inner label{overflow-wrap:anywhere}
dialog .title{height:auto;min-height:34px}
#target,#msg{max-width:31%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.box{height:min(222px,34vh)}.note{font-size:13px}

.workspace{grid-template-columns:310px minmax(0,1fr)}
main{border-radius:5px;overflow:hidden}
.title{font-size:15px;font-weight:600;height:39px;background:var(--ui)}
.scope{display:flex;align-items:center;padding:8px 13px;border-bottom:1px solid var(--line);gap:10px;font-size:13px;background:var(--paper)}
.scope strong{color:var(--sub)}
nav{gap:4px;padding:4px 8px}nav button{padding:5px 10px}
.tools{padding:5px 9px}.tools button{background:var(--btn);border-color:var(--line);padding:4px 9px}
aside{padding:9px 5px}aside>details>summary{font-weight:600}
aside button{margin-left:20px;min-width:145px;text-align:left}
section{padding:0 12px}section h2{font-size:15px;font-weight:600;margin:12px 0 8px;color:var(--sub)}
th{background:var(--ui);font-size:13px}td{padding:6px 8px}
dialog{width:min(540px,95vw);border-radius:5px;overflow:auto}dialog .inner{padding:15px}
.panel{min-height:0;padding:13px}.box{height:184px}.box table{table-layout:fixed}.box td:first-child{width:63%;word-break:break-word}
label.field{display:block;font-size:13px}input[type=checkbox]{width:auto;margin:0 6px 0 0}
input[readonly]{background:var(--ui)}input:focus,select:focus{outline:2px solid var(--focus);outline-offset:-1px}
.small{font-size:12px;color:var(--sub);line-height:1.45}.note{min-height:20px;margin-top:8px;line-height:1.4}.error{color:#ab2828}.dark .error{color:#ffac9e}
.dialog-heading{display:flex;align-items:center;gap:8px;font-weight:600;margin-bottom:12px}
#menu button{text-align:left}.muted{color:var(--sub)}.actionbar{display:flex;gap:7px;align-items:center;margin-top:10px}.actionbar button{min-width:90px}
#list:focus-visible,.box:focus-visible{outline:2px solid var(--focus)}
footer #target{max-width:40%}footer #msg{max-width:40%}
@media(max-width:850px){.workspace{grid-template-columns:240px minmax(0,1fr)}header{gap:7px;flex-wrap:wrap}}
[data-place]{margin:0 0 10px;padding:5px 10px 9px;background:var(--paper);color:var(--ink)}
[data-place] label{display:flex;align-items:center;padding:6px;margin:2px 0;cursor:pointer;border:1px solid transparent}
[data-place] label:hover{background:var(--hover)}
[data-place] label:has(:checked){background:var(--sel);border-color:var(--focus)}
[data-place] input{accent-color:var(--focus);margin:0 10px 0 2px}
[data-place] input:focus-visible{outline-offset:2px}
[data-objects] option:checked{background:var(--sel);color:var(--ink)}
@media(forced-colors:active){[data-objects] option:checked{background:Highlight;color:HighlightText}}
[data-state]{display:flex;gap:12px;flex-wrap:wrap;align-items:center;margin:10px 0}
[data-state] label{white-space:nowrap}dialog .title,.note,dialog p,.dialog-heading{overflow-wrap:anywhere}dialog .title{max-height:88px;overflow:auto}section table{table-layout:fixed}section td{white-space:normal;overflow-wrap:anywhere}
.box td{white-space:normal;overflow-wrap:anywhere}

#local{width:min(1220px,97vw);height:min(800px,95vh);margin:auto;padding:0;max-height:97vh;max-width:99vw}
#local:not([open]){display:none}
#local main{margin:0;border:0}
#launchLocal{font:14px "Segoe UI",sans-serif;background:#0966ac;color:white;border:1px solid #477fa6;border-radius:4px;padding:7px 12px;margin:4px 0}
#launchLocal:hover{background:#054f85}
#launchLocal:active{background:#153853}
#local .scope{flex-wrap:wrap}
#local #msg{max-width:none;flex:1;white-space:normal;overflow-wrap:anywhere}
#local .error:not(:empty){border-left:3px solid #cb7424;padding:5px 8px;overflow-wrap:anywhere}
#local select,#local option{background:var(--paper);color:var(--ink)}
#local .inner{overflow-wrap:anywhere}
#local .title{height:auto;min-height:37px}
#local #list td{white-space:normal;overflow-wrap:anywhere}
#local table{table-layout:fixed}
#local .box td{white-space:normal;overflow-wrap:anywhere}
#local .box td:first-child{width:63%}
</style><button id="launchLocal">Gestion de l’ordinateur</button><dialog id="local" aria-label="Gestion de l’ordinateur"><main><div class="title" id="caption"></div>
<div class="scope"><strong>Ordinateur administré</strong> <span id="host"></span><span class="push muted" id="actor"></span></div>
<nav><button data-menu="file">Fichier</button><button data-menu="action">Action</button><button data-menu="view">Affichage</button></nav>
<div class="tools" id="tools"></div>
<div class="workspace"><aside id="tree"></aside><section><h2 id="category"></h2><table><thead id="head"></thead><tbody id="list"></tbody></table></section></div>
<footer><span id="count"></span><span id="target"></span><span id="msg" role="status"></span><span class="push">Portée locale</span></footer>
</main><div id="menu" hidden></div>
</dialog>`;
const $=id=>ui.getElementById(id),frame=$('local');
const detachFrame=consoleFrame(frame,assembly,assetId,session)

const folder='<path fill="#edb442" stroke="#ba8627" d="M1 3h8l3 3h11v14H1z"/><path fill="#ffda79" d="M2 9h21v10H2z"/>',person='<path fill="#2479bc" stroke="#15588e" d="M2 21v-4q7-8 14 0v4z"/><circle cx="9" cy="8" r="5" fill="#ffd7a3" stroke="#925925"/><path fill="#74522c" d="M4 8q0-9 10-4v4l-3-3z"/>'
function icon(k){return '<svg viewBox="0 0 24 24" aria-hidden="true">'+({folder,ou:folder+'<path stroke="#885e19" fill="#fff3cd" d="M9 10h10v8H9zM11 13h6m-6 2h5"/>',user:person,group:'<path fill="#519368" d="M11 19V14q6-7 12 0v5z"/><circle cx="17" cy="7" r="4" fill="#eab782" stroke="#654129"/>'+person,pc:'<path fill="#758798" d="M1 2h22v16H1zM10 17h4v4h5v2H5v-2h5z"/><path fill="#72caef" d="M3 4h18v12H3z"/>',domain:'<path fill="#6688a1" stroke="#34526c" d="M9 1h6v8H9zM2 14h6v8H2zm14 0h6v8h-6zM12 9v3H5v2m7-2h7v2"/>',refresh:'<path fill="none" stroke="#48914b" stroke-width="2.5" d="M20 10a8 8 0 1 0 0 5M20 3v7h-7"/>',prop:'<path fill="white" stroke="#666" d="M4 2h16v20H4z"/><path stroke="#2483c3" stroke-width="2" d="M7 7h10M7 11h10M7 15h7"/>',up:folder+'<path fill="#287b38" d="M12 3l7 8h-5v7h-4v-7H5z"/>',back:'<path fill="#3789cd" d="M1 12L11 2v7h12v6H11v7z"/>',next:'<path fill="#3789cd" d="M23 12L13 2v7H1v6h12v7z"/>'}[k]||folder)+'</svg>'}
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const object=id=>data.get(id)
const name=id=>object(id)?.name||'Objet indisponible'
const qualified=id=>object(id)?object(id).realm+'\\'+name(id):'Objet indisponible'
const kindLabel=id=>object(id)?.kind==='user'?'Utilisateur':object(id)?.kind==='domainGroup'?'Groupe global':object(id)?.kind==='domainLocal'?'Groupe de domaine local':'Groupe local'
const iconFor=id=>icon(object(id)?.kind==='user'?'user':'group')
const saved=new Map(),memberChoice=new Map()
let category='users',rows=[],machine='',domain='',actorLabel='',online=false
let data=new Map(),edges=new Map(),signature='',blockedReason='',busy=false,disposed=false
const q=(type,args={})=>assembly.query({type:'identity.query',request:{type,...args}}).data
const items=type=>q(type+'.list')?.items||[]
const origin=id=>object(id)?.local?'local':'domain'
const dialogs=()=>[...frame.querySelectorAll('dialog[open]')]

// Références fournies par le scénario, sans déduction par nom ou par rôle.
function protectedRef(type,id){
 return protectedLocalObjects.some(ref=>ref.machineId===assetId&&ref.type===type&&ref.id===id)
}
// Projection de la cible. Aucune écriture dans les objets renvoyés par le moteur.
function read(){
 const host=assembly.query({type:'asset.list'}).assets.find(x=>x.id===assetId)
 const active=items('session').find(x=>x.active&&x.id===session.id&&x.machineId===assetId&&x.accountId===session.accountId)
 const accounts=items('account'),actor=accounts.find(a=>a.id===active?.accountId)
 const status=q('domain.status',{sourceMachineId:assetId}),realm=status?.domain
 const reason=!host||host.poweredOn===false||host.status&&host.status!=='En service'?'Ordinateur indisponible.':
  !active?'Session fermée ou remplacée.':!actor?.enabled||actor.locked?'Compte désactivé ou verrouillé.':
  !q('identity.administration',{machineId:assetId,accountId:actor.id})?.allowed?'Cette session ne donne pas les droits d’administration locale.':''
 const pc=host?.name||assetId,ad=realm?.shortName||'',available=!!realm&&!!status.directoryAvailable
 const list=[],links=[]
 if(!reason){
  for(const a of accounts){
   const local=a.kind==='local'&&a.ownerId===assetId
   if(!local&&!(realm&&a.kind==='domain'&&a.ownerId===realm.id))continue
   list.push([a.id,{kind:'user',local,protectedObject:local&&protectedRef('account',a.id),realm:local?pc:ad,name:a.login,full:a.displayName,enabled:a.enabled,locked:a.locked,revision:a.credentialRevision}])
  }
  for(const g of items('group')){
   const local=g.kind==='machine-local'&&g.ownerId===assetId
   if(!local&&!(realm&&g.ownerId===realm.id&&['domain-global','domain-local'].includes(g.kind)))continue
   list.push([g.id,{protectedObject:local&&protectedRef('group',g.id),kind:local?'group':g.kind==='domain-global'?'domainGroup':'domainLocal',local,realm:local?pc:ad,name:g.name}])
   if(local)links.push([g.id,(q('group.members',{groupId:g.id})?.members||[]).map(m=>m.memberId)])
  }
 }
 const actorName=actor?'Session · '+(actor.kind==='local'?pc:ad)+String.fromCharCode(92)+actor.login:''
 return {list,links,pc,ad,available,actorName,reason,domainId:realm?.id}
}
function adopt(state){
 signature=JSON.stringify(state)
 data=new Map(state.list);edges=new Map(state.links)
 machine=state.pc;domain=state.ad;online=state.available;actorLabel=state.actorName;blockedReason=state.reason
}
function refresh(force=true){
 if(disposed||busy||!frame.open)return
 const state=read(),different=signature!==JSON.stringify(state)
 if(!force&&!different)return
 const from=$('list').contains(ui.activeElement),open=dialogs()
 if(different){
  for(const d of open.reverse())d.close()
  adopt(state)
  if(blockedReason){saved.clear();memberChoice.clear()}
 }
 const lost=different&&open.length
 render(lost?'Modification concurrente ou cible indisponible. Les modifications provisoires ont été abandonnées.':different?'Liste actualisée.':$('msg').textContent)
 if(lost&&blockedReason)$('msg').textContent=blockedReason+' Modifications provisoires abandonnées.'
 if(from)($('list').querySelector('.sel')||$('list')).focus()
}
function allowed(group,id,current=[]){
 const x=object(id)
 return object(group)?.kind==='group'&&!!x&&!current.includes(id)&&group!==id&&
  (x.local?x.kind==='user':online&&['user','domainGroup','domainLocal'].includes(x.kind))
}
function invalidate(applied){
 for(const d of dialogs().reverse())d.close()
 if(blockedReason){saved.clear();memberChoice.clear()}
 render()
 $('msg').textContent=(blockedReason?blockedReason+' ':'')+'Modification concurrente détectée. '+
  (applied?'La commande a été appliquée. ':'')+'Les changements provisoires ont été abandonnés. Vérifiez la cible.'
 return {success:false,code:'revision_conflict'}
}
function send(type,params){
 const target=params.accountId??params.groupId??params.principalId
 if(object(target)?.protectedObject)return {success:false,code:'protected_object'}
 if(disposed||!frame.open||blockedReason||JSON.stringify(read())!==signature){
  refresh();return {success:false,code:'revision_conflict'}
 }
 // Les notifications synchrones sont différées pendant dispatch. Relire avant
 // d’autoriser le geste suivant, même si la commande vient de réussir.
 const expectedRevision=assembly.getSnapshot().revision
 const groupId=params.groupId
 const expectedMembers=groupId?new Set(edges.get(groupId)||[]):null
 busy=true
 let result
 try{
  result=assembly.dispatch({commandVersion:1,id:commandId(),type:'identity.command',targetId:'identity',
   expectedRevision,params:{request:{type,actorSessionId:session.id,params}}})
 }finally{busy=false}
 if(disposed)return {success:false,code:'session_closed'}
 const applied=result.status==='applied'&&result.result?.success===true
 const next=read(),rev=assembly.getSnapshot().revision
 const conflict=result.code==='revision_conflict'||result.result?.code==='revision_conflict'||
  rev!==expectedRevision+(applied?1:0)||(!applied&&JSON.stringify(next)!==signature)
 adopt(next)
 let mismatch=false
 if(expectedMembers&&type!=='group.delete'){
  if(applied&&type==='group.addMember')expectedMembers.add(params.memberId)
  if(applied&&type==='group.removeMember')expectedMembers.delete(params.memberId)
  const actual=edges.get(groupId)
  mismatch=!actual||actual.length!==expectedMembers.size||actual.some(x=>!expectedMembers.has(x))
 }
 if(conflict||mismatch)return invalidate(applied)
 if(blockedReason){
  for(const d of dialogs().reverse())d.close()
  saved.clear();memberChoice.clear();render()
 }
 return result.status==='applied'?result.result:{success:false,code:result.code}
}
function explain(code,type){
 if(code==='membership_scope_invalid'&&type==='group.removeMember')
  return 'Retrait refusé. Pour retirer ce groupe du domaine, le simulateur exige que cet ordinateur soit membre du domaine.'
 const errors={
  account_referenced:'Retirez les références avant de supprimer ce compte. Vérifiez ses sessions, appartenances, droits, partages, lecteurs et rôles.',
  group_referenced:'Retirez les références avant de supprimer ce groupe. Vérifiez ses membres, droits, partages, lecteurs et rôles.',
  administrator_required:'Vous ne disposez pas des droits nécessaires sur cet ordinateur.',
  membership_scope_invalid:'Membre incompatible. Pour ajouter un groupe du domaine, cet ordinateur doit être membre du domaine.',
  membership_exists:'Ce membre appartient déjà au groupe.',
  administrator_already_granted:'Ce rôle est déjà attribué à cette identité.',
  administrator_not_found:'Cette identité ne possède pas ce rôle directement.',
  revision_conflict:'Les données ont changé. Vérifiez la cible avant de recommencer.',
  forbidden:'Cette opération est interdite dans la séance.'
 }
 return errors[code]||(/duplicate/.test(code)?'Nom déjà utilisé ou invalide.':'Opération refusée. Vérifiez les droits, la session et la cible.')
}
function invalid(n,kind,self){
 if(!n.trim()||n.length>159||/[\\/\u0000-\u001f]/.test(n))return 'Saisissez un nom de 1 à 159 caractères, sans barre oblique, barre inverse ni caractère de contrôle.'
 if([...data].some(([id,x])=>id!==self&&x.kind===kind&&x.local&&x.name.toLowerCase()===n.toLowerCase()))return 'Ce nom existe déjà pour ce type d’objet sur '+machine+'.'
 return ''
}
function state(o){return (o.enabled?'Actif':'Désactivé')+(o.locked?' · Verrouillé':'')}
function highlighted(container,ids,selected){
 const lines=[...container.querySelectorAll('tr[data-row]')],valid=ids.includes(selected)
 lines.forEach((r,i)=>{const on=valid&&ids[i]===selected;r.tabIndex=on?0:-1;r.classList.toggle('sel',on);r.setAttribute('aria-selected',on)})
 container.tabIndex=valid?-1:0
}
function bindList(container,ids,get,choose,open,context){
 const lines=[...container.querySelectorAll('tr[data-row]')]
 lines.forEach((r,i)=>{
  r.onclick=()=>{choose(ids[i]);r.focus()}
  r.ondblclick=()=>{choose(ids[i]);open?.(ids[i])}
  if(context)r.oncontextmenu=e=>{e.preventDefault();choose(ids[i]);r.focus();context(e)}
 })
 container.onkeydown=e=>{
  const i=ids.indexOf(get())
  if(e.key==='Enter'&&i>=0&&open){e.preventDefault();open(ids[i]);return}
  if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key)||!ids.length)return
  e.preventDefault();const j=e.key==='Home'?0:e.key==='End'?ids.length-1:i<0?(e.key==='ArrowDown'?0:ids.length-1):Math.max(0,Math.min(ids.length-1,i+(e.key==='ArrowDown'?1:-1)))
  choose(ids[j]);lines[j].focus()
 }
}
function change(c){category=c;render()}
$('caption').innerHTML=icon('pc')+' Gestion de l’ordinateur <span class="push small">Console locale</span>'
$('tree').innerHTML='<details open><summary><span>'+icon('pc')+'Gestion de l’ordinateur (local)</span></summary><details open><summary>'+icon('folder')+'<span>Outils système</span></summary><div style="padding-left:22px"><span class="muted">'+icon('folder')+'Dossiers partagés</span></div><details open><summary>'+icon('folder')+'<span>Utilisateurs et groupes locaux</span></summary><button id="users">'+icon('folder')+'Utilisateurs</button><button id="groups">'+icon('folder')+'Groupes</button></details></details><div style="padding:8px 0 8px 38px" class="muted">'+icon('folder')+'Stockage</div><div style="padding:4px 0 8px 38px" class="muted">'+icon('folder')+'Services et applications</div></details>'
for(let c of ['users','groups']){$(c).onclick=()=>change(c);$(c).oncontextmenu=e=>{e.preventDefault();change(c);popup(e,'folder')}}
$('tools').innerHTML='<button id="new"></button><i></i><button id="props">'+icon('prop')+' Propriétés</button><button id="refresh">'+icon('refresh')+' Actualiser</button>'
$('new').onclick=()=>create();$('props').onclick=()=>{if(saved.has(category))openProps(saved.get(category))};$('refresh').onclick=refresh
function render(msg=''){
 const kind=category==='users'?'user':'group'
 $('menu').hidden=true
 $('new').disabled=!!blockedReason
 $('actor').textContent=actorLabel
 $('host').textContent=machine
 rows=[...data.keys()].filter(id=>object(id).local&&object(id).kind===kind).sort((a,b)=>name(a).localeCompare(name(b),'fr'))
 if(!rows.includes(saved.get(category)))saved.delete(category)
 $('category').textContent=category==='users'?'Utilisateurs locaux':'Groupes locaux'
 $('head').innerHTML='<tr><th style="width:29%">Nom</th>'+(category==='users'?'<th style="width:27%">Nom complet</th>':'')+(kind==='user'?'<th>État</th>':'<th>Membres directs</th>')+'</tr>'
 $('list').innerHTML=rows.map(id=>'<tr data-row><td>'+iconFor(id)+esc(name(id))+'</td>'+(category==='users'?'<td>'+esc(object(id).full)+'</td>':'')+'<td>'+(kind==='user'?state(object(id)):edges.get(id).length)+'</td></tr>').join('')
 for(let c of ['users','groups'])$(c).classList.toggle('sel',c===category)
 $('new').innerHTML=icon(kind)+' '+(kind==='user'?'Nouvel utilisateur…':'Nouveau groupe…')
 $('count').textContent=rows.length+' objet(s)';$('msg').textContent=blockedReason||msg
 function choose(id){saved.set(category,id);mark()}
 bindList($('list'),rows,()=>saved.get(category),choose,openProps,e=>popup(e,'object'))
 mark()
}
function mark(){let id=saved.get(category);highlighted($('list'),rows,id);$('target').textContent=id?'Sélection : '+qualified(id):'Aucune sélection';$('target').title=$('target').textContent;$('props').disabled=!id}
function popup(a,k){
 const m=$('menu'),r=a.getBoundingClientRect?.(),id=saved.get(category),n=category==='users'?'Nouvel utilisateur…':'Nouveau groupe…'
 const opts={file:[['Fermer',()=>frame.close()]],action:[[n,create],['Propriétés',id?()=>openProps(id):null],['Supprimer',id&&!object(id)?.protectedObject?()=>deleteObject(id):null],['Actualiser',refresh]],view:[['Actualiser',refresh]],folder:[[n,create],['Actualiser',refresh]],object:[['Propriétés',id?()=>openProps(id):null],['Supprimer',id&&!object(id)?.protectedObject?()=>deleteObject(id):null]]}[k]
 if(blockedReason&&k!=='file'&&k!=='view')return
 if((k==='action'||k==='object')&&id&&!object(id)?.protectedObject)for(const [text,op] of [['Accorder le rôle administrateur local','grant'],['Retirer le rôle administrateur local','revoke']])opts.push([text,()=>roleChange(id,text,op)])
 m.replaceChildren()
 for(let [label,fn] of opts){let b=document.createElement('button');b.textContent=label;b.disabled=!fn;b.onclick=()=>{m.hidden=true;fn()};m.append(b)}
 m.hidden=false;m.style.left=Math.min(r?r.left:a.clientX,innerWidth-m.offsetWidth)+'px';m.style.top=Math.min(r?r.bottom:a.clientY,innerHeight-m.offsetHeight)+'px';m.querySelector(':enabled')?.focus()
}
ui.querySelectorAll('[data-menu]').forEach(b=>b.onclick=()=>popup(b,b.dataset.menu))

frame.addEventListener('pointerdown',e=>{if(!e.target.closest('#menu'))$('menu').hidden=true})
frame.addEventListener('keydown',e=>{
 const m=$('menu');
 if(e.key==='Escape'&&!m.hidden){m.hidden=true;e.preventDefault()}
 if(e.key==='F5'){e.preventDefault();e.stopPropagation();refresh()}
 if(!m.hidden&&['ArrowUp','ArrowDown'].includes(e.key)){
  e.preventDefault();const a=[...m.querySelectorAll(':enabled')];
  a[(a.indexOf(ui.activeElement)+(e.key==='ArrowDown'?1:-1)+a.length)%a.length]?.focus()
 }
})
function win(t){
 const d=document.createElement('dialog');d.setAttribute('aria-label',t)
 d.innerHTML='<div class="title">'+esc(t)+'<button class="push" aria-label="Fermer">×</button></div><div class="inner"></div>'
 d.querySelector('button').onclick=()=>d.close()
 frame.append(d);d.addEventListener('close',()=>d.remove());return d
}
function actions(d,ok,apply){
 const f=document.createElement('div');f.className='row end';f.innerHTML='<button class="yes">OK</button><button>Annuler</button>'+(apply?'<button disabled>Appliquer</button>':'')
 d.lastChild.append(f);f.children[0].onclick=ok;f.children[1].onclick=()=>d.close();if(apply)f.children[2].onclick=apply;return f.children
}
function field(label,key,value='',readonly=false){return '<label class="field">'+label+'<input data-field="'+key+'" value="'+esc(value)+'" '+(readonly?'readonly':'')+'></label>'}
function picker(group,getCurrent,onPick){
 const q=win('Sélectionner des utilisateurs ou des groupes')
 q.lastChild.innerHTML='<fieldset data-place><legend>Emplacement</legend><label><input type="radio" name="origine" value="local" checked>'+esc(machine)+' (ordinateur local)</label><label><input type="radio" name="origine" value="domain" '+(online?'':'disabled')+'>'+esc(domain||'Aucun domaine')+' (domaine)</label></fieldset><p class="small">Ajouter à <b>'+esc(qualified(group))+'</b>. '+(online?'Les groupes du domaine exigent une machine membre.':'Annuaire indisponible. Seuls les comptes locaux sont proposés.')+'</p><label class="field">Objets disponibles<select data-objects size="6"></select></label><div class="note" role="status"></div>'
 const p=q.querySelector('[data-place]'),s=q.querySelector('[data-objects]'),note=q.querySelector('.note'),b=actions(q,()=>{if(!allowed(group,s.value,getCurrent())||origin(s.value)!==p.querySelector('input:checked').value)return q.recheck();const id=s.value;q.close();onPick(id)})
 function populate(keep){const x=keep?s.value:'';s.replaceChildren();let ids=[...data.keys()].filter(id=>allowed(group,id,getCurrent())&&origin(id)===p.querySelector('input:checked').value).sort((a,b)=>name(a).localeCompare(name(b),'fr'));for(let id of ids)s.add(new Option(qualified(id)+(object(id).kind==='user'?'':' · '+kindLabel(id)),id));s.value=x;b[0].disabled=!s.value;note.textContent=s.value?'Sélection : '+qualified(s.value):ids.length?(x&&!s.value?'Sélectionnez de nouveau un objet.':'Sélectionnez un objet.'): 'Aucun objet admissible dans cet emplacement.'}
 q.recheck=()=>populate(true);p.onchange=()=>populate(false);s.onchange=()=>{note.textContent=s.value?'Sélection : '+qualified(s.value):'Sélectionnez un objet.';b[0].disabled=!allowed(group,s.value,getCurrent())};s.ondblclick=()=>b[0].click();s.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();b[0].click()}}
 populate(false);q.showModal();p.querySelector('input:checked').focus()
}
function openProps(id){
 const o=object(id);if(!o||!o.local)return
 const d=win('Propriétés de '+name(id)),isGroup=o.kind==='group',locked=!!o.protectedObject
 const tabs=isGroup?['Général']:['Général','Membre de']
 let draftName=o.name,draftFull=o.full,enabled=o.enabled,blocked=o.locked,reset=false,memberDraft=isGroup?[...(edges.get(id)||[])]:[...edges.keys()].filter(g=>edges.get(g).includes(id)),dirty=false,t=0
 // Une absence dans la liste affichée ne vaut jamais confirmation de retrait.
 const confirmedRemovals=new Set()
 const key='members:'+id
 function updateTitle(){d.querySelector('.title').firstChild.textContent='Propriétés de '+name(id);d.setAttribute('aria-label','Propriétés de '+name(id))}
 function warn(text){d.querySelector('[data-alert]').textContent=text}

 let baseline=[...memberDraft],original=memberChoice.get(key)
 function choose(x){if(memberDraft.includes(x)&&object(x))memberChoice.set(key,x);else memberChoice.delete(key);highlighted(d.querySelector('.box'),memberDraft.filter(x=>object(x)),memberChoice.get(key));const del=d.querySelector('[data-remove]');if(del)del.disabled=locked||!isGroup||!memberChoice.has(key);const n=d.querySelector('.selection');if(n)n.textContent=memberChoice.has(key)?'Sélection : '+qualified(memberChoice.get(key)):'Aucune sélection'}
 function paint(){
  d.lastChild.innerHTML='<div class="dialog-heading">'+iconFor(id)+esc(qualified(id))+'</div>'+(tabs.length>1?'<div class="tabs">'+tabs.map((x,i)=>'<button data-tab="'+i+'" class="'+(i===t?'current':'')+'">'+x+'</button>').join('')+'</div>':'')+'<div class="panel"></div>'
  const p=d.querySelector('.panel')
  if(t===0){
   p.innerHTML=field(isGroup?'Nom du groupe':'Nom d’utilisateur','name',draftName,locked)+(!isGroup?field('Nom complet','full',draftFull,locked):'')
   if(!isGroup&&!locked){
    p.insertAdjacentHTML('beforeend','<div data-state><label><input type="checkbox" data-disabled>Compte désactivé</label><label><input type="checkbox" data-locked>Compte verrouillé</label><button data-reset>Réinitialiser le code fictif…</button></div><div class="small" data-resetnote></div>')
    let off=p.querySelector('[data-disabled]'),lock=p.querySelector('[data-locked]'),btn=p.querySelector('[data-reset]')
    off.checked=!enabled;lock.checked=blocked
    off.onchange=()=>{enabled=!off.checked;changed()};lock.onchange=()=>{blocked=lock.checked;changed()}
    const pending=()=>{btn.disabled=reset;p.querySelector('[data-resetnote]').textContent=reset?'Réinitialisation en attente. Validez avec Appliquer ou OK.':''}
    pending()
    btn.onclick=()=>{let q=win('Réinitialisation du code fictif');q.lastChild.innerHTML='<p>Préparer la réinitialisation du code fictif de <b>'+esc(qualified(id))+'</b> ?</p>';let a=actions(q,()=>{reset=true;pending();changed();q.close()});q.showModal();a[1].focus()}
   }
  }
  d.lastChild.insertAdjacentHTML('beforeend','<div role="alert" class="note error" data-alert></div>')
  if(isGroup||t===1){
   const ids=memberDraft.filter(x=>object(x))
   p.insertAdjacentHTML('beforeend','<label class="field">'+(isGroup?'Membres':'Membre de')+'</label><div class="box"><table><thead><tr><th>Nom</th><th>Type</th></tr></thead><tbody>'+ids.map(x=>'<tr data-row><td>'+iconFor(x)+esc(qualified(x))+'</td><td>'+kindLabel(x)+'</td></tr>').join('')+'</tbody></table></div>'+(isGroup?'<div class="actionbar"><button data-add>Ajouter…</button><button data-remove>Supprimer</button></div>':'')+'<div class="selection note" role="status"></div>')
   if(isGroup){
    const add=d.querySelector('[data-add]');add.disabled=locked;add.onclick=()=>picker(id,()=>memberDraft,x=>{confirmedRemovals.delete(x);memberDraft.push(x);dirty=true;memberChoice.set(key,x);paint();d.querySelector('.box .sel')?.focus()})
    d.querySelector('[data-remove]').onclick=()=>{const x=memberChoice.get(key);if(!memberDraft.includes(x)||!object(x))return refresh();const q=win('Retirer un membre');q.lastChild.innerHTML='<p>Retirer <b>'+esc(qualified(x))+'</b> du groupe <b>'+esc(qualified(id))+'</b> ?</p><p>Le compte ou le groupe restera disponible.</p>';let b=actions(q,()=>{if(!object(id)||!object(x)||!memberDraft.includes(x))return q.recheck();if(baseline.includes(x))confirmedRemovals.add(x);memberDraft=memberDraft.filter(y=>y!==x);dirty=true;memberChoice.delete(key);q.close();paint();d.querySelector('.box').focus()});q.recheck=()=>{b[0].disabled=!object(x)||!object(id)||!memberDraft.includes(x)};q.showModal();b[1].focus()}
   }
   bindList(d.querySelector('.box'),ids,()=>memberChoice.get(key),choose,x=>{if(object(x)?.local)details(x)})
   choose(memberChoice.get(key))
  }
  if(locked)p.insertAdjacentHTML('beforeend','<p class="small">Objet protégé du scénario. Consultation uniquement.</p>')
  else if(!isGroup&&t===1)p.insertAdjacentHTML('beforeend','<p class="small">Pour modifier une appartenance, ouvrez le groupe local concerné.</p>')
  const b=actions(d,()=>{if(commit())d.close()},commit)
  b[2].disabled=!dirty||locked
  function changed(){dirty=true;b[2].disabled=false;warn('')}
  for(let f of d.querySelectorAll('[data-field]'))if(!f.readOnly)f.oninput=()=>{if(f.dataset.field==='full')draftFull=f.value;else draftName=f.value;changed()}
  for(let bt of d.querySelectorAll('[data-tab]'))bt.onclick=()=>{t=Number(bt.dataset.tab);paint();d.querySelector('.current').focus()}
  // Calculer le reliquat depuis la dernière projection confirmée, jamais depuis les clics.
  function commit(){
   if(locked||!dirty)return true
   const current=object(id),err=invalid(draftName,o.kind,id)
   if(!current||err){warn(err||'Cible indisponible.');return false}
   const ops=[]
   if(isGroup){
    const members=edges.get(id)
    if(current.name!==draftName)ops.push(['group.rename',{groupId:id,name:draftName}])
    const membership=(action,x)=>ops.push(['group.'+action,{groupId:id,memberId:x,memberType:object(x)?.kind==='user'?'account':'group'}])
    if(members.length!==baseline.length||baseline.some(x=>!members.includes(x))){
     invalidate(false);return false
    }
    for(const x of confirmedRemovals)if(baseline.includes(x)&&!memberDraft.includes(x))membership('removeMember',x)
    for(const x of memberDraft)if(!members.includes(x)){
     if(!allowed(id,x,members)){warn('Membre indisponible. Vérifiez la sélection.');return false}
     membership('addMember',x)
    }
   }else{
    const full=draftFull.trim()||draftName
    if(current.name!==draftName||current.full!==full)ops.push(['account.rename',{accountId:id,login:draftName,displayName:full}])
    if(reset)ops.push(['account.resetCredential',{accountId:id}])
    if(current.enabled!==enabled)ops.push(['account.setEnabled',{accountId:id,enabled}])
    if(current.locked!==blocked)ops.push(['account.setLocked',{accountId:id,locked:blocked}])
   }
   let applied=0
   for(const [type,params] of ops){
    const result=send(type,params)
    if(!d.open||disposed)return false
    if(!result.success){
     updateTitle();render();paint()
     warn((applied?applied+' modification(s) déjà appliquée(s). ':'')+explain(result.code,type))
     return false
    }
    if(type==='account.resetCredential')reset=false
    if(isGroup){
     baseline=[...edges.get(id)]
     if(type==='group.removeMember')confirmedRemovals.delete(params.memberId)
    }
    applied++
   }
   if(isGroup){memberDraft=[...baseline];confirmedRemovals.clear()}
   draftFull=object(id).full;original=memberChoice.get(key);dirty=false
   updateTitle();render('Modifications appliquées à '+qualified(id));paint()
   d.querySelector('.yes').focus();return true
  }
 }
 d.addEventListener('close',()=>{if(dirty){if(original&&object(original)&&baseline.includes(original))memberChoice.set(key,original);else memberChoice.delete(key)}})
 paint();d.showModal();return d
}
function create(){
 const isUser=category==='users',cat=category,d=win(isUser?'Nouvel utilisateur':'Nouveau groupe')
 d.lastChild.innerHTML='<div class="dialog-heading">'+icon(isUser?'user':'group')+' Créer sur '+esc(machine)+'</div><div class="panel">'+field(isUser?'Nom d’utilisateur':'Nom du groupe','name')+(isUser?field('Nom complet','full'):'')+(isUser?'<p class="small">La réinitialisation du code fictif est disponible dans les propriétés du compte.</p>':'<p class="small">Ouvrez ensuite les propriétés du groupe pour ajouter ses membres.</p>')+'<div class="note error" role="alert"></div></div>'
 const get=k=>d.querySelector('[data-field="'+k+'"]')?.value||'',b=actions(d,()=>{
  const n=get('name'),err=invalid(n,isUser?'user':'group')
  if(err){d.querySelector('.error').textContent=err;return}
  const result=send(isUser?'account.create':'group.create',isUser?
   {kind:'local',ownerId:assetId,login:n,displayName:get('full').trim()||n}:
   {kind:'machine-local',ownerId:assetId,name:n})
  if(!result.success){d.querySelector('.error').textContent=explain(result.code);return}
  saved.set(cat,(result.data.account||result.data.group).id);d.close();category=cat;render('Objet créé sur '+machine+'.')
 });b[0].textContent='Créer';for(const f of d.querySelectorAll('input'))f.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();b[0].click()}};d.showModal();d.querySelector('input').focus()
}
function details(id){
 const d=win('Propriétés de '+name(id))
 d.lastChild.innerHTML='<p>'+esc(qualified(id))+'</p><p>'+esc(object(id).full||kindLabel(id))+'</p><p>Ouvrez directement cet objet dans la console pour le modifier.</p>'
 actions(d,()=>d.close());d.showModal()
}
function confirmLocal(id,verb,type,params){
 if(!object(id)?.local||object(id).protectedObject)return
 const d=win(verb)
 d.lastChild.innerHTML='<p>'+esc(verb)+' · <b>'+esc(qualified(id))+'</b> ?</p><p>'+kindLabel(id)+'</p><div role="alert" class="note error"></div>'
 const buttons=actions(d,()=>{
  const result=send(type,params)
  if(!result.success){d.querySelector('.error').textContent=explain(result.code);return}
  d.close();render('Commande appliquée.')
 })
 d.showModal();buttons[1].focus()
}
function deleteObject(id){
 const type=object(id).kind==='user'?'account':'group'
 confirmLocal(id,'Supprimer cet objet local',type+'.delete',{[type+'Id']:id})
}
function roleChange(id,text,op){
 confirmLocal(id,text,'administrator.'+op,{principalId:id,scope:'machine',machineId:assetId})
}

$('caption').insertAdjacentHTML('beforeend','<button aria-label="Fermer la console">×</button>')
$('caption').lastChild.onclick=()=>frame.close()
$('launchLocal').onclick=()=>{frame.showModal();refresh()}
const theme=()=>frame.classList.toggle('dark',(document.documentElement.dataset.ctpTheme||'').includes('dark'))
const observer=new MutationObserver(theme)
observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-ctp-theme']});theme()
const unsubscribe=assembly.subscribe(()=>refresh(false))
return ()=>{disposed=true;detachFrame();observer.disconnect();unsubscribe();for(const d of dialogs().reverse())d.close();frame.close()}
}


function mountNtfs(ui,{root,assembly,assetId,session,commandId,smbClientSessionId}){
 const document=root.ownerDocument
 ui.innerHTML=`<style>
*{box-sizing:border-box}#ntfs{color-scheme:light;--paper:white;--ui:#f1f1f1;--line:#c7c7c7;--ink:#151515;--btn:#e6e6e6;--edge:#979797;--hover:#e6f4ff;--sel:#cde8ff;--focus:#0078d7;--sub:#415873;margin:0;height:100dvh;background:#cedae4;color:var(--ink);font:14px "Segoe UI",Arial,sans-serif;display:flex;flex-direction:column;user-select:none}
#ntfs.dark{color-scheme:dark;--paper:#202224;--ui:#292b2e;--line:#505458;--ink:#f3f4f6;--btn:#393d41;--edge:#858990;--hover:#29465b;--sel:#165379;--focus:#62bcff;--sub:#bfd9ef;background:#101b25}
header,.title,nav,footer,.row,.tools,.tabs{display:flex;align-items:center}header{background:#123450;color:white;padding:8px 16px;gap:20px;font-size:14px}header b{font-size:18px;border-right:1px solid #718699;padding-right:15px}header button{background:#006cbd;color:white;border:1px solid #64b2ef;border-radius:4px;padding:5px 13px}header button:hover{background:#075897}.push{margin-left:auto}main{margin:12px 15px;flex:1;min-height:0;display:flex;flex-direction:column;background:var(--paper);border:1px solid var(--edge);box-shadow:0 4px 14px #0002}
.title{height:34px;background:var(--paper);padding-left:9px;gap:6px;flex-shrink:0}.title span{padding:0 16px;color:var(--sub)}
button,input,select{color:inherit;font:inherit;border:1px solid var(--edge);background:var(--btn);padding:4px 12px}button:hover:enabled,tr:hover,aside summary:hover{background:var(--hover);border-color:var(--focus)}button:active:enabled{background:var(--sel);transform:translateY(1px)}button:disabled{opacity:.5}button:focus-visible,summary:focus-visible,tr:focus-visible{outline:1px dotted currentColor;outline-offset:-3px}
nav button,.tools button,summary button,.title button,#menu button{background:none;border-color:transparent;padding:3px 9px}nav{padding-left:3px;border-bottom:1px solid var(--line)}.tools{background:var(--ui);gap:1px;padding:2px 6px;border-bottom:1px solid var(--line)}.tools button{padding:3px 5px}.tools i{height:21px;border-left:1px solid var(--line);margin:0 5px}svg{width:18px;height:18px;vertical-align:middle;flex-shrink:0}.workspace{display:grid;grid-template-columns:clamp(265px,26%,365px) 1fr;flex:1;min-height:0}aside,section{overflow:auto}aside{border-right:4px ridge var(--ui);padding:5px 2px;white-space:nowrap}details{margin-left:19px}aside>details{margin:0}summary{cursor:default;color:var(--sub);line-height:26px}summary span,aside button{color:var(--ink)}aside button{display:block;background:none;border:1px solid transparent;margin-left:33px;padding:3px 5px}aside svg,td svg{margin-right:5px}table{width:100%;border-collapse:collapse;white-space:nowrap;text-align:left}th{font-weight:400;border-right:1px solid var(--line);border-bottom:1px solid var(--line);color:var(--sub);padding:5px 8px}td{padding:3px 8px}tr.sel,aside button.sel,button.active{background:var(--sel);outline:1px solid var(--focus);outline-offset:-1px}footer{background:var(--ui);padding:5px 10px;border-top:1px solid var(--line);gap:14px;font-size:13px}footer span+span{border-left:1px solid var(--line);padding-left:14px}dialog,#menu{background:var(--ui);color:inherit;border:1px solid var(--edge);padding:0;box-shadow:0 12px 34px #0004}dialog{width:min(485px,96vw);max-height:96vh}dialog::backdrop{background:#00000008}dialog .title button{font-size:18px;width:44px}dialog .title button:hover{background:#c42b1c;color:white}.inner{padding:13px}.tabs{align-items:end}.tabs button{border-color:var(--line);padding:4px 10px}.tabs .current{background:var(--paper);padding-top:7px;border-bottom-color:var(--paper);margin-bottom:-1px;z-index:1}.panel{background:var(--paper);border:1px solid var(--line);padding:16px;min-height:min(350px,58vh)}.row{gap:7px;margin-top:10px}.end{justify-content:end}.row button{min-width:86px}.yes{outline:2px solid var(--focus);outline-offset:-2px}.box table{white-space:normal;overflow-wrap:anywhere}.box td:first-child{min-width:135px}.box{height:min(240px,36vh);overflow:auto;border:1px solid var(--edge);margin-top:5px;background:var(--paper)}input,select{background:var(--paper);width:100%;margin:5px 0 11px;padding:4px}fieldset{border:1px solid var(--line);margin:12px 0;padding:10px}fieldset label{display:block;margin:5px}input[type=radio]{width:auto;margin:0 6px}#menu{position:fixed;z-index:3;padding:3px;min-width:195px}#menu button{display:block;width:100%;text-align:left;padding:5px 24px}hr{border:none;border-top:1px solid var(--line)}p{line-height:1.55}.muted{color:var(--sub)}.note{min-height:18px;color:var(--sub);margin-top:7px}
tr:focus-visible,button:focus-visible,summary:focus-visible,.box:focus-visible,#list:focus-visible{outline:2px solid var(--focus);outline-offset:-2px}
tr.sel td:first-child{box-shadow:inset 4px 0 var(--focus)}
dialog .title,.panel .row,footer span,.inner label{overflow-wrap:anywhere}
dialog .title{height:auto;min-height:34px}
#target,#msg{max-width:31%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.box{height:min(222px,34vh)}.note{font-size:13px}

.workspace{grid-template-columns:310px minmax(0,1fr)}
main{border-radius:5px;overflow:hidden}
.title{font-size:15px;font-weight:600;height:39px;background:var(--ui)}
.scope{display:flex;align-items:center;padding:8px 13px;border-bottom:1px solid var(--line);gap:10px;font-size:13px;background:var(--paper)}
.scope strong{color:var(--sub)}
nav{gap:4px;padding:4px 8px}nav button{padding:5px 10px}
.tools{padding:5px 9px}.tools button{background:var(--btn);border-color:var(--line);padding:4px 9px}
aside{padding:9px 5px}aside>details>summary{font-weight:600}
aside button{margin-left:20px;min-width:145px;text-align:left}
section{padding:0 12px}section h2{font-size:15px;font-weight:600;margin:12px 0 8px;color:var(--sub)}
th{background:var(--ui);font-size:13px}td{padding:6px 8px}
dialog{width:min(540px,95vw);border-radius:5px;overflow:auto}dialog .inner{padding:15px}
.panel{min-height:0;padding:13px}.box{height:184px}.box table{table-layout:fixed}.box td:first-child{width:63%;word-break:break-word}
label.field{display:block;font-size:13px}input[type=checkbox]{width:auto;margin:0 6px 0 0}
input[readonly]{background:var(--ui)}input:focus,select:focus{outline:2px solid var(--focus);outline-offset:-1px}
.small{font-size:12px;color:var(--sub);line-height:1.45}.note{min-height:20px;margin-top:8px;line-height:1.4}.error{color:#ab2828}.dark .error{color:#ffac9e}
.dialog-heading{display:flex;align-items:center;gap:8px;font-weight:600;margin-bottom:12px}
#menu button{text-align:left}.muted{color:var(--sub)}.actionbar{display:flex;gap:7px;align-items:center;margin-top:10px}.actionbar button{min-width:90px}
#list:focus-visible,.box:focus-visible{outline:2px solid var(--focus)}
footer #target{max-width:40%}footer #msg{max-width:40%}
@media(max-width:850px){.workspace{grid-template-columns:240px minmax(0,1fr)}header{gap:7px;flex-wrap:wrap}}
[data-place]{margin:0 0 10px;padding:5px 10px 9px;background:var(--paper);color:var(--ink)}
[data-place] label{display:flex;align-items:center;padding:6px;margin:2px 0;cursor:pointer;border:1px solid transparent}
[data-place] label:hover{background:var(--hover)}
[data-place] label:has(:checked){background:var(--sel);border-color:var(--focus)}
[data-place] input{accent-color:var(--focus);margin:0 10px 0 2px}
[data-place] input:focus-visible{outline-offset:2px}
[data-objects] option:checked{background:var(--sel);color:var(--ink)}
@media(forced-colors:active){[data-objects] option:checked{background:Highlight;color:HighlightText}}
[data-state]{display:flex;gap:12px;flex-wrap:wrap;align-items:center;margin:10px 0}
[data-state] label{white-space:nowrap}dialog .title,.note,dialog p,.dialog-heading{overflow-wrap:anywhere}dialog .title{max-height:88px;overflow:auto}section table{table-layout:fixed}section td{white-space:normal;overflow-wrap:anywhere}
.box td{white-space:normal;overflow-wrap:anywhere}

.workspace{grid-template-columns:280px minmax(0,1fr)}
#path{flex:1;background:var(--paper);border:1px solid var(--line);padding:6px 12px;white-space:nowrap;overflow:auto}
#path button{padding:2px 6px}aside details{margin-left:14px}aside button{margin:0;min-width:0;padding:4px 6px}aside .leaf{margin-left:32px}
aside summary{color:var(--ink)}aside summary button{color:inherit;display:inline-block}
#tree{padding:10px 6px}#tools{gap:6px}#tools button{padding:5px 10px}
section th,section td{padding:8px}section{padding:0}section th:first-child{width:42%}
dialog.wide{width:min(750px,96vw)}.wide .box{height:185px}.wide td:first-child,.wide th:first-child{width:45%;word-break:normal}.wide td,.wide th{padding:5px;white-space:normal;overflow-wrap:anywhere}
.wide th{position:sticky;top:0;background:var(--ui)}.wide .panel{padding:12px}
.pathline{margin:0 0 8px;overflow-wrap:anywhere;color:var(--sub)}
fieldset label{display:block;margin:6px 0}
#menu{max-width:290px}.warn{color:var(--sub);padding:7px 0;overflow-wrap:anywhere}
.wide .row{flex-wrap:wrap}.wide button{white-space:nowrap}
.prompt{display:block;margin:10px 0;width:100%;text-align:left;padding:10px}
#tree button.sel{background:var(--sel)}.leaf{display:block}

#ntfs{width:min(1220px,97vw);height:min(800px,95vh);margin:auto;padding:0;max-height:97vh;max-width:99vw}
#ntfs:not([open]){display:none}
#ntfs main{margin:0;border:0}
#launchNtfs{font:14px "Segoe UI",sans-serif;background:#0966ac;color:white;border:1px solid #477fa6;border-radius:4px;padding:7px 12px;margin:4px 0}
#launchNtfs:hover{background:#054f85}
#ntfs #msg{max-width:none;flex:1;white-space:normal;overflow-wrap:anywhere}
#ntfs #tools,#ntfs fieldset>div{flex-wrap:wrap}
#ntfs .error:not(:empty){border-left:3px solid #cb7424;padding:5px 8px;overflow-wrap:anywhere}
#ntfs select,#ntfs option{background:var(--paper);color:var(--ink)}
#ntfs .inner,#ntfs td{overflow-wrap:anywhere;white-space:normal}
#ntfs .title{height:auto;min-height:37px}
#ntfs .wide .box{height:170px}
#ntfs #tree button{white-space:normal;overflow-wrap:anywhere}
.net{display:flex;align-items:center;gap:12px;background:var(--hover);padding:11px 12px;border-left:3px solid var(--focus);margin-bottom:13px;overflow-wrap:anywhere}
.net svg{height:25px;width:25px}.smb h3{font-size:14px;font-weight:600;margin:9px 0}
.smb .box{height:154px}.smb .box th:first-child{width:53%}
.smb .box td{overflow-wrap:anywhere;white-space:normal}
.smb .box td:first-child{word-break:normal}
.smb .row label{margin:4px 0}.smb .status{margin-top:9px;min-height:20px;overflow-wrap:anywhere}
.smb .pathline,.smb .net,.smb .status{user-select:text}
.smb input[type=checkbox]{accent-color:var(--focus)}
.smb fieldset{margin:8px 0}.smb .row{flex-wrap:wrap}
.smb fieldset label{display:inline-block;margin-right:14px}
.smb .box td svg{margin-right:5px}
.smb .box tr.sel{background:var(--sel)}
.smb .title{overflow-wrap:anywhere}
.smb .box th{position:sticky;top:0;background:var(--ui)}
.smb .net span{min-width:0}
.smb .row:not(.end){margin-top:9px;gap:7px}.smb .box table{width:100%}.smb fieldset input[type=radio]{width:auto;margin-right:5px}
</style><button id="launchNtfs">Dossiers locaux, NTFS et partages SMB</button><dialog id="ntfs" aria-label="Dossiers locaux, NTFS et partages SMB">
<main><div class="title" id="caption"></div>
<nav><button id="back" title="Précédent">←</button><button id="next" title="Suivant">→</button><button id="up" title="Dossier parent">↑</button><div id="path"></div><button id="refresh">Actualiser</button></nav>
<div class="tools" id="tools"><button id="new">Nouveau dossier</button><button id="open">Ouvrir</button><button id="props">Propriétés</button><button id="rename">Renommer</button><button id="delete">Supprimer</button><button id="client" hidden>Accès réseau</button></div>
<div class="workspace"><aside id="tree"></aside><section id="files"><table><thead><tr><th>Nom</th><th>Type</th><th>Héritage</th><th>Partages SMB</th></tr></thead><tbody id="list"></tbody></table><p id="empty" class="small" style="text-align:center"></p></section></div>
<footer><span id="count"></span><span id="target"></span><span id="msg" role="status"></span><span class="push" id="host"></span></footer></main><div id="menu" hidden></div>

</dialog>`
const $=id=>ui.getElementById(id),frame=$('ntfs')

const detachFrame=consoleFrame(frame,assembly,assetId,session)
const folder='<path fill="#edb442" stroke="#ba8627" d="M1 3h8l3 3h11v14H1z"/><path fill="#ffda79" d="M2 9h21v10H2z"/>',person='<path fill="#2479bc" stroke="#15588e" d="M2 21v-4q7-8 14 0v4z"/><circle cx="9" cy="8" r="5" fill="#ffd7a3" stroke="#925925"/><path fill="#74522c" d="M4 8q0-9 10-4v4l-3-3z"/>'
function icon(k){return '<svg viewBox="0 0 24 24" aria-hidden="true">'+({folder,ou:folder+'<path stroke="#885e19" fill="#fff3cd" d="M9 10h10v8H9zM11 13h6m-6 2h5"/>',user:person,group:'<path fill="#519368" d="M11 19V14q6-7 12 0v5z"/><circle cx="17" cy="7" r="4" fill="#eab782" stroke="#654129"/>'+person,pc:'<path fill="#758798" d="M1 2h22v16H1zM10 17h4v4h5v2H5v-2h5z"/><path fill="#72caef" d="M3 4h18v12H3z"/>',domain:'<path fill="#6688a1" stroke="#34526c" d="M9 1h6v8H9zM2 14h6v8H2zm14 0h6v8h-6zM12 9v3H5v2m7-2h7v2"/>',refresh:'<path fill="none" stroke="#48914b" stroke-width="2.5" d="M20 10a8 8 0 1 0 0 5M20 3v7h-7"/>',prop:'<path fill="white" stroke="#666" d="M4 2h16v20H4z"/><path stroke="#2483c3" stroke-width="2" d="M7 7h10M7 11h10M7 15h7"/>',up:folder+'<path fill="#287b38" d="M12 3l7 8h-5v7h-4v-7H5z"/>',back:'<path fill="#3789cd" d="M1 12L11 2v7h12v6H11v7z"/>',next:'<path fill="#3789cd" d="M23 12L13 2v7H1v6h12v7z"/>'}[k]||folder)+'</svg>'}
function highlighted(container,ids,selected){
 const lines=[...container.querySelectorAll('tr[data-row]')],valid=ids.includes(selected)
 lines.forEach((r,i)=>{const on=valid&&ids[i]===selected;r.tabIndex=on?0:-1;r.classList.toggle('sel',on);r.setAttribute('aria-selected',on)})
 container.tabIndex=valid?-1:0
}
function bindList(container,ids,get,choose,open,context){
 const lines=[...container.querySelectorAll('tr[data-row]')]
 lines.forEach((r,i)=>{
  r.onclick=()=>{choose(ids[i]);r.focus()}
  r.ondblclick=()=>{choose(ids[i]);open?.(ids[i])}
  if(context)r.oncontextmenu=e=>{e.preventDefault();choose(ids[i]);r.focus();context(e)}
 })
 container.onkeydown=e=>{
  const i=ids.indexOf(get())
  if(e.key==='Enter'&&i>=0&&open){e.preventDefault();open(ids[i]);return}
  if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key)||!ids.length)return
  e.preventDefault();const j=e.key==='Home'?0:e.key==='End'?ids.length-1:i<0?(e.key==='ArrowDown'?0:ids.length-1):Math.max(0,Math.min(ids.length-1,i+(e.key==='ArrowDown'?1:-1)))
  choose(ids[j]);lines[j].focus()
 }
}
function win(t){
 const d=document.createElement('dialog');d.setAttribute('aria-label',t);d.innerHTML='<div class="title">'+esc(t)+'<button class="push" aria-label="Fermer">×</button></div><div class="inner"></div>';frame.append(d);d.querySelector("button").onclick=()=>d.close();d.addEventListener('close',()=>d.remove());return d
}
function actions(d,ok,apply){
 const f=document.createElement('div');f.className='row end';f.innerHTML='<button class="yes">OK</button><button>Annuler</button>'+(apply?'<button disabled>Appliquer</button>':'')
 d.lastChild.append(f);f.children[0].onclick=ok;f.children[1].onclick=()=>d.close();if(apply)f.children[2].onclick=apply;return f.children
}
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const slash=String.fromCharCode(92),levels=['Aucun','Lecture','Écriture','Administration']
const saved=new Map(),picked=new Map(),collapsed=new Set(),folders=new Map()
const values=['none','read','write','admin']
let here='disk',historyIds=[here],at=0,machine,domain,people,online,blocked,stamp,busy=false,disposed=false
const ask=(type,args={})=>assembly.query({type:'identity.query',request:{type,...args}})
const items=type=>ask(type+'.list').data?.items||[]
const opened=()=>[...frame.querySelectorAll('dialog[open]')]
const who=k=>people[k][0]+slash+people[k][1]
function entry(id,person,level,prop=true,converted=false){
 return {person,level,prop,converted,id:JSON.stringify([id,person,converted])}
}
function read(){
 const host=assembly.query({type:'asset.list'}).assets.find(x=>x.id===assetId)
 const active=items('session').find(x=>x.active&&x.machineId===assetId&&x.id===session.id&&x.accountId===session.accountId)
 const accounts=items('account'),actor=accounts.find(a=>a.id===active?.accountId)
 const status=ask('domain.status',{sourceMachineId:assetId}).data
 const reason=!host||host.poweredOn===false||host.status&&host.status!=='En service'?'Machine indisponible.':
  !active?'Session fermée ou remplacée.':!actor?.enabled||actor.locked?'Compte désactivé ou verrouillé.':
  !ask('identity.administration',{machineId:assetId,accountId:actor.id}).data?.allowed?'Administration locale non autorisée.':''
 const pc=host?.name||assetId,ad=status?.domain?.shortName||'',ids=Object.create(null)
 if(!reason)for(const x of [...accounts,...items('group')]){
  const local=['local','machine-local'].includes(x.kind)
  if(local?x.ownerId!==assetId:!status?.domain||x.ownerId!==status.domain.id)continue
  ids[x.id]=[local?pc:ad,x.login||x.name,x.login?'user':'group',
   ({local:'Compte local',domain:'Compte du domaine','machine-local':'Groupe local','domain-global':'Groupe global','domain-local':'Groupe de domaine local'})[x.kind],local,x.enabled,x.locked]
 }
 const dirs=reason?[]:items('folder').filter(x=>x.machineId===assetId)
 const client=!reason&&smbClientSessionId&&items('session').find(x=>x.active&&x.id===smbClientSessionId)
 const clientHost=client&&assembly.query({type:'asset.list'}).assets.find(x=>x.id===client.machineId)
 return {pc,ad,ids,dirs,reason,
  client:clientHost&&clientHost.poweredOn!==false&&(!clientHost.status||clientHost.status==='En service')&&ids[client.accountId]?{id:client.id,name:clientHost.name,account:client.accountId}:null,
  shares:reason?[]:items('share').filter(x=>x.machineId===assetId),login:actor?qualified(assembly,assetId,actor):null,available:!!status?.directoryAvailable,
  revision:ask('state.summary').data?.revision}
}
function adopt(s){
 stamp=JSON.stringify(s);machine=s.pc;domain=s.ad;people=s.ids;online=s.available;blocked=s.reason
 $('host').textContent=machine+' · '+(s.login||'Session fermée')
 shares.clear()
 for(const x of s.shares)shares.set(x.id,{folder:x.folderId,name:x.name,acl:x.acl.map(a=>entry('smb',a.principalId,values.indexOf(a.level),false))})
 client=s.client
 $('client').hidden=!smbClientSessionId
 $('client').disabled=!client
 $('client').textContent=client?'Voir depuis '+client.name:'Session cliente indisponible'
 folders.clear()
 folders.set('disk',{name:'Dossiers locaux',parent:null,acl:[]})
 for(const x of s.dirs)folders.set(x.id,{name:x.name,parent:x.parentId??'disk',inherit:x.inheritanceEnabled,
  acl:x.acl.map(a=>entry(x.id,a.principalId,values.indexOf(a.level),a.inheritable!==false,a.converted===true))})
 if(!folders.has(here)){here='disk';saved.clear()}
 if(historyIds.some(x=>!folders.has(x))){historyIds=[here];at=0}
 if(blocked){saved.clear();picked.clear()}
}
function abandon(s,applied=false){
 for(const d of opened().reverse())d.close()
 adopt(s);render((blocked?blocked+' ':'')+'Modification concurrente ou cible indisponible. '+(applied?'Commande appliquée. ':'')+'Modifications provisoires abandonnées.')
}
function sync(force=false){
 if(!frame.open||disposed||busy)return false
 const s=read(),changed=JSON.stringify(s)!==stamp
 if(changed&&opened().length){abandon(s);return false}
 if(changed)adopt(s)
 if(changed||force){
  const focus=$('list').contains(ui.activeElement)
  render(blocked||'Affichage actualisé')
  if(focus)($('list').querySelector('.sel')||$('list')).focus()
 }
 return true
}
function send(type,params){
 const rev=assembly.getSnapshot().revision
 if(!sync()||blocked)return {success:false}
 const before=JSON.parse(stamp).revision
 busy=true
 let result
 try{
  result=assembly.dispatch({commandVersion:1,id:commandId(),type:'identity.command',targetId:'identity',expectedRevision:rev,
   params:{request:{type,actorSessionId:session.id,params}}})
 }finally{busy=false}
 if(disposed)return {success:false}
 const r=result.status==='applied'?result.result:{success:false,code:result.code}
 const s=read(),step=r.success?1:0
 if(r.code==='revision_conflict'||assembly.getSnapshot().revision!==rev+step||s.revision!==before+step||s.reason||(!r.success&&JSON.stringify(s)!==stamp)){
  abandon(s,r.success);return {success:false}
 }
 if(r.success)adopt(s)
 return r
}
function error(code){
 return ({folder_not_empty:'Ce dossier contient des éléments ou reste partagé. Retirez ces références avant de le supprimer.',
  ntfs_insufficient_permission:'Vous ne disposez pas des autorisations nécessaires pour cette opération.',
  invalid_or_duplicate_folder:'Nom invalide ou déjà utilisé à cet emplacement.',duplicate_folder:'Un dossier porte déjà ce nom.',
  administrator_required:'Cette opération exige les droits d’administration sur la machine.',
  permission_not_found:'Cette autorisation n’existe plus.',forbidden:'Cette opération est interdite dans la séance.'})[code]||'Opération refusée. Vérifiez la cible et vos droits.'
}
function manage(remove){
 const id=chosen()
 if(!id||!reachable(id))return
 const d=win(remove?'Supprimer le dossier':'Renommer le dossier')
 d.lastChild.innerHTML='<p>'+esc(full(id))+'</p>'+(remove?'<p>Supprimer ce dossier ?</p>':'<label>Nom du dossier<input maxlength="159" value="'+esc(f(id).name)+'"></label>')+'<div role="alert" class="note error"></div>'
 const b=actions(d,()=>{
  const result=send(remove?'folder.delete':'folder.rename',{folderId:id,...(remove?{}:{name:d.querySelector('input').value.trim()})})
  if(!d.open)return
  if(!result.success){d.querySelector('.note').textContent=error(result.code);return}
  d.close();render(remove?'Dossier supprimé.':'Dossier renommé.')
 })
 d.showModal();if(remove)b[1].focus();else d.querySelector('input').select()
}
function effective(id){
 const d=win('Droits NTFS effectifs')
 d.lastChild.innerHTML='<p>'+esc(full(id))+'</p><label>Compte<select></select></label><p class="note" role="status"></p>'
 const s=d.querySelector('select')
 for(const [k,v] of Object.entries(people))if(v[2]==='user')s.add(new Option(who(k),k))
 s.value=session.accountId
 s.onchange=()=>{
  if(!sync())return
  const params={folderId:id,accountId:s.value},type='ntfs.effectivePermission'
  const inspect=()=>ask(type,params)
  const r=assembly.traceOperation?assembly.traceOperation({source:'assembly',action:'identity.query',
   targetId:id,request:{params:{request:{type,params}}}},inspect):inspect()
  d.querySelector('.note').textContent=r.success?'Niveau NTFS calculé par le moteur · '+levels[values.indexOf(r.data.level)]:'Calcul indisponible. Vérifiez le compte.'
 }
 actions(d,()=>d.close());d.showModal();s.onchange()
}
const f=id=>folders.get(id),kids=id=>[...folders.keys()].filter(x=>f(x).parent===id).sort((a,b)=>f(a).name.localeCompare(f(b).name,'fr'))
function chain(id){let path=[];while(id){path.unshift(id);id=f(id).parent}return path}
const full=id=>machine+slash+chain(id).map(x=>f(x).name).join(slash)
const chosen=()=>saved.get(here)
function go(id,record=true){if(!f(id))return;if(record&&id!==here){historyIds.splice(++at);historyIds.push(id)}here=id;chain(id).forEach(x=>collapsed.delete(x));render()}
function drawTree(){
 const tree=$('tree');tree.replaceChildren()
 const root=document.createElement('div');root.innerHTML=icon('pc')+' Ce PC';tree.append(root)
 function node(id,parent){
  let children=kids(id),btn=document.createElement('button');btn.innerHTML=icon(id==='disk'?'pc':'folder')+esc(f(id).name);btn.className=id===here?'sel':''
  btn.onclick=e=>{e.preventDefault();go(id)}
  btn.oncontextmenu=e=>{e.preventDefault();menu(e,id)}
  if(children.length){
   const det=document.createElement('details'),sum=document.createElement('summary');det.open=!collapsed.has(id)
   det.ontoggle=()=>{if(det.isConnected)det.open?collapsed.delete(id):collapsed.add(id)}
   sum.append(btn);det.append(sum);parent.append(det);children.forEach(child=>node(child,det))
  }else{btn.classList.add('leaf');parent.append(btn)}
 }
 node('disk',tree)
}
function render(message=''){
 $('menu').hidden=true
 $('new').disabled=!!blocked

 const ids=kids(here),list=$('list')
 if(!ids.includes(chosen()))saved.delete(here)
 drawTree();$('caption').innerHTML=icon('folder')+esc(f(here).name)+'<span class="push small">Explorateur de fichiers</span><button aria-label="Fermer la console">×</button>'
 $('caption').lastChild.onclick=()=>frame.close()
 $('path').innerHTML='Ce PC › '+chain(here).map(id=>'<button data-go="'+esc(id)+'">'+esc(f(id).name)+'</button>').join(' › ')
 $('path').querySelectorAll('button').forEach(b=>b.onclick=()=>go(b.dataset.go))
 $('back').disabled=!at;$('next').disabled=at===historyIds.length-1;$('up').disabled=!f(here).parent
 list.innerHTML=ids.map(id=>'<tr data-row><td>'+icon('folder')+esc(f(id).name)+'</td><td>Dossier de fichiers</td><td>'+(f(id).parent==='disk'?'Racine':f(id).inherit?'Activé':'Désactivé')+'</td><td>'+esc(listShares(id).map(k=>networkName(shares.get(k))).join(', ')||'—')+'</td></tr>').join('')
 $('empty').textContent=ids.length?'':'Ce dossier est vide.'
 $('count').textContent=ids.length+' élément'+(ids.length>1?'s':'');$('msg').textContent=message||blocked
 function mark(){highlighted(list,ids,chosen());$('target').textContent=chosen()?'Sélection : '+f(chosen()).name:'Aucune sélection';$('open').disabled=$('rename').disabled=$('delete').disabled=$('props').disabled=!chosen()}
 bindList(list,ids,chosen,x=>{saved.set(here,x);mark();$('msg').textContent=''},go,e=>menu(e,chosen()));mark()
}
function reachable(id){
 const seen=new Set()
 while(id&&f(id)&&!seen.has(id)){if(id==='disk')return true;seen.add(id);id=f(id).parent}
 return false
}
function menu(e,id){
 e.preventDefault();const m=$('menu');m.replaceChildren()
 for(const [text,fn] of [['Ouvrir',()=>go(id)],['Nouveau dossier',()=>create(id)],...(id==='disk'?[]:[['Propriétés',()=>properties(id)]])]){
 const btn=document.createElement('button');btn.textContent=text;btn.onclick=()=>{m.hidden=true;fn()};m.append(btn)}
 m.hidden=false;m.style.top=Math.min(e.clientY,innerHeight-m.offsetHeight)+'px';m.style.left=Math.min(e.clientX,innerWidth-m.offsetWidth)+'px';m.firstChild.focus()
}
$('files').oncontextmenu=e=>{if(!e.target.closest('tr[data-row]'))menu(e,here)}
frame.addEventListener('pointerdown',e=>{if(!e.target.closest('#menu'))$('menu').hidden=true})
$('back').onclick=()=>go(historyIds[--at],false);$('next').onclick=()=>go(historyIds[++at],false);$('up').onclick=()=>go(f(here).parent)
$('new').onclick=()=>create(here);$('open').onclick=()=>go(chosen());$('props').onclick=()=>properties(chosen())
$('refresh').onclick=()=>sync(true)
$('rename').onclick=()=>manage(false);$('delete').onclick=()=>manage(true)
frame.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!$('menu').hidden){e.preventDefault();$('menu').hidden=true}
 if(e.key==='F5'){e.preventDefault();$('menu').hidden=true;$('refresh').onclick()}
 if(frame.querySelector('dialog[open]'))return
 if(e.altKey&&e.key==='Enter'&&chosen()){e.preventDefault();properties(chosen())}
 if(e.ctrlKey&&e.shiftKey&&e.key.toLowerCase()==='n'){e.preventDefault();create(here)}
},true)
$('list').addEventListener('keydown',e=>{if(e.altKey)e.stopImmediatePropagation()},true)
function create(parent){
 if(blocked||!reachable(parent))return
 const d=win('Nouveau dossier');d.lastChild.innerHTML='<p class="pathline">'+esc(full(parent))+'</p><label>Nom du dossier<input autofocus value="Nouveau dossier"></label><div class="note error" role="alert"></div>'
 const input=d.querySelector('input'),b=actions(d,()=>{
 const value=input.value.trim()
 if(!value||value.length>159||/[\\/:*?"<>|\x00-\x1f]/.test(value)||value.endsWith('.')||kids(parent).some(x=>f(x).name.toLowerCase()===value.toLowerCase())){d.querySelector('.note').textContent='Choisissez un nom de dossier valide et unique à cet emplacement.';return}

 const r=send('folder.create',{machineId:assetId,parentId:parent==='disk'?null:parent,name:value})
 if(!d.open)return
 if(!r.success){d.querySelector('.note').textContent=error(r.code);return}
 d.close();saved.set(parent,r.data.folder.id);go(parent);$('msg').textContent='Dossier créé.'
 });input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();b[0].click()}};d.showModal();input.select()
}
function rules(id,obj=f(id)){
 let all=obj.acl.map(x=>({...x,source:id})),parent=obj.parent
 if(obj.inherit&&parent&&parent!=='disk')all.push(...rules(parent).filter(x=>x.prop))
 return all
}
function origin(id,r){return r.source!==id?'Héritée':r.converted?'Convertie':'Directe'}
function showRules(box,id,obj,selection,choose,open){
 const all=rules(id,obj).filter(r=>people[r.person]),ids=all.map(x=>x.id)
 box.innerHTML='<table><thead><tr><th>Utilisateur ou groupe</th><th>Niveau</th><th>Origine</th></tr></thead><tbody>'+all.map(r=>'<tr data-row><td>'+icon(people[r.person][2])+esc(who(r.person))+'</td><td>'+levels[r.level]+'</td><td>'+origin(id,r)+'</td></tr>').join('')+'</tbody></table>'+(ids.length?'':'<p>Aucune autorisation.</p>')
 function mark(n){let r=all.find(x=>x.id===n);choose(r);highlighted(box,ids,r?.id)}
 bindList(box,ids,selection,mark,open);mark(selection())
}
function detail(r,id){return r?who(r.person)+' · '+people[r.person][3]+' · '+(r.source===id?origin(id,r):'Héritée de '+full(r.source))+' · '+(r.prop?'Dossier et sous-dossiers':'Ce dossier uniquement'):'Sélectionnez une autorisation.'}
function properties(id){
 if(!reachable(id)||id==='disk')return
 const d=win('Propriétés de '+f(id).name);d.classList.add('wide')
 function page(sec){
  d.lastChild.innerHTML='<div class="tabs"><button>Général</button><button>Partage</button><button>Sécurité</button></div><div class="panel"><div class="dialog-heading">'+icon('folder')+esc(f(id).name)+'</div><p class="pathline">'+esc(full(id))+'</p></div>'
  const p=d.querySelector('.panel'),tabs=d.querySelectorAll('.tabs button');tabs[sec==='share'?1:sec?2:0].className='current';tabs[0].onclick=()=>page(false);tabs[2].onclick=()=>page(true);tabs[1].onclick=()=>page('share')
  if(sec==='share'){sharingPage(p,id,d)}else if(sec){
   p.insertAdjacentHTML('beforeend','Noms de groupes ou d’utilisateurs<div class="box"></div><div class="note" role="status"></div><div class="row end"><button data-effective>Droits effectifs</button><button data-edit>Modifier…</button><button data-adv>Avancé</button></div>')
   const refresh=()=>showRules(p.querySelector('.box'),id,f(id),()=>picked.get(id),r=>{if(r)picked.set(id,r.id);else picked.delete(id);p.querySelector('.note').textContent=detail(r,id)},()=>edit(id,false,refresh))
   refresh();p.querySelector('[data-edit]').onclick=()=>edit(id,false,refresh);p.querySelector('[data-adv]').onclick=()=>edit(id,true,refresh)

   p.querySelector('[data-effective]').onclick=()=>effective(id)
  }else p.insertAdjacentHTML('beforeend','<hr><p>Type : dossier de fichiers</p><p>Contient : '+kids(id).length+' sous-dossier(s) direct(s)</p>')
  actions(d,()=>d.close(),()=>{});tabs[sec==='share'?1:sec?2:0].focus()
 }
 page(false);d.showModal();d.querySelector('.current').focus()
}
function selector(id,obj,done,guard){
 const q=win('Sélectionner un utilisateur ou un groupe')
 q.lastChild.innerHTML='<p class="pathline">'+esc(full(id))+'</p><fieldset data-place><legend>Emplacement</legend><label><input type="radio" name="realm" checked>'+esc(machine)+' (ordinateur local)</label><label><input type="radio" name="realm" '+(online?'':'disabled')+'>'+esc(domain||'Indisponible')+' (domaine)</label></fieldset><label>Objets sans autorisation directe<select size="6"></select></label><div class="note"></div>'
 const s=q.querySelector('select'),radios=q.querySelectorAll('input'),b=actions(q,()=>{if(!guard())return;if(s.value&&people[s.value]){let k=s.value;q.close();done(k)}else q.recheck()})
 function list(){let realm=radios[0].checked;s.replaceChildren()
 for(let k in people)if(people[k][4]===realm&&!obj.acl.some(r=>r.person===k&&!r.converted))s.add(new Option(who(k)+' · '+people[k][3],k))
 s.selectedIndex=-1;b[0].disabled=true;q.querySelector('.note').textContent=s.length?'Sélectionnez un objet.':'Aucun autre objet disponible.'}
 q.recheck=()=>{
  const prior=s.value;list()
  if(prior&&people[prior]){s.value=prior;if(s.value)s.onchange()}
  else if(prior)q.querySelector('.note').textContent='Cible disparue. Sélectionnez un autre objet.'
 }
 radios.forEach(r=>r.onchange=list);list();s.onchange=()=>{b[0].disabled=!s.value;q.querySelector('.note').textContent=s.value&&people[s.value]?who(s.value):''}
 s.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();b[0].click()}};s.ondblclick=()=>b[0].click();q.showModal();radios[0].focus()
}
function edit(id,advanced,refresh){
 const d=win((advanced?'Paramètres de sécurité avancés de ':'Autorisations pour ')+f(id).name);d.classList.add('wide')
 let draft=structuredClone(f(id)),sel=picked.get(id),dirty=false,current
 const removals=new Set()
 let mode=null
 function check(){return d.open&&sync()&&reachable(id)}
 function commit(){
  if(!check())return false
  if(!dirty)return true
  const ops=[],live=f(id)
  // Seules les entrées explicitement modifiées ou retirées engendrent une commande.
  for(const a of draft.acl){
   if(a.converted)continue
   const old=live.acl.find(x=>x.id===a.id)
   if(!old||old.level!==a.level||old.prop!==a.prop)
    ops.push(['ntfs.setPermission',{principalId:a.person,level:values[a.level],inheritable:a.prop}])
  }
  for(const a of live.acl)if(removals.has(a.id)&&!draft.acl.some(x=>x.id===a.id))
   ops.push(['ntfs.removePermission',{principalId:a.person,source:a.converted?'converted':'explicit'}])
  if(mode)ops.push(mode==='enable'?['ntfs.enableInheritance',{}]:['ntfs.disableInheritance',{mode}])
  let applied=0
  for(const [type,params] of ops){
   const result=send(type,{folderId:id,...params})
   if(!d.open)return false
   if(!result.success){
    refresh();draw()
    const n=d.querySelector('.note');n.setAttribute('role','alert');n.classList.add('error')
    n.textContent=(applied?applied+' modification(s) déjà appliquée(s). ':'')+error(result.code)
    return false
   }
   applied++
  }
  removals.clear();mode=null;dirty=false;draft=structuredClone(f(id))
  picked.set(id,sel);refresh();draw();render('Autorisations actualisées.')
  d.querySelector('.note').textContent='Modifications appliquées au parc.'
  return true
 }
 function draw(){
  d.lastChild.innerHTML='<div class="panel"><p class="pathline">'+esc(full(id))+'</p><div class="box"></div><div class="row"><button data-add>Ajouter…</button><button data-del>Supprimer</button>'+(advanced?'<button class="push" data-inherit>'+(draft.inherit?'Désactiver':'Activer')+' l’héritage</button>':'')+'</div><div class="warn"></div><fieldset><legend>Niveau d’autorisation dans R2D3</legend><div style="display:flex;gap:14px">'+levels.map((x,i)=>'<label><input type="radio" name="level" value="'+i+'">'+x+'</label>').join('')+'</div><label><input type="checkbox" data-prop>Transmettre aux sous-dossiers</label></fieldset><div class="note" role="status"></div></div>'
  const el=x=>d.querySelector(x),b=actions(d,()=>{if(commit())d.close()},commit);b[2].disabled=!dirty
  const mark=()=>{dirty=true;b[2].disabled=false}
  function select(r){
   current=r;sel=r?.id
   const inherited=r&&r.source!==id
   el('[data-del]').disabled=!r||inherited||!!(r.converted&&mode);el('fieldset').disabled=!r||inherited||r.converted
   el('.warn').textContent=detail(r,id)
   el('.note').textContent=mode?'Validez le changement d’héritage avant une autre opération sur les entrées converties.':inherited?'Cette autorisation se modifie sur le dossier d’origine.':r?.converted?'Entrée convertie. Vous pouvez la retirer ou ajouter une entrée directe.':'« Aucun » ne bloque pas les droits obtenus par ailleurs.'
   d.querySelectorAll('[name=level]').forEach(x=>x.checked=r?.level===Number(x.value));el('[data-prop]').checked=!!r?.prop
  }
  showRules(el('.box'),id,draft,()=>sel,select)
  el('fieldset').onchange=()=>{if(!check())return;let x=draft.acl.find(x=>x.id===sel);if(!x||x.converted)return
   x.level=Number(el('[name=level]:checked').value);x.prop=el('[data-prop]').checked;mark()
   showRules(el('.box'),id,draft,()=>sel,select)}
  el('[data-add]').onclick=()=>check()&&selector(id,draft,k=>{const x=entry(id,k,1);removals.delete(x.id);draft.acl.push(x);sel=x.id;dirty=true;draw();d.querySelector('tr.sel').focus()},check)
  el('[data-del]').onclick=()=>{if(!check()||!current||current.source!==id)return
   const q=win('Retirer une autorisation');q.lastChild.innerHTML='<p>Retirer l’autorisation '+origin(id,current).toLowerCase()+' de <b>'+esc(who(current.person))+'</b> sur '+esc(full(id))+' ?</p><p>Le compte ou le groupe sera conservé.</p>'
   let a=actions(q,()=>{if(!check())return;removals.add(sel);draft.acl=draft.acl.filter(x=>x.id!==sel);sel=undefined;dirty=true;q.close();draw();el('.box').focus()});q.showModal();a[1].focus()}
  if(advanced){
   el('[data-inherit]').disabled=!!mode||!draft.parent||draft.parent==='disk'
   el('[data-inherit]').onclick=()=>{
    if(!check())return; if(!draft.inherit){mode='enable';draft.inherit=true;dirty=true;draw();return}
    const q=win('Bloquer l’héritage');q.lastChild.innerHTML='<p>'+esc(full(id))+'</p><p>Que faire des autorisations héritées ?</p><button class="prompt">Convertir les autorisations héritées en autorisations explicites</button><button class="prompt">Retirer toutes les autorisations héritées de ce dossier</button><button>Annuler</button>'
    const [convert,remove,cancel]=q.lastChild.querySelectorAll('button')
    function disable(keep){if(!check())return;
     const old=rules(id,draft).filter(r=>r.source!==id)
     if(keep)for(let r of old){
      let x=draft.acl.find(x=>x.person===r.person&&x.converted)
      if(!x){x=entry(id,r.person,r.level,r.prop,true);draft.acl.push(x)}else{x.level=Math.max(x.level,r.level);x.prop||=r.prop}
     }
     mode=keep?'preserve':'removeInherited';draft.inherit=false;dirty=true;q.close();draw()
    }
    convert.onclick=()=>disable(true);remove.onclick=()=>disable(false);cancel.onclick=()=>q.close();q.showModal();cancel.focus()
   }
  }
 }
 draw();d.showModal();(d.querySelector('tr.sel')||d.querySelector('.box')).focus()
}


// Module inséré dans mountNtfs. Même session, même révision et même cycle de vie.
const shares=new Map()
let client
const shareChoice=new Map(),principalChoice=new Map()
const listShares=id=>[...shares.keys()].filter(k=>shares.get(k).folder===id)
const networkName=x=>slash+slash+machine+slash+x.name
const safeName=n=>n.length>0&&n.length<160&&!/[\\/\x00-\x1f]/.test(n)&&!!n.trim()
function notice(d,text,error=false){
 const n=d.querySelector('.status');n.textContent=text;n.classList.toggle('error',error);n.setAttribute('role',error?'alert':'status')
}
function sharingPage(p,id,d){
 p.classList.add('smb')
 function display(){
  const ids=listShares(id)
  if(!ids.includes(shareChoice.get(id)))shareChoice.delete(id)
  const selected=()=>shareChoice.get(id)
  p.innerHTML='<div class="net">'+icon('folder')+'<span><b>'+esc(full(id))+'</b><br>'+(ids.length?'Dossier partagé':'Dossier non partagé')+'</span></div><h3>Chemins réseau</h3><div class="box" style="height:119px"><table><tbody>'+ids.map(k=>'<tr data-row><td>'+icon('pc')+esc(networkName(shares.get(k)))+'</td></tr>').join('')+'</tbody></table>'+(ids.length?'':'<p class="small" style="padding-left:12px">Aucun partage sur ce dossier.</p>')+'</div><div class="row"><button data-advanced>Partage avancé…</button><button data-newshare>Nouveau partage…</button></div><p class="small">Les autorisations de partage concernent les accès par le réseau. Les autorisations du dossier figurent dans Sécurité.</p>'
  const box=p.querySelector('.box'),advanced=p.querySelector('[data-advanced]')
  function mark(k){if(k)shareChoice.set(id,k);highlighted(box,ids,selected());advanced.disabled=ids.length>1&&!selected()}
  function launch(k){if(!sync()||!reachable(id))return;if(k&&shares.get(k)?.folder!==id){display();return}advancedShare(id,k,display)}
  if(ids.length===1&&!shareChoice.has(id)&&!d.seenShares)shareChoice.set(id,ids[0])
  d.seenShares=true
  bindList(box,ids,selected,mark,launch);mark(selected())
  advanced.disabled=ids.length>0&&!selected()
  advanced.onclick=()=>launch(selected())
  p.querySelector('[data-newshare]').onclick=()=>launch(null)
  p.querySelector('[data-newshare]').hidden=!ids.length
 }
 d.reloadShare=display;display()
}
function advancedShare(id,k,refresh){
 const d=win('Partage avancé');d.classList.add('smb')
 let original=k?shares.get(k):null
 let draft=original?structuredClone(original):{folder:id,name:f(id).name,acl:[]}
 let checked=!!original,dirty=false,selected=principalChoice.get(k)
 // Seule la confirmation nominative peut alimenter cette liste.
 let removals=new Set()
 const check=()=>d.open&&sync()&&reachable(id)&&(!k||shares.get(k)===original)
 function valid(){
  if(!safeName(draft.name))return 'Saisissez un nom de 1 à 159 caractères, sans barre oblique, barre inverse ni caractère de contrôle.'
  if([...shares].some(([key,x])=>key!==k&&x.name.toLowerCase()===draft.name.toLowerCase()))return 'Ce nom de partage existe déjà sur '+machine+'.'
  return ''
 }
 function save(close){
  if(!check())return
  if(!dirty){if(close)d.close();return}
  if(!checked&&k){
   const q=win('Arrêter le partage')
   q.lastChild.innerHTML='<p>Arrêter le partage <b>'+esc(networkName(original))+'</b> ?</p><p>Le dossier et ses autorisations NTFS seront conservés.</p>'
   const a=actions(q,()=>{
    if(!check())return
    const result=send('share.delete',{shareId:k})
    if(!d.open)return
    q.close()
    if(!result.success)return refusal(result)
    principalChoice.delete(k);shareChoice.delete(id);d.close();refresh();render('Partage arrêté. Dossier conservé.')
   })
   q.showModal();a[1].focus();return
  }
  if(!checked){if(close)d.close();return}
  if(valid())return notice(d,valid(),true)
  // Recalcul depuis le dernier état confirmé après chaque succès, y compris partiel.
  const steps=[]
  if(!k)steps.push(['share.create',{machineId:assetId,folderId:id,name:draft.name}])
  else if(original.name!==draft.name)steps.push(['share.rename',{name:draft.name}])
  for(const person of removals)if(original?.acl.some(r=>r.person===person)&&!draft.acl.some(r=>r.person===person))
   steps.push(['share.removePermission',{principalId:person}])
  for(const r of draft.acl)if(original?.acl.find(x=>x.person===r.person)?.level!==r.level){
   if(!people[r.person])return notice(d,'Identité indisponible. Actualisez le partage.',true)
   steps.push(['share.setPermission',{principalId:r.person,level:values[r.level]}])
  }
  let applied=0
  for(const [type,params] of steps){
   if(!check())return
   const result=send(type,k?{...params,shareId:k}:params)
   if(!d.open)return
   if(!result.success)return refusal(result,applied)
   if(!k)k=result.data?.share?.id
   original=shares.get(k)
   if(!original||original.folder!==id)return abandon(read(),true)
   applied++
   shareChoice.set(id,k);refresh();render('Partage actualisé.')
  }
  removals.clear();principalChoice.set(k,selected);dirty=false
  if(close)d.close();else{paint();notice(d,'Partage appliqué. La sauvegarde serveur reste distincte.')}
 }
 function refusal(r,count=0){
  const msg=({share_referenced:'Arrêt refusé. Retirez d’abord le mappage qui utilise ce partage.',
   invalid_share:'Nom de partage invalide ou déjà utilisé.',invalid_permission:'Autorisation de partage invalide.',
   share_not_found:'Ce partage a disparu.'})[r.code]||error(r.code)
  notice(d,(count?count+' commande(s) déjà appliquée(s). ':'')+msg,true)
 }
 function paint(){
  d.lastChild.innerHTML='<p class="pathline">'+esc(full(id))+'</p><div class="panel"><label><input type="checkbox" data-enable>Partager ce dossier</label><fieldset><legend>Partage SMB</legend><label style="display:block;margin:0">Nom du partage<input data-name></label><p class="pathline" data-preview></p><button data-rights>Autorisations…</button><p class="small" data-count></p></fieldset><div class="status"></div></div>'
  const find=x=>d.querySelector(x),enable=find('[data-enable]'),input=find('[data-name]'),b=actions(d,()=>save(true),()=>save(false))
  function update(){
   enable.checked=checked;find('fieldset').disabled=!checked
   find('[data-preview]').textContent=networkName(draft)
   find('[data-count]').textContent=draft.acl.length?draft.acl.length+' autorisation(s) de partage.':'Aucune autorisation de partage. Aucun accès réseau accordé.'
   b[2].disabled=!dirty||(!k&&!checked)
   notice(d,checked?'':k?'L’arrêt du partage demandera confirmation.':'Cochez la case pour créer le partage.')
  }
  input.value=draft.name
  input.oninput=()=>{draft.name=input.value;dirty=true;update()}
  enable.onchange=()=>{checked=enable.checked;dirty=true;update()}
  find('[data-rights]').onclick=()=>{
   if(!check())return
   if(valid())return notice(d,valid(),true)
   permissions()
  }
  update();if(d.open)enable.focus()
 }
 function permissions(){
  const q=win('Autorisations pour '+draft.name);q.classList.add('wide','smb')
  let rows=structuredClone(draft.acl),sel=selected,initial=JSON.stringify(rows)
  const pending=new Set(removals)
  const guard=()=>q.open&&check()
  function draw(){
   q.lastChild.innerHTML='<div class="net">'+icon('pc')+'<span><b>'+esc(networkName(draft))+'</b><br>Autorisations de partage SMB</span></div><div class="panel"><div class="box"><table><thead><tr><th>Utilisateur ou groupe</th><th>Type</th><th>Niveau</th></tr></thead><tbody>'+rows.map(r=>'<tr data-row><td>'+icon(people[r.person]?.[2]||'user')+esc(people[r.person]?who(r.person):'Identité indisponible · '+r.person)+'</td><td>'+esc(people[r.person]?.[3]||'')+'</td><td>'+levels[r.level]+'</td></tr>').join('')+'</tbody></table></div><div class="row"><button data-add>Ajouter…</button><button data-remove>Supprimer</button></div><fieldset><legend>Niveau SMB dans R2D3</legend>'+levels.map((x,i)=>'<label><input type="radio" name="smb" value="'+i+'">'+x+'</label>').join('')+'</fieldset><div class="status"></div><div class="small">OK prépare ces autorisations. Validez ensuite dans Partage avancé.</div></div>'
   const el=x=>q.querySelector(x),box=el('.box'),ids=rows.map(r=>r.id)
   function choose(n){
    const r=rows.find(x=>x.id===n);sel=r?.id;highlighted(box,ids,sel)
    el('[data-remove]').disabled=!r;el('fieldset').disabled=!r||!people[r.person]
    q.querySelectorAll('[name=smb]').forEach(x=>x.checked=r?.level===Number(x.value))
    notice(q,r&&people[r.person]?'Sélection : '+who(r.person):'Sélectionnez une identité ou cliquez sur Ajouter.')
   }
   bindList(box,ids,()=>sel,choose);choose(sel)
   el('fieldset').onchange=e=>{if(!guard())return;const r=rows.find(x=>x.id===sel);if(!r)return;r.level=Number(e.target.value);box.querySelector('tr.sel').lastChild.textContent=levels[r.level]}
   el('[data-add]').onclick=()=>{if(guard())selector(id,{acl:rows},person=>{const x=entry("smb",person,1,false);pending.delete(person);rows.push(x);sel=x.id;draw();q.querySelector('tr.sel').focus()},guard)}
   el('[data-remove]').onclick=()=>{
    if(!guard())return
    const r=rows.find(x=>x.id===sel);if(!r)return
    const ask=win('Retirer une autorisation de partage')
    ask.lastChild.innerHTML='<p>Retirer l’autorisation SMB de <b>'+esc(people[r.person]?who(r.person):r.person)+'</b> sur <b>'+esc(networkName(draft))+'</b> ?</p><p>Les autorisations NTFS restent inchangées.</p>'
    const a=actions(ask,()=>{if(!guard())return;pending.add(r.person);rows=rows.filter(x=>x.id!==sel);sel=undefined;ask.close();draw();el('.box').focus()})
    ask.showModal();a[1].focus()
   }
   actions(q,()=>{
    if(!guard())return
    if(initial!==JSON.stringify(rows)){draft.acl=rows;dirty=true;removals=pending}
    selected=sel;q.close();paint()
   })
  }
  draw();q.showModal();(q.querySelector('tr.sel')||q.querySelector('.box')).focus()
 }
 paint();d.showModal()
}
$('client').onclick=()=>{
 if(!sync()||!client)return
 const d=win(client.name+' · Explorateur de fichiers');d.classList.add('smb','wide')
 let selected
 function draw(){
  const ids=[...shares.keys()].filter(k=>reachable(shares.get(k).folder)).sort((a,b)=>shares.get(a).name.localeCompare(shares.get(b).name,'fr'))
  if(!ids.includes(selected)){selected=undefined}
  const share=shares.get(selected)
  d.lastChild.innerHTML='<div class="net">'+icon('pc')+'<span><b>'+esc(client.name)+' · '+esc(who(client.account))+'</b><br>Réseau › '+esc(machine)+'</span></div><div class="panel"><div class="box"><table><thead><tr><th>Chemin réseau</th><th>Type</th></tr></thead><tbody>'+ids.map(k=>'<tr data-row><td>'+icon('folder')+esc(networkName(shares.get(k)))+'</td><td>Dossier partagé</td></tr>').join('')+'</tbody></table></div><div class="row"><button data-read>Ouvrir</button><button data-write>Tester l’écriture</button></div><div class="status" role="status"></div><div data-info></div></div><div class="row end"><button data-close>Fermer</button></div>'
  const el=x=>d.querySelector(x),box=el('.box')
  function choose(k){selected=k;highlighted(box,ids,k);el('[data-read]').disabled=el('[data-write]').disabled=!k;el('[data-info]').replaceChildren();notice(d,k?'Sélection : '+networkName(shares.get(k)):'Aucun partage sélectionné.')}
  function test(write){
   const x=shares.get(selected)
   if(!x||!reachable(x.folder)){draw();notice(d,'Partage indisponible. Sélectionnez une autre ressource.',true);return}
   if(!sync()||!client||!d.open)return
   const args={sessionId:client.id,shareId:selected}
   // Un geste explicite, une preuve. Les rafraîchissements restent silencieux.
   let r,result
   const inspect=()=>{
    r=ask('access.evaluateSmb',{...args,operation:write?'write':'read'})
    result=!write&&r.success?ask('smb.folderBrowse',args):r
    return {success:result.success,code:result.code}
   }
   if(assembly.traceOperation){
    const request={type:'access.evaluateSmb',actorSessionId:client.id,
     params:{shareId:selected,operation:write?'write':'read'}}
    const outcome=assembly.traceOperation({source:'assembly',action:'identity.query',
     request:{params:{request}}},inspect)
    if(!result)r=result=outcome
   }else inspect()
   const why=({share_insufficient_permission:'Droits SMB insuffisants',ntfs_insufficient_permission:'Droits NTFS insuffisants',
    server_unreachable:'Serveur inaccessible',service_unavailable:'Service SMB indisponible',
    actor_session_invalid:'Session fermée',identity_not_recognized:'Identité inconnue'})[result.code]||'Accès impossible'
   notice(d,(write?'Écriture':'Lecture')+(result.success?' autorisée':' refusée')+' sur '+networkName(x)+(result.success?'':' · '+why),!result.success)
   const info=el('[data-info]');info.replaceChildren()
   if(!write&&result.success){
    const files=[...result.data.folders,...result.data.files]
    const line=document.createElement('p');line.textContent=files.map(y=>y.name).join(' · ')||'Aucun élément visible.';info.append(line)
   }
   const level=v=>levels[values.indexOf(v)]||'Indéterminé'
   if(r.data?.effectiveLevel)info.insertAdjacentHTML('beforeend','<p>Partage SMB : <b>'+level(r.data.shareLevel)+'</b> · Dossier NTFS : <b>'+level(r.data.ntfsLevel)+'</b> · Accès effectif : <b>'+level(r.data.effectiveLevel)+'</b></p>')
   info.insertAdjacentHTML('beforeend','<div class="small">Évaluation à la racine du partage. Aucun fichier écrit.</div>')
  }
  bindList(box,ids,()=>selected,choose,()=>test(false));choose(selected)
  el('[data-read]').onclick=()=>test(false);el('[data-write]').onclick=()=>test(true);el('[data-close]').onclick=()=>d.close()
 }
 d.recheck=draw;draw();d.showModal();d.querySelector('.box').focus()
}

$('launchNtfs').onclick=()=>{frame.showModal();sync(true)}
const theme=()=>frame.classList.toggle('dark',(document.documentElement.dataset.ctpTheme||'').includes('dark'))
const observer=new MutationObserver(theme)
observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-ctp-theme']});theme()
const unsubscribe=assembly.subscribe(()=>sync())
return ()=>{disposed=true;detachFrame();observer.disconnect();unsubscribe();for(const d of opened().reverse())d.close();frame.close()}
}

// Les références viennent du scénario CyberNet. Aucun test sur le login ou sur le rôle actuel.
export function protectedFor(identity){
 const state=identity?.scenario?.state, domain=state?.domain
 if(domain?.id!=='domain-1'||domain.dnsName!=='ad.cybernet.example'||
    !domain.controllerAssetIds?.includes('asset-11')||!domain.controllerAssetIds.includes('asset-12'))return []
 return [['asset-1','account-3'],['asset-7','account-4'],['asset-10','account-5']]
  .filter(([machineId,id])=>state.accounts?.some(a=>a.id===id&&a.kind==='local'&&a.ownerId===machineId))
  .map(([machineId,id])=>({machineId,type:'account',id}))
}

export function mountAssemblyIdentityAdmin(options){
 const {root,session,accountId,role,assembly,assetId,remote}=options
 if(!session||accountId)return mountOriginalAdmin(options)
 const doc=root.ownerDocument, stops=[]
 root.replaceChildren()
 function add(tag,parent=root){
  const node=doc.createElement(tag);parent.append(node);return node
 }
 function show(fn,params=options){
  const element=add('div')
  const dispose=fn(element.attachShadow({mode:'open'}),params)
  return ()=>{dispose();element.remove()}
 }
 const q=(type,args={})=>assembly.query({type:'identity.query',request:{type,...args}}).data
 if(!role||role==='ad-ds'||role==='identity')stops.push(show(mountDomainConsole))
 if(!role||role==='identity')stops.push(show(mountLocal))
 if(!role||role==='smb'){
  // La vue distante ne délègue jamais les droits d'une autre session.
  const label=add('label')
  label.textContent='Session cliente SMB '
  const select=add('select',label)
  select.name='smb-client-session'
  let selected='',stamp='',close=null
  function update(){
   const assets=assembly.query({type:'asset.list'}).assets||[]
   const accounts=q('account.list')?.items||[]
   const sessions=q('session.list')?.items||[]
   const enabled=!remote&&sessions.some(x=>x.id===session.id&&x.accountId===session.accountId&&x.active&&x.machineId===assetId)
    &&q('identity.administration',{machineId:assetId,accountId:session.accountId})?.allowed
   const choices=[]
   if(enabled)for(const x of sessions){
    if(!x.active||x.machineId===assetId)continue
    const machine=assets.find(a=>a.id===x.machineId)
    const account=accounts.find(a=>a.id===x.accountId)
    if(!machine||machine.poweredOn===false||machine.status!=='En service'||!account?.enabled||account.locked||account.kind!=='domain')continue
    if(q('identity.machine',{machineId:x.machineId})?.machine?.kind!=='computer')continue
    choices.push([x.id,machine.name+' · '+qualified(assembly,assetId,account)+' · Session '+(choices.length+1)])
   }
   label.hidden=!enabled
   const key=JSON.stringify(choices)
   if(key===stamp)return
   stamp=key
   select.replaceChildren(new Option(choices.length?'Choisir une session active':'Aucune session cliente disponible',''),
    ...choices.map(([id,text])=>new Option(text,id)))
   select.disabled=!choices.length
   select.value=choices.some(([id])=>id===selected)?selected:''
   if(!select.value)selected=''
  }
  selected=options.smbClientSessionId||''
  update()
  const mount=()=>show(mountNtfs,{...options,smbClientSessionId:selected||null})
  close=mount()
  select.onchange=()=>{selected=select.value;close();close=mount()}
  stops.push(assembly.subscribe(update),()=>close())
 }
 // Les règles de lecteurs et la délégation restent accessibles sans doubler les consoles.
 const extra=add('details')
 add('summary',extra).textContent=role==='smb'?'Lecteurs réseau':role?'Délégation administrative':'Délégation et lecteurs réseau'
 const extraView=mountOriginalAdmin({...options,root:add('div',extra),complements:true})
 stops.push(()=>extraView.destroy())
 return {destroy(){for(const stop of stops)stop();root.replaceChildren()}}
}
