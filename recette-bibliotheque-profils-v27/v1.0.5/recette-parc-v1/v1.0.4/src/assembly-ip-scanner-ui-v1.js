import {scanInterfaces,scanNetwork,ipv4Text,parseScanRange} from "./ip-scanner-v1.js";
export function mountAssemblyIpScanner({root,assembly,assetId}){
 const d=root.ownerDocument,el=(tag,text)=>{const n=d.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const label=(title,n)=>{const l=el("label",title+" ");l.append(n);return l;};
 const iface=el("select"),range=el("input"),start=el("button","Analyser"),stop=el("button","Arrêter"),status=el("p"),progress=el("progress"),table=el("table"),body=el("tbody");
 iface.name="scan-interface";range.name="scan-range";range.placeholder="192.168.1.1-254";start.type=stop.type="button";stop.disabled=true;
 status.setAttribute("role","status");progress.max=100;progress.value=0;progress.setAttribute("aria-label","Progression de l'analyse");
 const head=el("thead"),tr=el("tr");for(const name of ["Statut","Nom","IP","Fabricant","Adresse MAC"]){const th=el("th",name);th.scope="col";tr.append(th);}head.append(tr);table.append(head,body);table.style.width="100%";
 const wrap=el("div");wrap.style.overflowX="auto";wrap.append(table);
 root.replaceChildren(el("h3","Scanner IP"),label("Interface",iface),label("Plage IPv4",range),start,stop,progress,status,wrap);
 let timer=null,run=0,disposed=false;
 function refreshInterfaces(){
  const previous=iface.value,ports=scanInterfaces(assembly,assetId),asset=assembly.query({type:"asset.get",targetId:assetId}).asset;
  iface.replaceChildren(...ports.map(p=>{const o=el("option",(asset?.ports.find(q=>q.id===p.portId)?.name??p.portId)+" · "+p.address);o.value=p.portId;return o;}));
  if(ports.some(p=>p.portId===previous))iface.value=previous;
  start.disabled=!ports.length||timer!==null;
 }
 function defaultRange(){const p=scanInterfaces(assembly,assetId).find(p=>p.portId===iface.value);range.value=p?p.address+"/"+p.prefix:"";}
 function cancel(message){run++;if(timer!==null)clearTimeout(timer);timer=null;stop.disabled=true;refreshInterfaces();if(message)status.textContent=message;}
 iface.onchange=()=>{cancel("Interface modifiée.");defaultRange();};
 start.onclick=()=>{
  cancel();body.replaceChildren();progress.value=0;
  const r=scanNetwork({assembly,assetId,portId:iface.value,range:range.value});if(!r.success){status.textContent=r.message;return;}
  const token=run;let i=0;start.disabled=true;stop.disabled=false;status.textContent="Analyse en cours...";
  const step=()=>{
   if(disposed||token!==run)return;
   if(assembly.getSnapshot().revision!==r.revision){cancel("Le parc a changé. Relancez l’analyse.");return;}
   if(i<r.rows.length){const row=r.rows[i++],tr=el("tr");for(const v of [row.status,row.name,row.ip,row.manufacturer,row.mac])tr.append(el("td",v));body.append(tr);progress.value=Math.min(99,Math.round(i/Math.max(1,r.rows.length)*95));status.textContent=i+" interface(s) détectée(s)";timer=setTimeout(step,180);}
   else{timer=null;progress.value=100;stop.disabled=true;refreshInterfaces();status.textContent="Analyse terminée : "+r.rows.length+" interface(s) détectée(s) sur "+r.range.count+" adresses.";}
  };timer=setTimeout(step,180);
 };
 stop.onclick=()=>cancel("Analyse arrêtée.");
 refreshInterfaces();defaultRange();status.textContent="Prêt pour analyse.";
 const unsubscribe=assembly.subscribe(()=>{if(timer!==null)cancel("Le parc a changé. Relancez l’analyse.");else refreshInterfaces();});
 return {destroy(){disposed=true;cancel();unsubscribe();root.replaceChildren();}};
}
