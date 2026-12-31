import {scanInterfaces,createIpScan} from "./ip-scanner-v1.js";
export function mountAssemblyIpScanner({root,assembly,assetId,commandId,openWeb}){
 const d=root.ownerDocument,el=(tag,text)=>{const n=d.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const label=(title,n)=>{const l=el("label",title+" ");l.append(n);return l;};
 const iface=el("select"),range=el("input"),start=el("button","Analyser"),stop=el("button","Arrêter"),status=el("p"),progress=el("progress"),table=el("table"),body=el("tbody");
 iface.name="scan-interface";range.name="scan-range";range.placeholder="192.168.1.1-254";start.type=stop.type="button";stop.disabled=true;
 status.setAttribute("role","status");progress.max=100;progress.value=0;progress.setAttribute("aria-label","Progression de l'analyse");
 const head=el("thead"),tr=el("tr");for(const name of ["Statut","Nom","IP","Fabricant","Adresse MAC"]){const th=el("th",name);th.scope="col";tr.append(th);}head.append(tr);table.append(head,body);table.style.width="100%";
 // Présentation historique du TP D3-03 (branche C2 D3-0-3).
 // Seuls le visuel et le pictogramme sont repris : aucune ligne de résultat prédéfinie.
 const surface=el("div"),toolbar=el("div"),controls=el("div"),tab=el("div"),wrap=el("div"),footer=el("div");
 surface.className="d303-scanner";toolbar.className="d303-toolbar";controls.className="d303-range";tab.className="d303-tab";wrap.className="d303-table-wrap";footer.className="d303-status";
 start.textContent="▶ Analyser";start.setAttribute("aria-label","Analyser");stop.textContent="■ Arrêter";stop.setAttribute("aria-label","Arrêter");range.setAttribute("aria-label","Plage réseau");range.spellcheck=false;range.autocomplete="off";
 toolbar.append(start,stop);controls.append(label("Interface",iface),label("Plage IPv4",range));tab.textContent="Liste des résultats";
 wrap.append(table);footer.append(progress,status);surface.append(toolbar,controls,tab,wrap,footer);root.replaceChildren(surface);
 let timer=null,run=0,disposed=false,scan=null,ownCommand=null;
 function empty(){const row=el("tr"),td=el("td","Clique sur Analyser pour rechercher les appareils du réseau.");td.colSpan=5;td.className="d303-empty";row.append(td);body.replaceChildren(row);}
 empty();
 function refreshInterfaces(){
  const previous=iface.value,ports=scanInterfaces(assembly,assetId),asset=assembly.query({type:"asset.get",targetId:assetId}).asset;
  iface.replaceChildren(...ports.map(p=>{const o=el("option",(asset?.ports.find(q=>q.id===p.portId)?.name??p.portId)+" · "+p.address);o.value=p.portId;return o;}));
  if(ports.some(p=>p.portId===previous))iface.value=previous;
  start.disabled=!ports.length||timer!==null;iface.disabled=range.disabled=timer!==null;
 }
 function defaultRange(){const p=scanInterfaces(assembly,assetId).find(p=>p.portId===iface.value);range.value=p?p.address+"/"+p.prefix:"";}
 function cancel(message){run++;scan?.cancel();scan=null;if(timer!==null)clearTimeout(timer);timer=null;stop.disabled=true;start.textContent="▶ Analyser";refreshInterfaces();if(message)status.textContent=message;}
 iface.onchange=()=>{cancel("Interface modifiée.");defaultRange();};
 start.onclick=()=>{
  cancel();body.replaceChildren();progress.value=0;
  if(typeof commandId!=="function"){status.textContent="Identifiant de commande indisponible.";return;}
  const r=createIpScan({assembly,assetId,portId:iface.value,range:range.value,commandId:()=>{ownCommand=commandId();return ownCommand;}});if(!r.success){status.textContent=r.message;return;}
  scan=r;
  const token=run;let i=0,refused=0;start.disabled=true;stop.disabled=false;iface.disabled=range.disabled=true;start.textContent="Analyse en cours…";status.textContent="Analyse en cours...";
  const step=()=>{
   if(disposed||token!==run)return;
   if(assembly.getSnapshot().revision!==r.revision){cancel("Le parc a changé. Relancez l’analyse.");return;}
   const result=r.step();ownCommand=null;
   if(disposed||token!==run)return;
   if(result.stale){cancel("Le parc a changé. Relancez l’analyse.");return;}
   if(!result.done){
    if(result.learning&&result.learning.status!=="applied")refused++;
    if(result.row){const row=result.row,tr=el("tr");const indicator=el("td");const mark=el("span","▣");mark.className="d303-online";mark.setAttribute("aria-hidden","true");indicator.append(mark,d.createTextNode(" "+row.status));tr.append(indicator);for(const v of [row.name,row.ip,row.manufacturer,row.mac])tr.append(el("td",v??""));if(openWeb){
      const cell=tr.children[2],link=el("button",row.ip),source=iface.value;
      link.type="button";link.style.cssText="font:inherit;background:none;border:0;padding:0;color:inherit;text-decoration:underline;cursor:pointer";
      link.onclick=()=>openWeb(row.ip,source);cell.replaceChildren(link);
     }
     body.append(tr);i++;}
    progress.value=Math.min(99,Math.round(result.processed/Math.max(1,r.total)*100));status.textContent=i+" interface(s) détectée(s)";timer=setTimeout(step,180);
   }else{timer=null;scan=null;progress.value=100;stop.disabled=true;start.textContent="▶ Analyser";refreshInterfaces();status.textContent="Analyse terminée : "+i+" interface(s) détectée(s) sur "+r.range.count+" adresses."+(refused?" Apprentissage ARP non confirmé : "+refused+".":"");}
  };timer=setTimeout(step,180);
 };
 stop.onclick=()=>cancel("Analyse arrêtée.");
 refreshInterfaces();defaultRange();status.textContent="Prêt pour analyse.";
 const unsubscribe=assembly.subscribe(event=>{if(ownCommand!==null&&event?.commandId===ownCommand)return;if(timer!==null)cancel("Le parc a changé. Relancez l’analyse.");else refreshInterfaces();});
 return {destroy(){disposed=true;cancel();unsubscribe();root.replaceChildren();}};
}
