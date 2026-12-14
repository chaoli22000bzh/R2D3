/* Vue de câblage pédagogique : projection pure puis affichage en lecture seule. */
export function buildCablingViewModel(registry, selectedPlaceId = "", {includeInternet=true,includeDescendants=false,siteInternetOnly=false}={}) {
  const places = registry.listPlaces();
  const assets = registry.listAssets();
  const panels = registry.listPanels();
  const outlets = registry.listWallOutlets();
  const cables = registry.listCables().filter(c=>!c.internalBoxId);
  const internalPorts=new Set(assets.flatMap(a=>a.boxConfig?.internalPortIds??[]));
  const points = registry.listCablePoints().filter(p=>!internalPorts.has(p.portId));
  const byPort = new Map(points.map(p => [p.portId, p]));
  const cablesAtPort = new Map();
  for (const cable of cables) for (const end of cable.ends)
    if (end?.portId) cablesAtPort.set(end.portId, cable.id);
  const port = (p, label) => ({
    id: p.id, label, cableId: cablesAtPort.get(p.id) ?? null
  });
  const internet = registry.getInternet?.();
  const devices = [
    ...(internet ? [{
      id: internet.id, name: internet.name, kind: "Raccordements", internet: true,
      placeId: null, ports: points.filter(p => p.internetId === internet.id)
        .map(p => port({id: p.portId}, p.displayLabel ?? p.portName))
    }] : []),
    ...panels.map(p => ({
      id: p.id, name: p.name, kind: "Panneau de brassage",
      placeId: p.placeId,
      ports: p.ports.flatMap(slot => [
        port(slot.front, slot.label + " avant"),
        port(slot.back, slot.label + " arrière")
      ])
    })),
    ...assets.map(a => ({
      id: a.id, name: a.name, kind: "Équipement",
      placeId: a.placeId,
      ports: a.ports.filter(p => byPort.has(p.id)).map(p => port(p, p.name))
    })),
    ...outlets.map(o => ({
      id: o.id, name: o.name, kind: "Prise murale (" + o.location + ")",
      placeId: o.placeId??null, unlocated: !o.placeId,
      ports: o.ports.flatMap(slot => [
        port(slot.front, slot.label + " avant"),
        port(slot.back, slot.label + " arrière")
      ])
    }))
  ];
  // Les prises historiques n'ont pas de placeId canonique : ne pas déduire
  // leur emplacement d'une simple chaîne et les afficher hors filtre.
  const allowedPlaces=new Set(selectedPlaceId?[selectedPlaceId]:[]);
  if(selectedPlaceId&&includeDescendants){
    let changed=true;
    while(changed){changed=false;for(const p of places)if(allowedPlaces.has(p.parentId)&&!allowedPlaces.has(p.id)){allowedPlaces.add(p.id);changed=true;}}
  }
  const localDevices=devices.filter(d=>allowedPlaces.has(d.placeId));
  const localPorts=new Set(localDevices.flatMap(d=>d.ports.map(p=>p.id)));
  const visible=selectedPlaceId?[...localDevices,...(includeInternet?devices.filter(d=>d.internet).map(d=>({
    ...d,ports:siteInternetOnly?d.ports.filter(p=>!p.cableId||cables.some(c=>c.id===p.cableId&&c.ends.some(e=>localPorts.has(e?.portId)))):d.ports
  })):[])]:devices;
  const visiblePorts = new Set(visible.flatMap(d => d.ports.map(p => p.id)));
  // Les câbles entièrement libres restent sélectionnables pour raccordement,
  // même lorsque le filtre par lieu est actif.
  const connections = cables.filter(c => !selectedPlaceId ||
    c.ends.every(end => !end?.portId) ||
    (siteInternetOnly?c.ends.every(end=>!end?.portId||visiblePorts.has(end.portId)):
    c.ends.some(end => end && visiblePorts.has(end.portId)))
  ).map(c => {
    const ends = c.ends.map((end, i) => {
      if (!end?.portId) return {label: "Extrémité " + (i ? "B" : "A") + " libre", free: true};
      const p = byPort.get(end.portId);
      return {label: p ? (p.displayLabel ?? p.assetName + " / " + p.portName) : "Port introuvable",
        portId: end.portId, free: false, outside: !!selectedPlaceId && !visiblePorts.has(end.portId)};
    });
    return {id: c.id, ends, complete: ends.every(e => !e.free)};
  });
  return {places: places.map(p => ({id:p.id, name:p.name})), selectedPlaceId,
    devices: visible, connections,
    unlocatedOutlets: outlets.some(o=>!o.placeId) && !!selectedPlaceId};
}

