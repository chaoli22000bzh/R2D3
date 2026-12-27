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
