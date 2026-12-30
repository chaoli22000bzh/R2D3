/*
 * R2D3 - façade de test EVO-029 de brassage, sans état métier ni duplication de câblage.
 * Les prises et les câbles proviennent du registre d'actifs.
 */
import {buildCablingViewModel} from "../assembly-park-demo/shared/cabling-visual.js";
import {connectNewCable,detachExistingCable,attachExistingCable} from "../assembly-park-demo/shared/cabling-actions.js";

const elt=(tag,cls,text)=>{
  const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;
};
// Géométrie locale uniquement. Les noms personnalisés ne déterminent jamais le type.
const ns="http://www.w3.org/2000/svg";
const metal="#9aaec3",inside="#08121e",gold="#edbf70";
function svgPart(tag,attrs){
  const n=document.createElementNS(ns,tag);
  for(const [key,val] of Object.entries(attrs))n.setAttribute(key,String(val));
  return n;
}
// Demi-largeur dessinée, en unités du viewBox (80 × 40).
const edges=new Map(Object.entries({
  "ethernet-rj45":19,"ethernet-fibre":31,"usb-a":25,"usb-b":16,"usb-c":21,
  hdmi:29,displayport:28,"mini-displayport":19,vga:26,db9:26,dvi:31
}));
const names=new Map(Object.entries({
  "ethernet-rj45":"RJ45","ethernet-fibre":"Fibre LC","usb-a":"USB-A","usb-b":"USB-B",
  "usb-c":"USB-C",hdmi:"HDMI",displayport:"DisplayPort","mini-displayport":"Mini DisplayPort",
  vga:"VGA",dvi:"DVI",db9:"DB9"
}));
function socketIcon(type){
  const svg=svgPart("svg",{viewBox:"0 0 80 40","aria-hidden":"true",focusable:"false"});
  const shape=(d,fill=inside)=>svg.append(svgPart("path",{d,fill,stroke:metal,"stroke-width":2.5,"stroke-linejoin":"round"}));
  const box=(x,y,width,height,rx,fill=inside,stroke=metal)=>svg.append(svgPart("rect",{x,y,width,height,rx,fill,stroke,"stroke-width":2.5}));
  const dots=(x,y,count,dx,fill=inside,r=1.6)=>{for(let i=0;i<count;i++)svg.append(svgPart("circle",{cx:x+i*dx,cy:y,r,fill}));};
  const tongue=(x,y,w,h,fill=metal)=>box(x,y,w,h,1,fill,"none");
  switch(type){
    case "ethernet-rj45":
      shape("M21 4H59V28H51V33H46V37H34V33H29V28H21Z");
      for(let i=0;i<8;i++)tongue(25+i*4,6,2,10,gold);
      break;
    case "ethernet-fibre":
      for(const x of [9,42]){box(x,5,29,30,3,"#2877b9");box(x+4,10,21,20,1);dots(x+14.5,20,1,0,metal,6);dots(x+14.5,20,1,0,inside,3);}
      break;
    case "usb-a":
      box(15,9,50,22,2);tongue(19,13,42,7,"#4085c5");
      for(let i=0;i<4;i++)tongue(24+i*9,17,4,3,gold);
      break;
    case "usb-b":shape("M24 13L32 5H48L56 13V35H24Z");tongue(30,17,20,9);break;
    case "usb-c":box(19,11,42,18,9);tongue(26,18,28,4);break;
    case "hdmi":
      shape("M11 9H69V23L60 32H20L11 23Z");tongue(19,15,42,5,"#5a6674");
      for(let i=0;i<10;i++)tongue(21+i*4,16,2,4,gold);
      break;
    case "displayport":
      shape("M12 9H68V23L60 31H12Z");tongue(18,15,43,5);
      for(let i=0;i<14;i++)tongue(19+i*3,20,1.4,3,gold);
      break;
    case "mini-displayport":shape("M21 7H59V33H21Z");tongue(27,15,26,6);dots(30,22,6,4,gold,1);break;
    case "vga":case "db9":
      shape("M14 7H66L61 33H19Z",type==="vga"?"#4a91cd":"#34435a");
      dots(6,20,2,68,metal,4);dots(6,20,2,68,inside,2);
      if(type==="vga"){dots(23,13,5,8);dots(27,20,5,8);dots(23,27,5,8);}
      else{dots(24,16,5,8,gold,2);dots(28,24,4,8,gold,2);}
      break;
    case "dvi":
      box(9,8,62,24,3,"#e8e7df");dots(4,20,2,72,metal,3);
      for(const y of [14,20,26])dots(16,y,8,5);
      tongue(56,19,10,2,inside);break;
    default:box(20,7,40,26,6);dots(32,20,3,8,metal,2);
  }
  return svg;
}

