import {assertRefus} from "./assert-refus-v29.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {agency,directory} from "./agency-v27.mjs";

test("S02 : ACL racine initiale explicite, pas d'élévation du droit d'écriture sur un enfant",()=>{
 const h=agency(),{bank,srv,dispatch,send}=h;
 const {serverAdmin,lea,dl}=directory(h);
 const root=serverAdmin("folder.create",{machineId:srv.id,parentId:null,name:"Racine-S02"}).folder;
 const state=bank.exportState().assembly.modules.identity;
 const creator=state.accounts.find(a=>a.ownerId===srv.id);
 assert.deepEqual(root.acl,[{principalId:creator.id,level:"admin",inheritable:true}]);
 const share=serverAdmin("share.create",{machineId:srv.id,folderId:root.id,name:"S02"}).share;
 serverAdmin("ntfs.setPermission",{folderId:root.id,principalId:dl,level:"write",inheritable:true});
 serverAdmin("share.setPermission",{shareId:share.id,principalId:dl,level:"write"});
 const session=send("identity.command","identity",{request:{type:"session.open",params:{machineId:srv.id,accountId:lea,credentialRevision:0}}}).data.session;
 const asLea=(type,params)=>dispatch("identity.command","identity",{request:{type,params,actorSessionId:session.id}});
 const child=asLea("folder.create",{machineId:srv.id,parentId:root.id,name:"Enfant"});
 assert.equal(child.status,"applied",JSON.stringify(child));assert.equal(child.result.success,true);
 assert.deepEqual(child.result.data.folder.acl,[]);
 const before=bank.exportState();
 const denied=asLea("ntfs.setPermission",{folderId:child.result.data.folder.id,principalId:lea,level:"admin",inheritable:true});
 assert.equal(denied.status,"rejected",JSON.stringify(denied));
 assert.equal(denied.code,"ntfs_insufficient_permission");
 assertRefus(before,bank.exportState(),"identity.command");
});
