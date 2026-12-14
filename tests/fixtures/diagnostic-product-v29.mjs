/* Fixture Node/Chromium du produit général. Aucun TP de production. */
import {readFileSync} from "node:fs";
import vm from "node:vm";
import {createRemoteBank,teamviewer} from "../../recette-acces-distant-v27/scenario.js";
import {createFunctionalHost} from "../../src/functional-host-v26.js";
import {exportAutonomousPark} from "../../src/general-park-v28.js";
import * as identityModule from "../../vendor/identity-access-v1/identity-access-core.js";
export const scope={studentId:"autonome",tpId:"diagnostic-v29-produit"};
export const key={scenarioId:"diagnostic-v29-produit",scenarioVersion:"1",ticketId:"T1"};
export const independent={scenarioId:"relation-client-v29",scenarioVersion:"1",ticketId:null};
export const initialUsers={format:"r2d3-users",version:1,nextId:3,services:[],users:[
 {id:"user-1",firstName:"Camille",lastName:"Martin",active:true,supportLevel:1,serviceIds:[],assetIds:[],accountRefs:[]},
 {id:"user-2",firstName:"Noa",lastName:"Leroy",active:true,supportLevel:2,serviceIds:[],assetIds:[],accountRefs:[]}
]};
export function engines(){
 const context={console};context.window=context;context.globalThis=context;vm.createContext(context);
 for(const p of ["chatcore.js","diagcore.js"])vm.runInContext(readFileSync(new URL("../../vendor/diagnostic-v29/"+p,import.meta.url),"utf8"),context);
 return context;
}
export function createProductFixture(options={}){
 const template=JSON.parse(readFileSync(new URL("../../vendor/identity-access-v1/cybernet.json",import.meta.url),"utf8"));
 const native=createRemoteBank(template);
 const {pc,srv,source,targets}=native,cable=native.cableFor(pc.assetId),initialAssembly=native.assembly.exportState();
 const reachable={type:"network.transportReachability",sourceId:pc.assetId,sourcePortId:pc.portId,targetId:srv.assetId,targetPortId:srv.portId};
 const scenario={...native.scenario,diagnosticDefinitions:[
  {id:independent.scenarioId,version:independent.scenarioVersion,ticketId:null,label:"Relation client",
   chat:{clientName:"Client",greeting:"Bonjour.",messages:[{id:"hello",text:"Bonjour, comment puis-je vous aider ?",answer:"Merci de votre aide."}]}},
  {id:key.scenarioId,version:key.scenarioVersion,ticketId:key.ticketId,label:"Diagnostic réseau",
   chat:{clientName:"Sophie",greeting:"J’ai un problème de réseau.",typingSpeed:"fast",
    messages:[{id:"access",text:"Puis-je prendre la main ?",answer:"Oui. Identifiant "+teamviewer.partnerId+", code fictif "+teamviewer.password+".",once:false},
     {id:"check",text:"Le réseau fonctionne-t-il ?",answer:"Je ne peux pas le confirmer.",fact:"confirmed",answers:{true:"Oui, il fonctionne à nouveau.",false:"Je ne peux pas le confirmer."},once:false}]},
   diagnostic:{groups:[{title:"PC01",checks:[{id:"ip",label:"Lire IPv4"},{id:"ping",label:"Tester le réseau"},{id:"transport",label:"Vérifier la liaison"}]}],
    minimumChecks:1,hypotheses:[{label:"Liaison indisponible",correct:true},{label:"Défaut d’impression",correct:false}],interventions:[{id:"link",label:"Rétablir la liaison"}]},
   access:{source,targets,authorizations:[{messageId:"access",assetId:pc.assetId,allowed:true}]},
   evidence:[
    {id:"ip",kind:"verification",source:"windows.command",assetId:pc.assetId,match:{command:"ipconfig /all"}},
    {id:"ping",kind:"verification",source:"windows.command",assetId:pc.assetId,match:{command:"ping 192.168.10.22"}},
    {id:"transport",kind:"verification",source:"query",assetId:pc.assetId,match:reachable,pass:{path:["success"],equals:true},observationPath:["success"]},
    {id:"link",kind:"intervention",source:"dispatch",assetId:pc.assetId,match:{type:"cable.attach",targetId:cable.id}}
   ],
   facts:[{name:"reachable",query:reachable,path:["success"],equals:true},{name:"confirmed",evidenceId:"ping"}],
   closure:{requireVerifications:["ping"],facts:{reachable:true}}
  }
 ]};
 native.destroy();
 const context={actorId:"system-admin",provenance:"student",step:"diagnostic"};
 const config={scenario:options.scenarioTransform?options.scenarioTransform(scenario):scenario,initialAssembly,scope,authoring:true,identityModule,resolveSmbCredential:()=>null,
  getContext:()=>({...context}),clock:()=>"2026-12-14T18:00:00Z",can:()=>true,initialUsers,
  d3:{systemActors:[{id:"system-admin",label:"Administration"}]},diagnosticOptions:{engines:engines()},...options};
 const bank=createFunctionalHost(config);
 const ticket=bank.tickets.command("create",{title:"Incident diagnostic V29",asset:pc.assetId,assignee:"user-1"});
 if(ticket.id!==key.ticketId)throw Error("Identifiant de fixture inattendu.");
 return {bank,context,scenario:config.scenario,config,pc,srv,cable,targets,source,ticket,
  setActor(id){context.actorId=id;bank.diagnostic.refreshContext();},
  start(){context.actorId="user-1";bank.tickets.command("start",{ticketId:ticket.id});},
  exportPark(){return exportAutonomousPark(bank,config.scenario);},
  destroy(){bank.diagnostic.destroy();}
 };
}
