import {createRemoteBank,teamviewer} from "./scenario.js";
import {mountAssemblyRemoteAccess} from "../src/assembly-remote-access-ui-v1.js";
import {mountAssemblyIdentityAdmin} from "../src/assembly-identity-admin-ui-v1.js";
const $=id=>document.getElementById(id);
let bank,views=[],saved=null,template,unControls;
const report=r=>{$("result").textContent=r.status==="rejected"?r.code:"Action appliquée.";};
function mount(state){
 unControls?.();for(const v of views)v.destroy();bank?.destroy();
 bank=createRemoteBank(template,state);
 const {pc,srv,controller,commandId,assembly}=bank;
 const applications=[{id:"identity-admin",label:"Administration des identités",icon:"settings",mount:mountAssemblyIdentityAdmin}];
 views=[$("pc"),$("srv")].map((root,i)=>mountAssemblyRemoteAccess({root,controller,assetId:[pc,srv][i].assetId,commandId,applications}));
 const pcCable=bank.cableFor(pc.assetId),end=pcCable.ends.findIndex(e=>e?.portId===pc.portId);
 if(end<0)throw Error("Câble initial PC01 manquant");
 $("authorize").checked=false;
 $("authorize").onchange=()=>report(controller.setTeamViewerAuthorization(pc.assetId,$("authorize").checked));
 $("cut").onclick=()=>report(controller.userIntervention(pc.assetId,"cable.detach",pcCable.id,{end}));
 $("join").onclick=()=>report(controller.userIntervention(pc.assetId,"cable.attach",pcCable.id,{end,portId:pc.portId}));
 $("off").onclick=()=>report(controller.userIntervention(pc.assetId,"asset.power.set",pc.assetId,{poweredOn:false}));
 $("on").onclick=()=>report(controller.userIntervention(pc.assetId,"asset.power.set",pc.assetId,{poweredOn:true}));
 const local=(type,params)=>{const a=controller.scopedAssembly(pc.assetId);report(a?a.dispatch({commandVersion:1,id:commandId(),type,targetId:pcCable.id,params}):{status:"rejected",code:"access_unavailable"});};
 $("local-cut").onclick=()=>local("cable.detach",{end});$("local-join").onclick=()=>local("cable.attach",{end,portId:pc.portId});
 unControls=controller.subscribe(rows=>{const p=rows.find(x=>x.assetId===pc.assetId);$("local-cut").disabled=$("local-join").disabled=p.mode!=="local"||p.state!=="connected";});
 $("save").onclick=()=>{saved=assembly.exportState();$("restore").disabled=false;$("result").textContent="État assemblé capturé en mémoire.";};
 $("restore").onclick=()=>{if(saved){mount(saved);$("result").textContent="État restauré. Les accès doivent être réouverts."; }};
 $("reset").onclick=()=>{mount();$("result").textContent="Nouvelle recette.";};
 // Informations de recette exclusivement, jamais transmises au dialogue.
 $("tv-codes").textContent=teamviewer.partnerId+" / "+teamviewer.password;
 $("native-accounts").textContent=assembly.query({type:"identity.query",request:{type:"account.list"}}).data.items.filter(a=>[bank.technician,"account-5"].includes(a.id)).map(a=>a.login+" ("+a.kind+") : code fictif "+a.credentialRevision).join(" ; ");
 window.remoteBank=bank;
}
$("theme").onchange=()=>document.documentElement.dataset.ctpTheme=$("theme").value;
$("theme").value=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"pure";$("theme").onchange();
try{const r=await fetch(new URL("../vendor/identity-access-v1/cybernet.json",import.meta.url));if(!r.ok)throw Error("Scénario Identity introuvable");template=await r.json();mount();$("startup").hidden=true;}
catch(e){$("startup").textContent="Démarrage impossible : "+e.message;throw e;}
