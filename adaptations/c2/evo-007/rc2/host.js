import {createConvergence} from './src/functional-host-v26.js';
import * as identityModule from './vendor/identity-access-v1/identity-access-core.js';
import {prepareGeneralPark,demoContext,resolveSmbCredential} from './recette-convergence-generale-v27/scenario.js';
import {mountAssemblyDesktop} from './src/assembly-desktop-ui-v1.js';
import {mountAssemblyIdentityAdmin,protectedFor} from './src/assembly-identity-admin-ui-v1.js';
import {mountAssemblyIdentitySession} from './src/assembly-identity-session-ui-v1.js';
import {resetWindowContext} from './src/assembly-identity-session-ui-v1.js';
const identityTemplate=await (await fetch('./vendor/identity-access-v1/cybernet.json')).json()
let serial=0; const commandId=()=> 'local-'+(++serial);
const {native,scenario,initialAssembly}=prepareGeneralPark({mode:'reference',identityModule,identityTemplate,commandId,storageV29:true})
const bank=createConvergence({scenario,identityModule,resolveSmbCredential,initialAssembly,authoring:true,storageV29:true,scope:{studentId:'test',tpId:'rc2'},clock:()=>new Date().toISOString(),getContext:()=>({actorId:'user-4',provenance:'student',identitySessionId:null}),...demoContext({native,initialAssembly,d3:{prioritySort:true,allowImpossible:true}})});
const assembly=bank.assembly,assetId=scenario.identity.servers['SRV-FICHIERS'],pc='asset-1'
function act(type,params,actorSessionId){
 const r=assembly.dispatch({commandVersion:1,id:commandId(),type:'identity.command',targetId:'identity',params:{request:{type,params,actorSessionId}},expectedRevision:assembly.getSnapshot().revision})
 if(!r.result?.success)throw Error(JSON.stringify(r));return r.result.data
}
const open=(machineId,accountId)=>act('session.open',{accountId,machineId,credentialRevision:0}).session
const primary=open(pc,'account-1');open(pc,'account-2');act('account.create',{kind:'local',ownerId:pc,login:'julie',displayName:'Julie locale'},primary.id)
const session=open(assetId,'account-1')
const options={assembly,assetId,commandId,session}
const admin=mountAssemblyIdentityAdmin({...options,root:document.querySelector('#launchers'),protectedLocalObjects:protectedFor(scenario.identity)})
const desktop=mountAssemblyDesktop({...options,root:document.querySelector('#desk'),identityEnabled:true,fixedSessionId:session.id})
const panel=mountAssemblyIdentitySession({...options,assetId:pc,root:document.querySelector('#login')})
window.test={bank,assembly,open,pc,assetId,session,reset:()=>resetWindowContext(assembly),state:()=>JSON.stringify(bank.exportState())}