const caption=(a,b)=>a+" / "+b;
const defaultOptions={columns:12,face:"front",switchPairs:false};
export function arrangePorts(device,config={},face="front"){
  const opts={...defaultOptions,...config};
  let ports=device.ports;
  if(device.kind==="Panneau de brassage"||device.kind.startsWith("Prise murale"))ports=ports.filter(p=>p.label.endsWith(face==="back"?" arrière":" avant"));
  const indexes=new Map(ports.map(p=>[p.label.replace(/ (avant|arrière)$/,""),p]));
  if(Array.isArray(opts.slots)){
    const ordered=[],used=new Set();
    for(const slot of opts.slots){
      const found=slot===null?null:indexes.get(String(slot));
      ordered.push(found||null);if(found)used.add(found.id);
    }
    for(const p of ports)if(!used.has(p.id))ordered.push(p);
    return ordered;
  }
  return ports;
}
export function buildFrontpanelSnapshot(registry,face="front",layout={},model=buildCablingViewModel(registry)){
  return {devices:model.devices.map(d=>({
    ...d,config:layout[d.id]||layout[d.name]||{},slots:arrangePorts(d,layout[d.id]||layout[d.name]||{},face)
  })),connections:model.connections};
}

/**
 * API: mountCablingFrontpanel({root,registry,layout,face})
 * layout: {"Panneau":{"slots":["A","B",null,"C"],"columns":12},
 *          "SW01":{"switchPairs":true,"columns":12}}
 * L'affichage ne modifie pas le registre en dehors des actions partagées.
 */
