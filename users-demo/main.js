import {createUsers} from "../src/users-core-v1.js";
import {createUsersAdapters} from "../src/users-adapters-v1.js";
import {mountUsers} from "../src/users-ui-v1.js";
import {createAssetRegistry} from "../src/asset-profiles.js";
import {createIdentityAccessEngine} from "../vendor/identity-access-v1/identity-access-core.js";
const registry=createAssetRegistry();
const scenario=await fetch("../vendor/identity-access-v1/cybernet.json").then(r=>{if(!r.ok)throw Error("Scénario indisponible");return r.json()});
const names=["PC01","PC02","SRV-FICHIERS","DC01","DC02"],ids=["asset-pc01","asset-pc02","asset-files","asset-dc01","asset-dc02"];
const profile=registry.createProfile("Ordinateur").profile;
const machines=new Map();
for(let i=0;i<names.length;i++){const a=registry.createAsset(profile.id,{name:names[i]}).asset;machines.set(a.id,{id:a.id,kind:i<2?"computer":"server",name:names[i]});scenario.state=JSON.parse(JSON.stringify(scenario.state).replaceAll(JSON.stringify(ids[i]),JSON.stringify(a.id)))}
const host={getMachine:id=>machines.has(id)?{status:"ok",machine:machines.get(id)}:{status:"not_found"},getServiceStatus:()=>({status:"unknown"}),getReachability:()=>({status:"unknown"}),getSimulationTime:()=>({status:"ok",value:0})};
const identity=createIdentityAccessEngine({scenario,host});
const adapters=createUsersAdapters({registry,identity,openAgdlp:r=>{
 const result=identity.query({type:"identity.groups",accountId:r.id,machineId:machines.has(r.context)?r.context:machines.keys().next().value});
 const groupIds=result.data?.groupIds??[],groups=identity.query({type:"group.list"}).data?.items??[];
 const folders=identity.query({type:"folder.list"}).data?.items??[];
 const permissions=folders.map(f=>{const p=identity.query({type:"ntfs.effectivePermission",accountId:r.id,folderId:f.id});return (f.path??f.name??f.id)+" : "+(p.data?.level??"indisponible")});
 document.querySelector("#permissions").textContent="Consultation Identity Access (groupes sur le poste de référence et droits NTFS calculés par le Core) :\n"+(groups.filter(g=>groupIds.includes(g.id)).map(g=>g.name).join(", ")||"Aucun groupe retourné")+"\n"+permissions.join("\n");
}});
const seed=createUsers({adapters}),s=seed.addService("Comptabilité"),t=seed.addService("Support");
const accounts=adapters.listAccounts(),assets=adapters.listAssets();
seed.addUser({firstName:"Julie",lastName:"Martin",serviceIds:[s.id],assetIds:[assets[0].id],accountRefs:accounts.filter(a=>a.login==="julie")});
seed.addUser({firstName:"Alex",lastName:"Bernard",serviceIds:[s.id,t.id],assetIds:[assets[0].id,assets[1].id]});
const engine=createUsers({adapters,initialState:seed.exportState()}),ui=mountUsers({root:document.querySelector("#users"),engine});
const status=document.querySelector("#status");
document.querySelector("#export").onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(engine.exportState(),null,2)],{type:"application/json"})),a=document.createElement("a");a.href=url;a.download="users-tp.json";a.click();URL.revokeObjectURL(url)};
document.querySelector("#restore").onchange=async e=>{try{if(!e.target.files[0])return;engine.restore(JSON.parse(await e.target.files[0].text()));ui.refresh();status.textContent="Population restaurée."}catch(err){status.textContent="Restauration refusée : "+err.message}finally{e.target.value=""}};
document.querySelector("#reset").onclick=()=>{if(confirm("Réinitialiser la population initiale du TP ?")){engine.reset();ui.refresh();status.textContent="Population réinitialisée."}};
