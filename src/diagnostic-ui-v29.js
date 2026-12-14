/* Disposition validée V1.0.3 ; les bureaux et lanceurs sont ceux de R2D3. */
import {mountAssemblyRemoteAccess} from "./assembly-remote-access-ui-v1.js";
import {mountAssemblyDesktop} from "./assembly-desktop-ui-v1.js";
import {mountAssemblyWindowsNetwork} from "./assembly-windows-network-v1.js";
import {diagnosticAssembly,recordWindowsResult} from "./diagnostic-adapter-v29.js";
export function mountDiagnosticWorkspace({root,session,controller=null,mountTechnical=null,commandId,applicationsFor=()=>[],getContext,onError=()=>{},engines=globalThis}){
 const doc=root.ownerDocument,el=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 root.classList.add("diagnostic-v29");const layout=el("div"),left=el("section"),right=el("aside"),tabs=el("div"),panels=el("div"),diag=el("section"),chat=el("div"),notice=el("p");
 layout.className="diagnostic-workspace";left.className="diagnostic-technical";right.className="diagnostic-conversation";tabs.className="diagnostic-targets";tabs.setAttribute("role","group");tabs.setAttribute("aria-label","Équipements");panels.className="diagnostic-panels";diag.className="diagnostic-deduction";notice.setAttribute("role","status");
 const technical=el("div");left.append(tabs,panels,technical,diag,notice);
 if(controller||mountTechnical||session.observe().diagnostic)layout.append(left);
 else layout.classList.add("diagnostic-no-chat");
 if(session.source){layout.append(right);right.append(chat);}else layout.classList.add("diagnostic-no-chat");
 root.replaceChildren(layout);
 let selected=null,disposed=false;const views=new Map();
 function report(e){notice.textContent=e?.message??String(e);onError(e);}
 if(controller)session.bindRemote(controller);
 const nativeTechnical=mountTechnical?.({root:technical,session});
 function select(id){selected=id;for(const [key,p] of views){p.button.setAttribute("aria-pressed",String(key===selected));p.panel.classList.toggle("diagnostic-selected",key===selected);}}
 function renderRemote(rows){
  if(disposed)return;
  for(const row of rows){
   if(!views.has(row.assetId)){
    const panel=el("section"),button=el("button",row.name),host=el("div");button.type="button";button.onclick=()=>select(row.assetId);panel.className="diagnostic-target";panel.append(host);tabs.append(button);panels.append(panel);
    const p={panel,button,handle:null};views.set(row.assetId,p);
    p.handle=mountAssemblyRemoteAccess({root:host,controller,assetId:row.assetId,commandId,applications:applicationsFor(row.assetId),
     mountDesktop:args=>{
      const guarded=diagnosticAssembly({assembly:args.assembly,session,assetId:args.assetId,getContext,onError:report});
      const apps=args.applications.filter(a=>a.id!=="network-command");
      // Le point onResult sera raccordé dans le montage Windows natif
      // après réservation du fichier commun auprès du coordinateur.
      apps.push({id:"network-command",label:"Invite de commandes",icon:"command",mount:app=>mountAssemblyWindowsNetwork({...app,onResult:event=>recordWindowsResult({session,assetId:args.assetId,...event,context:getContext(),revision:session.getRevision(),onError:report})})});
      return mountAssemblyDesktop({...args,assembly:guarded,applications:apps});
     }});
   }
   views.get(row.assetId).panel.classList.toggle("diagnostic-connected",row.state==="connected");
  }
  if(!selected&&rows.length)selected=rows[0].assetId;select(selected);
 }
 const unRemote=controller?.subscribe(renderRemote)??(()=>{});
 const chatUI=session.source?engines.ChatCoreUI.mount(chat,session.chatScenario,{source:session.source}):null;
 const unSession=session.subscribe(s=>{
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