export function mountCablingFrontpanel({root,registry,layout={},face="front",devices=null,showCableList=false,getModel}={}){
  if(!root||!registry?.listCablePoints)throw Error("Façade ou registre R2D3 indisponible.");
  let currentFace=face==="back"?"back":"front",mode="connect",first=null,pathFrom=null,chosenCable=null,activePort=null;
  let highlightedPorts=[],highlightedCables=[],observer=null,disposed=false,pendingAttach=null;
  const el={};
  root.classList.add("cf-root");
  function say(message,ok=true){el.status.textContent=message;el.status.dataset.ok=ok?"1":"0";}
  function setMode(next){
    mode=next;first=null;pathFrom=null;activePort=null;pendingAttach=null;highlightedPorts=[];highlightedCables=[];
    render();say(next==="connect"?"Choisis deux prises libres pour poser un cordon.":"Choisis un départ puis une arrivée pour suivre le chemin.");
  }
  function pointClick(p){
    if(pendingAttach){
      if(p.cableId){say("Cette prise est occupée. Choisis une prise libre ou annule.",false);return;}
      const {cableId,end}=pendingAttach;
      const result=attachExistingCable(registry,cableId,end,p.id);
      if(result.success){pendingAttach=null;chosenCable=cableId;activePort=null;}
      render();say(result.success?"Cordon déplacé sur la nouvelle prise.":result.message,result.success);return;
    }
    if(mode==="path"){
      if(!pathFrom){pathFrom=p.id;highlightedPorts=[p.id];render();say("Départ sélectionné. Choisis l'arrivée.");return;}
      const r=registry.explorePhysicalPath(pathFrom,p.id);
      highlightedPorts=r.success&&r.connected?r.path.map(x=>x.portId):[pathFrom,p.id];
      highlightedCables=r.success&&r.connected?r.segments.filter(x=>x.kind==="cable").map(x=>x.id):[];
      pathFrom=null;render();say(r.message,!!(r.success&&r.connected));return;
    }
    if(p.cableId){
      const cable=registry.listCables().find(c=>c.id===p.cableId);
      if(first){say("La prise choisie est déjà occupée.",false);return;}
      chosenCable=cable?.id||null;activePort=p.id;render();say("Prise occupée : utilise Débrancher pour déplacer ce cordon.");return;
    }
    if(first===p.id){first=null;render();say("Sélection annulée.");return;}
    if(!first){first=p.id;activePort=null;chosenCable=null;render();say("Première prise sélectionnée. Choisis une deuxième prise libre.");return;}
    const from=first;first=null;
    const result=connectNewCable(registry,from,p.id);
    if(result.success)chosenCable=result.cableId;
    render();say(result.message,result.success);
  }
  function cableAction(cableId,end){
    const result=detachExistingCable(registry,cableId,end);
    if(result.success){
      chosenCable=cableId;
      activePort=null;
      first=null;
      pendingAttach={cableId,end};
    }
    render();
    say(result.success
      ?"Extrémité débranchée. Clique directement sur une prise libre pour déplacer ce même cordon."
      :result.message,result.success);
  }
  function getPointMap(){return new Map(registry.listCablePoints().map(x=>[x.portId,x]));}
  function drawCords(){
    if(disposed)return;
    const svg=el.svg,board=el.board;if(!svg||!board)return;
    const rect=board.getBoundingClientRect(),w=Math.max(rect.width,1),h=Math.max(rect.height,1);
    svg.setAttribute("viewBox",`0 0 ${w} ${h}`);svg.replaceChildren();
    const cables=registry.listCables();
    const used=new Set(cables.flatMap(c=>c.ends.map(end=>end?.portId)));
    const anchors=new Map();
    board.querySelectorAll("[data-port-id]").forEach(node=>{
      if(!used.has(node.dataset.portId))return;
      const r=(node.querySelector(".cf-socket")||node).getBoundingClientRect();
      const bounds=node.getBoundingClientRect();
      // Sortir par le côté du connecteur, puis suivre les intervalles entre rangées.
      const flip=node.classList.contains("cf-upside-down");
      const left=Math.abs(bounds.left-node.parentElement.getBoundingClientRect().left)<1;
      anchors.set(node.dataset.portId,{
        left,
        x:r.left-rect.left+r.width/2+(left?-1:1)*(edges.get(node.dataset.connector)||20)*Math.min(r.width/80,r.height/40),y:r.top-rect.top+r.height/2,
        turn:bounds.right-rect.left+5,
        row:(flip?bounds.top-5:bounds.bottom+5)-rect.top
      });
    });
    let lane=0;
    for(const cable of cables){
      const a=anchors.get(cable.ends[0]?.portId),b=anchors.get(cable.ends[1]?.portId);
      if(!a||!b)continue;
      const path=svgPart("path",{});
      const active=cable.id===chosenCable||highlightedCables.includes(cable.id);
      const rail=active?17:4+4*(lane++%3);
      const start=a.left?`H${rail}`:`H${a.turn} V${a.row}`;
      const finish=b.left?`V${b.y}`:`V${b.row} H${b.turn} V${b.y}`;
      const bridge=!a.left&&!b.left&&Math.abs(a.row-b.row)<1?"":` H${rail}`;
      path.setAttribute("d",`M${a.x} ${a.y} ${start}${bridge} ${finish} H${b.x}`);
      path.setAttribute("class",active?"cf-cord cf-cord-active":"cf-cord");
      path.setAttribute("data-cable-id",cable.id);svg.append(path);
    }
    for(const line of svg.querySelectorAll(".cf-cord-active"))svg.append(line);
  }
  function render(){
    if(disposed)return;
    root.replaceChildren();
    const toolbar=elt("div","cf-toolbar"),modes=elt("div","cf-modes");
    const connect=elt("button","","Brancher"),follow=elt("button","","Suivre un chemin");
    for(const [btn,key] of [[connect,"connect"],[follow,"path"]]){
      btn.type="button";btn.setAttribute("aria-pressed",String(mode===key));btn.onclick=()=>setMode(key);modes.append(btn);
    }
    const faceLabel=elt("label","cf-face-label","Face du panneau ");
    const facePicker=elt("select","cf-face");
    for(const [value,text] of [["front","Avant"],["back","Arrière"]]){
      const opt=elt("option","",text);opt.value=value;facePicker.append(opt);
    }
    facePicker.value=currentFace;
    facePicker.onchange=()=>{currentFace=facePicker.value;first=null;chosenCable=null;render();say("Face "+(currentFace==="front"?"avant":"arrière")+" affichée.");};
    faceLabel.append(facePicker);toolbar.append(modes,faceLabel);
    el.status=elt("div","cf-status","Choisis deux prises libres pour poser un cordon.");
    el.status.setAttribute("role","status");
    const actions=elt("div","cf-port-actions");
    if(mode==="connect" && activePort){
      const selectedCable=registry.listCables().find(c=>c.ends.some(e=>e?.portId===activePort));
      const endIndex=selectedCable?.ends.findIndex(e=>e?.portId===activePort);
      if(selectedCable && endIndex>=0){
        const label=elt("span","cf-action-label","Cordon sélectionné : "+selectedCable.id);
        const unplug=elt("button","cf-action-unplug","Débrancher cette prise");
        unplug.type="button";unplug.onclick=()=>cableAction(selectedCable.id,endIndex);
        const cancel=elt("button","cf-action-cancel","Annuler");
        cancel.type="button";cancel.onclick=()=>{activePort=null;chosenCable=null;render();say("Sélection annulée.");};
        actions.append(label,unplug,cancel);
      }
    }else if(pendingAttach){
      const label=elt("span","cf-action-label","Cordon débranché : choisis sa nouvelle prise.");
      const cancel=elt("button","cf-action-cancel","Annuler le déplacement");
      cancel.type="button";cancel.onclick=()=>{pendingAttach=null;chosenCable=null;render();say("Déplacement annulé. Le cordon reste débranché et inventorié.");};
      actions.append(label,cancel);
    }else if(first){
      const cancel=elt("button","cf-action-cancel","Annuler la sélection");
      cancel.type="button";cancel.onclick=()=>{first=null;render();say("Sélection annulée.");};
      actions.append(cancel);
    }
    el.board=elt("div","cf-board");
    const snapshot=buildFrontpanelSnapshot(registry,currentFace,layout,getModel?.());
    const visibleDevices=Array.isArray(devices)?snapshot.devices.filter(d=>devices.includes(d.id)||devices.includes(d.name)):snapshot.devices;
    const visiblePortIds=new Set(visibleDevices.flatMap(d=>d.slots.filter(Boolean).map(p=>p.id)));
    const portMap=getPointMap();
    const assets=new Map((registry.listAssets?.()||[]).map(a=>[a.id,a]));
    const otherEnd=new Map();
    for(const c of registry.listCables()){
      c.ends.forEach((end,i)=>{
        const peer=portMap.get(c.ends[1-i]?.portId);
        if(end && peer && visiblePortIds.has(peer.portId))otherEnd.set(end.portId,caption(peer.assetName,peer.portName));
      });
    }
    for(const device of visibleDevices){
      const config=device.config;const card=elt("section","cf-device");
      const name=elt("h3","cf-device-name",device.name);
      const asset=assets.get(device.id);
      const model=[asset?.manufacturer,asset?.model].filter(Boolean).join(" ");
      const meta=elt("span","cf-device-kind",config.kindLabel||model||device.kind);
      const head=elt("header","cf-device-head");head.append(name,meta);card.append(head);
      const bank=elt("div","cf-bank");
      const columns=Math.max(1,Math.min(48,Number(config.columns)||12));
      bank.style.setProperty("--cf-columns",String(columns));
      const paired=!!config.switchPairs;
      const compact=paired||config.slots||device.kind==="Panneau de brassage"||
        asset?.networkCapabilities?.includes("ethernet-switching")||device.slots.length>=8;
      card.classList.add(compact?"cf-dense":"cf-wide");
      if(paired){
        bank.classList.add("cf-bank-paired");
        if(config.switchGroups){
          bank.classList.add("cf-bank-switch-groups");
          bank.style.gridTemplateColumns="repeat(6, var(--cf-port-width)) var(--cf-group-gap) repeat(6, var(--cf-port-width))";
        }
      }
      device.slots.forEach((p,index)=>{
        if(!p){const blank=elt("span","cf-blank");blank.setAttribute("aria-hidden","true");bank.append(blank);return;}
        const node=elt("button","cf-port");
        node.type="button";node.dataset.portId=p.id;
        const name=p.label.replace(/ (avant|arrière)$/,"");
        const number=Number(name.match(/(\d+)$/)?.[1]||index+1);
        const displayName=paired?String(number).padStart(2,"0"):(Array.isArray(config.labels)?config.labels[number-1]||name:name);
        const type=portMap.get(p.id)?.portType;
        const kind=names.get(type)||"Connecteur inconnu";
        const selected=first===p.id||pathFrom===p.id||activePort===p.id;
        const state=p.cableId?"Raccordé":"Libre";
        node.dataset.connector=names.has(type)?type:"unknown";
        node.title=[device.name,p.label,kind,state].join(" · ");
        if(otherEnd.has(p.id))node.title+=" ↔ "+otherEnd.get(p.id);
        node.setAttribute("aria-label",node.title);
        node.setAttribute("aria-pressed",String(selected));
        if(p.cableId)node.classList.add("cf-occupied");
        if(selected)node.classList.add("cf-selected");
        if(highlightedPorts.includes(p.id))node.classList.add("cf-highlight");
        const socket=elt("span","cf-socket");
        socket.append(socketIcon(type));
        node.append(elt("span","cf-port-label",displayName),socket);
        if(!compact)node.append(elt("span","cf-state",selected?"Sélectionné":state));
        node.onclick=()=>{
          const keyboard=node.matches(":focus-visible");
          pointClick(p);
          if(keyboard)queueMicrotask(()=>Array.from(root.querySelectorAll(".cf-port")).find(n=>n.dataset.portId===p.id)?.focus({preventScroll:true}));
        };
        if(paired){
          const groupColumn=Math.floor(index/2)+1;
          node.style.gridColumn=String(config.switchGroups&&groupColumn>6?groupColumn+1:groupColumn);
          node.style.gridRow=String(index%2+1);
          if(index%2)node.classList.add("cf-upside-down");
        }
        bank.append(node);
      });
      card.append(bank);el.board.append(card);
    }
    el.svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
    el.svg.classList.add("cf-wires");el.svg.setAttribute("aria-hidden","true");
    el.board.append(el.svg);
    const summary=elt("div","cf-connections");
    const title=elt("h3","","Cordons de brassage");summary.append(title);
    for(const cable of registry.listCables().filter(c=>c.ends.some(e=>visiblePortIds.has(e?.portId)))){
      const row=elt("div","cf-connection"+(cable.id===chosenCable?" cf-connection-active":""));
      const text=elt("span","cf-connection-label",cable.id+" : "+cable.ends.map(e=>{
        const p=portMap.get(e?.portId);return p?(p.displayLabel??caption(p.assetName,p.portName)):"extrémité libre";
      }).join(" ↔ "));
      row.append(text);
      const select=elt("button","cf-small","Sélectionner");select.type="button";select.onclick=()=>{chosenCable=chosenCable===cable.id?null:cable.id;render();};row.append(select);
      if(chosenCable===cable.id){
        cable.ends.forEach((end,i)=>{
          const button=elt("button","cf-small"+(end?.portId?" cf-disconnect":""),(end?.portId?"Débrancher ":"Raccorder ")+(i?"B":"A"));
          button.type="button";button.onclick=()=>{
            if(end?.portId){cableAction(cable.id,i);return;}
            pendingAttach={cableId:cable.id,end:i};first=null;render();say("Choisis une prise libre pour raccorder l’extrémité "+(i?"B":"A")+".");
          };row.append(button);
        });
      }
      summary.append(row);
    }
    root.append(toolbar,el.status,actions,el.board);
    if(showCableList)root.append(summary);
    requestAnimationFrame(drawCords);
  }
  observer=typeof ResizeObserver!=="undefined"?new ResizeObserver(drawCords):null;
  render();
  if(observer)observer.observe(root);
  return {render,refresh:render,resetSelection(){first=pathFrom=chosenCable=activePort=pendingAttach=null;highlightedPorts=[];highlightedCables=[];render();},setFace(next){currentFace=next==="back"?"back":"front";render();},
    destroy(){disposed=true;observer?.disconnect();root.replaceChildren();root.classList.remove("cf-root");}};
}
