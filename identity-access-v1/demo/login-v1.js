import referenceScenario from "./cybernet-scenario.js";
// Convention de nommage du banc de connexion, sans modifier le scénario de référence des autres recettes.
const scenario=JSON.parse(JSON.stringify(referenceScenario));
const julie=scenario.state.accounts.find(a=>a.id==="account-2"&&a.kind==="domain");
if(!julie)throw Error("Compte de recette de Julie Martin introuvable.");
julie.login="jmartin";
import {createIdentityAccessEngine} from "../src/identity-access-core.js";
import {mountIdentityLogin} from "../src/identity-login-ui-v1.js?v=1.0.1";
const el=id=>document.getElementById(id);
const names={"asset-pc01":"PC01","asset-pc02":"PC02","asset-files":"SRV-FICHIERS","asset-dc01":"DC01","asset-dc02":"DC02"};
const host={getMachine(id){return names[id]?{status:"ok",machine:{id,kind:id.includes("pc")?"computer":"server"}}:{status:"not_found"};},getServiceStatus(id,service){return {status:service==="ad-ds"&&((id==="asset-dc01"&&!el("dc1").checked)||(id==="asset-dc02"&&!el("dc2").checked))?"unavailable":"available"};},getReachability(){return {status:"reachable"};},getSimulationTime(){return {status:"ok",value:0};}};
const engine=createIdentityAccessEngine({scenario,host});
const secrets={"account-2":"julie123","account-3":"pc123","account-5":"srv123"};
let ui,sessionId=null;
function mount(){
 ui?.destroy();
 const machineId=el("machine").value;
 ui=mountIdentityLogin({root:el("login"),idleMs:el("idle").checked?15000:0,authenticate({login,password}){
  const parts=login.split("\\");if(parts.length>2)return {success:false};
  const user=parts.at(-1).toLowerCase(),scope=parts.length===2?parts[0].toLowerCase():null;
  const domain=engine.getSnapshot().domain.shortName;
  const candidates=engine.query({type:"account.list"}).data.items.filter(a=>a.login.toLowerCase()===user&&(scope?scope===(a.kind==="domain"?domain:names[a.ownerId]).toLowerCase():a.kind==="domain"||a.ownerId===machineId));
  if(candidates.length!==1)return {success:false};
  const a=candidates[0];if(secrets[a.id]!==password)return {success:false};
  const r=engine.command({type:"session.open",params:{machineId,accountId:a.id,credentialRevision:0}});if(!r.success)return r;
  sessionId=r.data.session.id;return {success:true,identity:{accountId:a.id,label:(a.kind==="domain"?domain:names[a.ownerId])+"\\"+a.login}};
 },disconnect(){const id=sessionId;sessionId=null;return engine.command({type:"session.close",actorSessionId:id,params:{sessionId:id}});},onChange(s){el("session").textContent=s.identity?"Session active : "+s.identity.label:"Aucune session ouverte par le formulaire.";}});
}
el("machine").addEventListener("change",mount);el("idle").addEventListener("change",mount);mount();