export function renderCablingVisual(root, model, actions = {}) {
  root.replaceChildren();
  const el = (tag, className, value) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  };
  const makeButton=(label,callback,className="subtle")=>{
    const button=el("button",className,label);button.type="button";button.onclick=callback;return button;
  };
  const selectedPort=actions.selectedPortId;
  const selectedCable=actions.selectedCableId;
  const highlightedPorts=new Set(actions.highlightedPortIds||[]);
  const highlightedCables=new Set(actions.highlightedCableIds||[]);
  const wiring=!!actions.onPortClick;
  const group=el("div","cv-devices");
  for(const device of model.devices){
    const card=el("article","cv-device");
    card.append(el("div","cv-kind",device.kind),el("strong","cv-name",device.name));
    const row=el("div","cv-ports");
    if(!device.ports.length)row.append(el("span","cv-muted","Aucun port physique"));
    for(const p of device.ports){
      const highlighted=(!!p.cableId&&p.cableId===selectedCable)||highlightedPorts.has(p.id)||highlightedCables.has(p.cableId);
      const cls="cv-port "+(p.cableId?"cv-occupied":"cv-free")+
        (p.id===selectedPort?" cv-selected":"")+(highlighted?" cv-highlight":"");
      const chip=el(wiring?"button":"span",cls,p.label);
      chip.title=p.cableId?"Raccordé à "+p.cableId:"Port libre";
      if(wiring){
        chip.type="button";
        chip.setAttribute("aria-pressed",String(p.id===selectedPort));
        chip.onclick=()=>actions.onPortClick(p.id);
        chip.draggable=true;
        chip.ondragstart=event=>{
          event.dataTransfer.setData("text/plain",p.id);
          event.dataTransfer.effectAllowed="move";
        };
        chip.ondragover=event=>{event.preventDefault();event.dataTransfer.dropEffect="move";};
        chip.ondrop=event=>{
          event.preventDefault();
          const source=event.dataTransfer.getData("text/plain");
          if(source&&actions.onPortDrop)actions.onPortDrop(source,p.id);
        };
      }
      row.append(chip);
    }
    card.append(row);group.append(card);
  }
  if(!model.devices.length)group.append(el("p","cv-muted","Aucun équipement ni panneau dans cette vue."));
  root.append(group);
  root.append(el("h3","","Câbles"));
  const connections=el("div","cv-connections");
  for(const cable of model.connections){
    const active=cable.id===selectedCable||highlightedCables.has(cable.id);
    const line=el("div","cv-connection"+(active?" cv-connection-selected":""));
    const heading=el("div","cv-cable-heading");
    if(actions.onCableSelect)heading.append(makeButton(cable.id,()=>actions.onCableSelect(cable.id),"cv-cable-choice"));
    else heading.append(el("strong","cv-cable-id",cable.id));
    if(active&&actions.onDisconnect){
      for(let i=0;i<2;i++){
        const end=cable.ends[i];
        if(!end.free)heading.append(makeButton("Débrancher "+(i?"B":"A"),()=>actions.onDisconnect(cable.id,i),"cv-disconnect"));
        else if(actions.onAttach)heading.append(makeButton("Raccorder "+(i?"B":"A"),()=>actions.onAttach(cable.id,i),"cv-attach"));
      }
      if(actions.onDelete)heading.append(makeButton("Supprimer",()=>actions.onDelete(cable.id),"cv-disconnect"));
    }
    line.append(heading);
    const path=el("div","cv-path");
    for(let i=0;i<2;i++){
      const end=cable.ends[i];
      path.append(el("span","cv-end "+(end.free?"cv-muted":"")+
        (end.outside?" cv-outside":""),end.label));
      if(i===0)path.append(el("span","cv-wire "+(cable.complete?"cv-wire-complete":"cv-wire-incomplete")));
    }
    line.append(path);connections.append(line);
  }
  if(!model.connections.length)connections.append(el("p","cv-muted","Aucun câble à afficher."));
  root.append(connections);
  if(model.unlocatedOutlets)root.append(el("p","cv-muted",
    "Les prises murales sans lieu structuré sont visibles dans « Tous les lieux »."));
}
