const vlanLabel=number=>"VLAN "+number;
const distinct=values=>[...new Set(values)];

function badge(d,number){
 const tag=d.createElement("span");
 tag.className="archir-vlan-tag";
 tag.style.setProperty("--archir-hue",String(Math.round(number*137.508)%360));
 tag.textContent=vlanLabel(number);
 return tag;
}

export function renderVlans(container,{model,assetCard,assetName,filter=""}){
 const d=container.ownerDocument,layout=d.createElement("div");
 layout.className="archir-zones";
 const visible=n=>filter===""||Number(filter)===n;
 const details=(title,rows)=>{
  if(!rows.length)return;
  const panel=d.createElement("details"),heading=d.createElement("summary"),list=d.createElement("ul");
  heading.textContent=title+" ("+rows.length+")";
  for(const row of rows){
   const item=d.createElement("li");
   item.textContent=row;
   list.append(item);
  }
  panel.append(heading,list);
  layout.append(panel);
 };
 const modeLabel=({mode,numbers})=>[mode==="access"?"Access":mode==="trunk"?"Trunk":mode,...numbers].join(" ");
 function linkLabel(link){
  const [a,b]=link.ends.map((end,i)=>assetName(end.assetId)+" · "+modeLabel(link.modes[i]));
  return a+" ↔ "+b;
 }
 const renderedDeclarations=new Set();
 for(const domain of model.domains){
  const numbers=distinct(domain.members.map(m=>m.number).filter(Number.isInteger)).sort((a,b)=>a-b);
  if(domain.state!=="observed"||filter!==""&&!numbers.some(visible))continue;
  const section=d.createElement("section"),title=d.createElement("header"),cards=d.createElement("div");
  section.className="archir-zone";
  section.dataset.ethernetDomain=domain.id;
  cards.className="archir-cards";
  const names=distinct(domain.members.filter(m=>m.name).map(m=>m.name));
  title.textContent=(numbers.length?"Domaine Ethernet":"Ethernet non segmenté")+(names.length?" · "+names.join(" / "):"");
  for(const n of numbers)title.append(" ",badge(d,n));
  for(const member of domain.members)if(member.vlanId)renderedDeclarations.add(member.assetId+"|"+member.number);
  const ids=distinct([...domain.members.filter(m=>!m.internet).map(m=>m.assetId),...domain.wifi.flatMap(w=>[w.assetId,w.apId])]);
  for(const id of ids)cards.append(assetCard(id));
  section.append(title,cards);
  if(domain.links.length||domain.wifi.length){
   const list=d.createElement("ul");
   list.className="archir-vlan-links";
   for(const link of domain.links){
    const row=d.createElement("li"),line=d.createElement("span");
    row.className="archir-vlan-link";
    line.className="archir-vlan-line";
    const trunk=link.modes.every(m=>m.mode==="trunk");
    line.toggleAttribute("data-trunk",trunk);
    line.toggleAttribute("data-blocked",link.entry.blocked);
    line.textContent=link.entry.blocked?"Bloqué par STP":trunk?"Étiqueté":"Non étiqueté";
    for(const n of link.entry.numbers)line.append(" ",badge(d,n));
    const ends=link.ends.map((end,i)=>{
     const endpoint=d.createElement("span"),mode=d.createElement("small");
     mode.textContent=modeLabel(link.modes[i]);
     endpoint.append(assetName(end.assetId),mode);
     return endpoint;
    });
    row.append(ends[0],line,ends[1]);
    list.append(row);
   }
   for(const wifi of domain.wifi){
    const row=d.createElement("li");
    row.append(assetName(wifi.assetId)+" ↔ "+assetName(wifi.apId)+" · SSID "+wifi.ssid);
    if(Number.isInteger(wifi.number))row.append(" ",badge(d,wifi.number));
    list.append(row);
   }
   section.append(list);
  }
  layout.append(section);
 }
 const configured=model.declared.filter(v=>visible(v.number)&&!renderedDeclarations.has(v.assetId+"|"+v.number));
 details("VLAN déclarés sans domaine observé",configured.map(v=>[assetName(v.assetId),vlanLabel(v.number),v.name].filter(Boolean).join(" · ")));
 const uncertain=model.links.filter(link=>{
  const declared=distinct(link.modes.flatMap(mode=>mode.numbers));
  const carried=new Set(link.observed.flatMap(entry=>entry.numbers));
  return (!link.observed.length||declared.some(n=>visible(n)&&!carried.has(n)))&&(filter===""||declared.some(visible));
 });
 details("Liaisons déclarées avec passage non établi",uncertain.map(link=>linkLabel(link)+
  (link.observed.length?" · Passage observé pour "+distinct(link.observed.flatMap(entry=>entry.numbers)).join(", "):"")));
 details("Correspondances SSID / VLAN déclarées",model.ssids.filter(s=>visible(s.number)).map(s=>
  [assetName(s.assetId),s.name,Number.isInteger(s.number)?vlanLabel(s.number):"VLAN non renseigné",s.enabled?"Activé":"Désactivé"].join(" · ")));
 const proven=new Set(model.domains.filter(domain=>domain.state==="observed").map(domain=>domain.id));
 details("Associations Wi-Fi sans continuité établie",model.wifi.filter(w=>!proven.has(w.domainId)&&visible(w.number)).map(w=>
  [assetName(w.assetId)+" ↔ "+assetName(w.apId),w.ssid,w.reason].filter(Boolean).join(" · ")));
 if(!layout.children.length)layout.textContent="Aucun domaine Ethernet à afficher.";
 container.replaceChildren(layout);
}
