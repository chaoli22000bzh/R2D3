/* Disposition validée V1.0.3 ; les bureaux et lanceurs sont ceux de R2D3. */
import {mountAssemblyRemoteAccess} from "./assembly-remote-access-ui-v1.js";
import {mountAssemblyDesktop} from "./assembly-desktop-ui-v1.js";
import {mountAssemblyWindowsNetwork} from "./assembly-windows-network-v1.js";
import {diagnosticAssembly,recordWindowsResult} from "./diagnostic-adapter-v29.js";
export function mountDiagnosticWorkspace({root,session,controller=null,mountTechnical=null,commandId,applicationsFor=()=>[],getContext,onError=()=>{},engines=globalThis,manualAuthorization=[],queryControls=[],canObserve=()=>false,mountLocalTechnical=null,labelForAsset=id=>id,labelForActor=id=>id}){
 const doc=root.ownerDocument,el=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 root.classList.add("diagnostic-v29");const layout=el("div"),left=el("section"),right=el("aside"),tabs=el("div"),panels=el("div"),diag=el("section"),chat=el("div"),notice=el("p");
 layout.className="diagnostic-workspace";left.className="diagnostic-technical";right.className="diagnostic-conversation";tabs.className="diagnostic-targets";tabs.setAttribute("role","group");tabs.setAttribute("aria-label","Équipements");panels.className="diagnostic-panels";diag.className="diagnostic-deduction";notice.setAttribute("role","status");
 const technical=el("div"),history=el("details"),historyBody=el("div");history.className="diagnostic-technical-history";
 history.append(el("summary","Historique technique"),historyBody);history.hidden=true;
 left.append(tabs,panels,technical,diag,history,notice);
 if(controller||mountTechnical||session.observe().diagnostic)layout.append(left);
 else layout.classList.add("diagnostic-no-chat");
 if(session.source){layout.append(right);right.append(chat);}else layout.classList.add("diagnostic-no-chat");
 root.replaceChildren(layout);
 let selected=null,disposed=false;const views=new Map();
 function report(e){notice.textContent=e?.message??String(e);onError(e);}
 if(controller)session.bindRemote(controller);
 function mountControls(host,assetId,scoped){
  const controls=queryControls.filter(c=>c.assetId===assetId);
  if(!controls.length)return;
  const section=el("section"),feedback=el("p");feedback.setAttribute("role","status");section.append(el("h3","Contrôles"));
  for(const control of controls){
   const b=el("button",control.label);b.type="button";b.onclick=()=>{
    const operationId=session.nextOperationId(),spec={source:"diagnostic.query",action:control.query.type,targetId:assetId,operationId,request:control.query};
    if(!canObserve(assetId)){session.traceOperation?.(spec,()=>({status:"rejected",code:"diagnostic_scope"}));feedback.textContent="Contrôle non autorisé.";return;}
    const actor=getContext();
    try{
     const result=session.traceOperation?session.traceOperation(spec,()=>scoped.query(control.query)):scoped.query(control.query);
     Promise.resolve(session.recordNative({operationId,assetId,kind:"query",request:control.query,result,actor:{actorId:actor.actorId,provenance:actor.provenance}})).catch(report);
     const entry=session.observe().observations.find(o=>o.operationId===operationId);
     const observation=entry?.result.observation;
     feedback.textContent=typeof observation==="string"?observation:observation?.text??(observation==null?result.message??result.code??"Contrôle effectué.":JSON.stringify(observation));
    }catch(error){report(error);}
   };section.append(b);
  }section.append(feedback);host.append(section);
 }

 const nativeTechnical=mountTechnical?.({root:technical,session,mountControls});
 function select(id){selected=id;for(const [key,p] of views){p.button.setAttribute("aria-pressed",String(key===selected));p.panel.classList.toggle("diagnostic-selected",key===selected);}}
 function renderRemote(rows){
  if(disposed)return;
  for(const row of rows){
   if(!views.has(row.assetId)){
    const panel=el("section"),button=el("button",row.name),host=el("div");button.type="button";button.onclick=()=>select(row.assetId);panel.className="diagnostic-target";panel.append(host);tabs.append(button);panels.append(panel);
    const p={panel,button,handle:null,manual:null};views.set(row.assetId,p);
    if(manualAuthorization.includes(row.assetId)){
     const label=el("label","Autorisation donnée par l’utilisateur fictif "),check=el("input");check.type="checkbox";
     check.onchange=()=>{const result=controller.setTeamViewerAuthorization(row.assetId,check.checked);if(result.status!=="ok"){check.checked=false;notice.textContent=result.message??result.code;}};
     label.prepend(check);panel.prepend(label);p.manual=check;
    }
    p.handle=mountAssemblyRemoteAccess({root:host,controller,assetId:row.assetId,commandId,applications:applicationsFor(row.assetId),
     mountDesktop:args=>{
      const guarded=diagnosticAssembly({assembly:args.assembly,session,assetId:args.assetId,getContext,onError:report});
      const apps=args.applications.filter(a=>a.id!=="network-command");
      apps.push({id:"network-command",label:"Invite de commandes",icon:"command",mount:app=>mountAssemblyWindowsNetwork({...app,onResult:event=>recordWindowsResult({session,assetId:args.assetId,...event,context:getContext(),revision:session.getRevision(),onError:report})})});
      const desktopHost=el("div"),extras=el("div");args.root.replaceChildren(desktopHost,extras);
      const desktop=mountAssemblyDesktop({...args,root:desktopHost,assembly:guarded,applications:apps});
      mountControls(extras,args.assetId,guarded);
      const local=!args.remote?mountLocalTechnical?.({root:extras,assembly:guarded,assetId:args.assetId}):null;
      return {destroy(){local?.destroy?.();desktop.destroy();args.root.replaceChildren();}};

     }});
   }
   const p=views.get(row.assetId);p.panel.classList.toggle("diagnostic-connected",row.state==="connected");if(p.manual)p.manual.checked=row.authorized;
  }
  if(!selected&&rows.length)selected=rows[0].assetId;select(selected);
 }
 const unRemote=controller?.subscribe(renderRemote)??(()=>{});
 const chatUI=session.source?engines.ChatCoreUI.mount(chat,session.chatScenario,{source:session.source}):null;
 let historyKey="";
 const unSession=session.subscribe(s=>{
  const historyVersion=JSON.stringify(s.observations);
  if(historyVersion!==historyKey){
   historyKey=historyVersion;history.hidden=s.observations.length===0;historyBody.replaceChildren();
   for(const entry of s.observations){
    const row=el("section"),title=el("strong",labelForAsset(entry.assetId)+" · "+(entry.kind==="verification"?"Contrôle":"Intervention")),author=el("small",labelForActor(entry.actorId)+(entry.provenance==="simulated"?" (simulé)":""));
    row.append(title,author);
    const value=entry.result.observation,output=typeof value==="string"?value:value?.text??(value===undefined?"":typeof value==="boolean"?(value?"Oui":"Non"):JSON.stringify(value));
    if(output)row.append(el("pre",output));
    historyBody.append(row);
   }
  }
  diag.replaceChildren();if(!s.diagnostic){diag.hidden=true;return;}diag.hidden=false;
  const d=s.diagnostic,title=el("h3","Démarche de diagnostic"),phase=el("p",d.phase==="finished"?"Terminé":d.phase==="work"?"Intervention / vérification":d.phase==="hypotheses"?"Hypothèse":"Contrôles");diag.append(title,phase);
  for(const item of d.choices.filter(x=>["hypotheses","hypothesis","close"].includes(x.kind)||x.id==="back-checks")){
   const b=el("button",item.label);b.type="button";b.disabled=item.disabled||s.pending;b.onclick=()=>Promise.resolve(session.choose(item.id)).catch(report);diag.append(b);
  }
  const last=[...d.history].reverse().find(x=>x.kind==="hypothesis"||x.kind==="close");
  const msg=d.phase==="finished"?d.title:last?(typeof last.observation==="string"?last.observation:""):d.hint||"Effectue les contrôles depuis les équipements.";
  const feedback=el("p",msg);feedback.setAttribute("role","status");diag.append(feedback);
 });
 return {destroy(){if(disposed)return;disposed=true;unSession();unRemote();chatUI?.destroy();nativeTechnical?.destroy?.();for(const p of views.values())p.handle?.destroy();root.replaceChildren();root.classList.remove("diagnostic-v29");}};
}
