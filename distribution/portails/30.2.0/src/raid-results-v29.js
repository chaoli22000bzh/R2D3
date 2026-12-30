/**
 * RAID Results UI V1.0.1. Rendu extrait du banc RAID historique.
 * Reçoit une réponse de RAID Core ; aucun calcul métier ni état global.
 */
const fmt=n=>new Intl.NumberFormat("fr-FR",{maximumFractionDigits:5}).format(n)+" To";
const pct=n=>new Intl.NumberFormat("fr-FR",{style:"percent",maximumFractionDigits:2}).format(n);
const metrics=[["Capacité brute","rawTotal"],["Données utilisables","usable"],["Redondance / parité","redundancy"],["Espace non utilisé","unused"],["Spares","spare"]];
const legendItems=[["Données","usable","usable"],["Redondance / parité","redundancy","redundancy"],["Non utilisé","unused","unused"],["Secours","spare","sparebar"]];
export function renderRaidResults(root,response){
 const doc=root.ownerDocument;
 const el=(tag,cls="",value="")=>{const e=doc.createElement(tag);if(cls)e.className=cls;if(value)e.textContent=value;return e;};
 root.classList.add("raid-results-ui");
 const message=el("p","raid-message");message.setAttribute("role","status");
 const results=el("div","raid-metrics"),bar=el("div","raid-bar"),legend=el("div","raid-legend"),groups=el("p","raid-groups"),tolerance=el("p","raid-note");
 bar.setAttribute("role","img");bar.setAttribute("aria-label","Répartition des capacités");
 for(const [label,,cls] of legendItems){const item=el("span");item.append(el("i","raid-"+cls),doc.createTextNode(label));legend.append(item);}
 root.replaceChildren(message,results,bar,legend,groups,tolerance);
 if(!response?.ok){
  message.classList.add("raid-error");message.textContent=response?.errors?.[0]?.message??"Configuration RAID invalide.";return;
 }
 message.classList.add("raid-small");message.textContent="Configuration valide";
 const r=response.value,c=r.capacitiesTB;
 const description=(label,key)=>label+" : "+fmt(c[key])+" ("+pct(c[key]/c.rawTotal)+")";
 for(const [i,[label,key,cls]] of legendItems.entries()){
  legend.children[i].replaceChildren(el("i","raid-"+cls),doc.createTextNode(description(label,key)));
 }
 for(const [label,key] of metrics){const m=el("div","raid-metric");m.append(el("strong","",fmt(c[key])),el("span","",label));results.append(m);}
 for(const [label,key,cls] of legendItems){const s=el("span","raid-"+cls);s.style.width=(100*c[key]/c.rawTotal)+"%";s.title=description(label,key);bar.append(s);}
 bar.setAttribute("aria-label",legendItems.map(([label,key])=>description(label,key)).join(", "));
 groups.textContent=r.groups.length?"Groupes : "+r.groups.map(g=>g.join(" + ")).join(" | "):"";
 tolerance.textContent=r.tolerance.description+" Tolérance garantie : "+r.tolerance.guaranteed+" panne(s). Maximum selon les disques touchés : "+r.tolerance.maximum+".";
}
