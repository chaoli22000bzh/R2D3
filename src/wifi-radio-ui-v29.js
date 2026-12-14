/* Vue 2D : restitution du rendu SVG/canvas historique, limitée au Wi-Fi.
 * Le scénario hôte fournit le registre, les droits et les commandes radio.
 * Aucun inventaire propre ni modification directe du registre depuis le DOM. */
import {RADIO_PLANS_V29 as scenarios,officeDoors} from "./wifi-radio-plans-v29.js";
import {observeRadioCoverage,planRadioRoaming} from "./wifi-radio-assembly-v29.js";
import {radioAssetKind,placeWithin} from "./wifi-radio-state-v29.js";
import {WIFI_RADIO_OPTIONS} from "./wifi-radio-config-v1.js";
const NS="http://www.w3.org/2000/svg";
const css=".wifi-coverage-v29 {\n&{\n color-scheme:light;--bg:#edf2f6;--panel:#fff;--text:#1a3042;--muted:#607485;--edge:#d5dfe7;\n --soft:#f5f8fb;--brand:#236a9c;--brand-soft:#e6f1f9;--map:#f8fbfd;\n --good:#3c9d80;--weak:#e2b34d;--bad:#ce7776;--wall:#748a9c;--shadow:0 6px 24px rgba(26,48,66,.06)\n}\n@media(prefers-color-scheme:dark){&{\n color-scheme:dark;--bg:#121d26;--panel:#20313e;--text:#e8f1f6;--muted:#b5c7d2;--edge:#3c5261;\n --soft:#1a2a35;--brand:#74b6e4;--brand-soft:#2c4659;--map:#1a2933;\n --good:#43ac8a;--weak:#ddb34e;--bad:#d57776;--wall:#9fb3c3;--shadow:0 6px 24px rgba(0,0,0,.1)\n}}\n*{box-sizing:border-box}\n&{margin:0;background:var(--bg);color:var(--text);font:14px/1.5 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif}\nbutton,select{font:inherit}button{cursor:pointer}button:focus-visible,select:focus-visible,#plan:focus-visible{outline:3px solid var(--brand);outline-offset:2px}\n.shell{max-width:1320px;margin:auto;padding:0}\n.topline{display:flex;justify-content:space-between;gap:12px;align-items:center;margin-bottom:16px}\n.eyebrow{display:flex;align-items:center;gap:8px;color:var(--brand);font-size:12px;font-weight:800;letter-spacing:.08em;text-transform:uppercase}\n.eyebrow:before{content:\"\";display:block;width:9px;height:9px;border-radius:50%;background:var(--brand)}\nh1{font-size:clamp(21px,2.5vw,27px);margin:3px 0 2px;letter-spacing:-.035em;line-height:1.2}h2{font-size:15px;margin:0;font-weight:760}\n.subtitle,.muted{color:var(--muted)}.subtitle{font-size:13px;margin:3px 0 0}.tag{border:1px solid var(--edge);border-radius:99px;padding:5px 10px;color:var(--muted);font-size:12px;white-space:nowrap}\n.card{background:var(--panel);border:1px solid var(--edge);border-radius:12px;box-shadow:var(--shadow)}\n.toolbar{display:flex;gap:12px;align-items:end;flex-wrap:wrap;padding:14px 16px;margin-bottom:14px}\n.field{display:grid;gap:5px;min-width:130px}.field.wide{min-width:195px}.field span{font-size:11px;font-weight:750;color:var(--muted);letter-spacing:.025em}\nselect{appearance:auto;width:100%;min-height:37px;padding:7px 9px;border:1px solid var(--edge);border-radius:7px;background:var(--soft);color:var(--text)}\nbutton{min-height:37px;padding:7px 13px;border:1px solid var(--edge);border-radius:7px;background:var(--panel);color:var(--text);font-weight:650}\nbutton:hover{background:var(--brand-soft)}button:disabled{opacity:.45;cursor:not-allowed}.add-tx{background:var(--brand);color:var(--panel);border-color:var(--brand)}.add-tx:hover{filter:brightness(1.1);background:var(--brand);color:var(--panel)}.add-tx[aria-pressed=\"true\"]{background:var(--weak);color:#182630;border-color:var(--weak)}.tx-count{font-size:12px;color:var(--muted);align-self:center}#plan.placing{cursor:copy}\n.workspace{display:grid;grid-template-columns:minmax(0,1fr) 260px;gap:14px;align-items:start}\n.map-card{padding:16px}.map-heading{display:flex;justify-content:space-between;gap:12px;align-items:center;margin-bottom:10px}\n.map-kicker{font-size:12px;color:var(--muted)}.map-info{display:flex;gap:7px;flex-wrap:wrap;justify-content:flex-end}\n.pill{border:1px solid var(--edge);border-radius:30px;padding:4px 9px;font-size:11px;color:var(--muted);background:var(--soft)}\n.plan-wrap{padding:9px;border:1px solid var(--edge);border-radius:9px;background:var(--soft)}\n#plan{position:relative;isolation:isolate;width:100%;background:var(--map);overflow:hidden;cursor:crosshair;border:1px solid var(--edge);border-radius:4px;touch-action:manipulation}\n#plan::before{content:none}\n.area-layer,.coverage-layer,.coverage-canvas,.plan-lines,.plan-labels{position:absolute;inset:0;pointer-events:none}\n.area-layer{z-index:0}.coverage-layer,.coverage-canvas{z-index:1}.coverage-canvas{width:100%;height:100%;display:block;image-rendering:auto}.plan-lines{z-index:3;width:100%;height:100%;overflow:visible}\n.plan-labels{z-index:4}\n.area{position:absolute}.area.building{background:rgba(94,139,164,.14)}\n.area.officeWing{background:rgba(110,143,166,.13)}\n.area.corridor{background:rgba(145,165,175,.16)}\n.area.parking{background:repeating-linear-gradient(90deg,rgba(119,143,154,.12) 0,rgba(119,143,154,.12) 1px,transparent 1px,transparent 14px)}\n.area.outdoor{background:rgba(126,162,143,.07)}\n.area.parking{background:rgba(126,145,158,.14)}\n.room-title.exterior-title{opacity:.78}\n.cell{position:absolute;transform:translate(-50%,-50%);pointer-events:none;opacity:.48;border:0;z-index:1}\n.cell.good{background:var(--good)}.cell.weak{background:var(--weak)}.cell.bad{background:var(--bad)}\n.plan-lines .outline{fill:none;stroke-width:2;vector-effect:non-scaling-stroke;stroke:var(--text)}\n.plan-lines .outline.parking{stroke:var(--muted);stroke-width:1.5;stroke-dasharray:7 4}\n.plan-lines .outline.officeWing{stroke:var(--text);stroke-width:1.7}\n.plan-lines .partition{fill:none;vector-effect:non-scaling-stroke;stroke-linecap:square}\n.plan-lines .partition.light{stroke:var(--text);stroke-width:2.1;opacity:.91}\n.plan-lines .partition.solid{stroke:var(--text);stroke-width:4}\n.plan-lines .partition.metal{stroke:#4f7898;stroke-width:5}\n.plan-lines .partition.solid{stroke-width:5.5}\n.plan-lines .door{fill:none;stroke:#277db0;stroke-width:1.3;vector-effect:non-scaling-stroke;stroke-linecap:round}\n.plan-lines .door.entrance{stroke-width:1.8}\n.plan-lines .stair-frame{fill:rgba(236,242,246,.33);stroke:var(--text);stroke-width:.32}\n.plan-lines .stair-divider,.plan-lines .stair-landing{fill:var(--text);opacity:.7}\n.plan-lines .stair-step{stroke:var(--text);stroke-width:.19}\n.plan-lines .stair-arrow{fill:none;stroke:#287eb1;stroke-width:.2;stroke-linejoin:round}\n.plan-lines .parking-mark{stroke:var(--text);stroke-width:1.2;opacity:.68;vector-effect:non-scaling-stroke}\n.plan-lines .stairs{fill:rgba(249,251,253,.19);stroke:var(--text);stroke-width:.3}\n.plan-lines .stair-line{fill:none;stroke:var(--text);stroke-width:.2}\n.room-title{position:absolute;transform:translate(-50%,-50%);background:var(--panel);color:var(--text);border:1px solid var(--edge);border-radius:5px;padding:3px 8px;font-weight:800;font-size:clamp(9px,1.2vw,13px);box-shadow:0 2px 8px rgba(0,0,0,.12);white-space:nowrap}\n.room-title.corridor-title{font-size:10px;letter-spacing:.035em;opacity:.92}\n.tx{position:absolute;transform:translate(-50%,-50%);background:#1268a4;color:#fff;border:3px solid white;border-radius:50%;width:33px;height:33px;display:grid;place-items:center;z-index:5;pointer-events:auto;cursor:pointer;font-weight:800;box-shadow:0 2px 8px rgba(0,0,0,.32)}.tx:hover{filter:brightness(1.15)}.tx:focus-visible{outline:3px solid var(--brand);outline-offset:3px}\n.tx.selected{outline:3px solid #f1b44c;outline-offset:2px}\n.map-bottom{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:12px}\n.legend{display:flex;flex-wrap:wrap;gap:10px 15px;font-size:12px;color:var(--muted)}.legend span{display:inline-flex;align-items:center;gap:6px}\n.swatch{width:11px;height:11px;border-radius:3px;display:inline-block}.swatch.good{background:var(--good)}.swatch.weak{background:var(--weak)}.swatch.bad{background:var(--bad)}.swatch.tx-swatch{background:#1268a4;border-radius:50%}\n.hint{font-size:12px;color:var(--muted);margin:8px 0 0}\n.sidebar{display:grid;gap:12px}.summary{padding:16px}.summary-heading{display:flex;align-items:center;gap:8px;margin-bottom:14px}\n.summary-heading:before{content:\"\";width:7px;height:17px;background:var(--brand);border-radius:10px}\n.big-number{font-size:46px;line-height:1;font-weight:800;letter-spacing:-.06em;font-variant-numeric:tabular-nums}\n.big-number span{font-size:22px;color:var(--muted);font-weight:650;margin-left:2px}.big-label{color:var(--muted);font-size:12px;margin-top:5px}\n.meter{height:9px;background:var(--soft);border-radius:30px;overflow:hidden;display:flex;margin:17px 0}\n.meter span{height:100%}.meter .good{background:var(--good)}.meter .weak{background:var(--weak)}.meter .bad{background:var(--bad)}\n.stat{display:flex;align-items:center;justify-content:space-between;padding:7px 0;border-bottom:1px solid var(--edge);font-size:13px;gap:8px}.stat:last-of-type{border-bottom:0}.stat .label{display:flex;align-items:center;gap:8px;color:var(--muted)}.stat strong{font-variant-numeric:tabular-nums;font-size:15px}\n.footnote{border-top:1px solid var(--edge);padding-top:11px;margin-top:11px;font-size:11px;color:var(--muted)}\n.tip{padding:14px 16px;background:var(--brand-soft);border:1px solid var(--edge);border-radius:11px}\n.tip h2{font-size:13px;margin-bottom:5px}.tip p{margin:0;color:var(--muted);font-size:12px}\n#report{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}\n@media(max-width:850px){.workspace{grid-template-columns:1fr}.sidebar{grid-template-columns:1fr 1fr}.shell{padding:12px}}\n@media(max-width:560px){.toolbar{gap:10px;padding:12px}.field,.field.wide{flex:1 1 135px;min-width:0}.sidebar{grid-template-columns:1fr}.map-card{padding:10px}.map-heading{align-items:start;flex-direction:column}.map-info{justify-content:flex-start}.topline{align-items:flex-start}.tag{display:none}.big-number{font-size:40px}#plan{min-height:0}}\n\n .tx{width:auto;min-width:33px;padding:0 6px;font-size:11px}.tx.inactive{background:#727b81}.tx.client{background:#526472}.diagnostic{margin-top:12px;padding:12px}.diagnostic p{margin:4px 0}.radio-status{color:var(--text);min-height:1.5em}.radio-plan-fields{display:flex;flex-wrap:wrap;gap:8px;align-items:end}.radio-plan-fields label{min-width:100px;max-width:100%}.radio-plan-fields select{max-width:100%}.room-title{pointer-events:none}[hidden]{display:none!important}\n}";

export function mountWifiCoverage({root,assembly,radio}){
 const document=root.ownerDocument;
 let scenario=scenarios.offices,buildingId="",floor=0,band="2.4",selectedId=null,placing=false,editing=false,template="offices",message="";
 const style=document.createElement("style");style.textContent=css;
 root.classList.add("wifi-coverage-v29");
 root.innerHTML=`<section class="toolbar card">
  <label class="field wide"><span>Bâtiment</span><select data-building></select></label>
  <button type="button" data-edit>Associer un plan</button>
  <div data-plan-editor class="radio-plan-fields" hidden></div>
  <label class="field"><span>Niveau</span><select data-floor></select></label>
  <label class="field"><span>Bande</span><select data-band></select></label>
  <label class="field wide"><span>Équipement</span><select data-equipment></select></label>
  <button type="button" data-place class="add-tx">+ Ajouter une borne</button>
  <button type="button" data-remove>Retirer du plan</button>
  <span data-count class="tx-count"></span>
 </section>
 <div data-workspace class="workspace">
  <section class="map-card card"><div class="map-heading"><div><h2 data-title>Plan de couverture</h2><div class="map-kicker">Plan simplifié · murs, portes et couverture radio</div></div><div class="map-info"><span data-floor-chip class="pill"></span><span class="pill">Vue de dessus</span></div></div>
   <div class="plan-wrap"><div id="plan" role="group" aria-label="Plan interactif : placer ou déplacer un équipement"></div></div>
   <div class="map-bottom"><div class="legend"><span><i class="swatch good"></i>Bonne</span><span><i class="swatch weak"></i>Faible</span><span><i class="swatch bad"></i>Insuffisante</span><span><i class="swatch tx-swatch"></i>Émetteur</span></div></div>
   <p class="hint" data-instruction></p>
  </section>
  <aside class="sidebar"><section class="summary card"><div class="summary-heading"><h2>Bilan du niveau</h2></div><div class="big-number" data-percent></div><div class="big-label">de zones suffisamment couvertes</div>
  <div class="meter" aria-hidden="true"><span class="good" data-bar-good></span><span class="weak" data-bar-weak></span><span class="bad" data-bar-bad></span></div>
  <div class="stat"><div class="label"><i class="swatch good"></i>Bonne couverture</div><strong data-good></strong></div>
  <div class="stat"><div class="label"><i class="swatch weak"></i>Couverture faible</div><strong data-weak></strong></div>
  <div class="stat"><div class="label"><i class="swatch bad"></i>Non couverte</div><strong data-bad></strong></div>
  <div class="footnote" data-sample></div></section><section class="tip"><h2>À observer</h2><p>La distance, les obstacles et les étages influencent la couverture. Modèle pédagogique simplifié.</p></section></aside>
 </div><section class="card diagnostic" data-diagnostic></section><p role="status" class="radio-status" data-status></p>`;
 root.prepend(style);
 const $=key=>root.querySelector("[data-"+key+"]"),panel=root.querySelector("#plan");
 const option=(value,label)=>Object.assign(document.createElement("option"),{value,textContent:label});
 const fill=(select,items,value)=>{select.replaceChildren(...items.map(([id,label])=>option(id,label)));select.value=value;};
 const text=(tag,value)=>Object.assign(document.createElement(tag),{textContent:value});
 const snapshot=()=>assembly.getSnapshot().registry;
 const current=()=>radio.getState();
 const notify=result=>{const failed=result?.roaming?.find(r=>!r.success);message=result?.success?(failed?.message??""):result?.message??"Action refusée.";render();};
 const levelLabel=i=>i===0?"RDC":"R+"+i;
 function el(cls,text,x,y){
 const n=document.createElement("div");n.className=cls;n.textContent=text??"";
 n.style.left=x/scenario.width*100+"%";n.style.top=y/scenario.height*100+"%";
 return n;
}
function planAreas(panel){
 const layer=document.createElement("div");layer.className="area-layer";
 for(const a of scenario.areas){
  const part=document.createElement("div");part.className="area "+a.type;
  part.style.left=a.x/scenario.width*100+"%";
  part.style.top=a.y/scenario.height*100+"%";
  part.style.width=a.width/scenario.width*100+"%";
  part.style.height=a.height/scenario.height*100+"%";
  layer.append(part);
 }
 panel.append(layer);
}
function coverageCanvas(panel,points,step){
 const canvas=document.createElement("canvas");canvas.className="coverage-canvas";
 const scale=8;
 canvas.width=Math.ceil(scenario.width*scale);canvas.height=Math.ceil(scenario.height*scale);
 const context=canvas.getContext("2d");
 const colors={bonne:"rgba(53,163,119,.52)",faible:"rgba(221,174,61,.48)",insuffisante:"rgba(200,101,105,.43)"};
 // Bords des cellules alignés sur les pixels réels du canvas :
 // aucun trait de séparation ni chevauchement semi-transparent.
 for(const point of points){
  const x0=Math.round((point.position.x-step/2)*scale);
  const y0=Math.round((point.position.y-step/2)*scale);
  const x1=Math.round((point.position.x+step/2)*scale);
  const y1=Math.round((point.position.y+step/2)*scale);
  context.fillStyle=colors[point.quality];
  context.fillRect(x0,y0,x1-x0,y1-y0);
 }
 panel.append(canvas);
}

function drawings(panel){
 const svg=document.createElementNS(NS,"svg");
 svg.setAttribute("viewBox",`0 0 ${scenario.width} ${scenario.height}`);
 svg.setAttribute("preserveAspectRatio","none");
 svg.classList.add("plan-lines");
 const make=(tag,attrs,cls)=>{const node=document.createElementNS(NS,tag);
  for(const [name,value] of Object.entries(attrs))node.setAttribute(name,String(value));
  if(cls)node.setAttribute("class",cls);svg.append(node);return node;};
 for(const a of scenario.areas){
  if(a.type==="building"||a.type==="officeWing"||a.type==="parking")
   make("rect",{x:a.x,y:a.y,width:a.width,height:a.height},"outline "+a.type);
 }
 for(const wall of scenario.walls)
  make("line",{x1:wall.x1,y1:wall.y1,x2:wall.x2,y2:wall.y2},"partition "+wall.material);
 if(scenario===scenarios.offices){
  // Portes des bureaux : vrais passages dans les segments de cloisons.
  for(const x of officeDoors){
   make("path",{d:`M ${x-1.05} 17 v -2.1 A 2.1 2.1 0 0 1 ${x+1.05} 17`},"door");
   make("path",{d:`M ${x+1.05} 25 v 2.1 A 2.1 2.1 0 0 1 ${x-1.05} 25`},"door");
  }
  make("path",{d:"M34 36 V32 A4 4 0 0 1 38 36"},"door entrance");
  // Escalier en U : deux volées, palier, marches et flèches.
  make("rect",{x:32.2,y:18,width:7.6,height:6},"stair-frame");
  make("rect",{x:35.7,y:18.3,width:.6,height:5.4},"stair-divider");
  for(let y=18.8;y<=22.7;y+=.78){
   make("line",{x1:32.6,y1:y,x2:35.35,y2:y},"stair-step");
   make("line",{x1:36.65,y1:y,x2:39.35,y2:y},"stair-step");
  }
  make("path",{d:"M33.85 23 V19.25 l-.65 .85 M33.85 19.25 l.65 .85 M38 19.25 V23 l-.65 -.85 M38 23 l.65 -.85"},"stair-arrow");
  make("rect",{x:32.6,y:23.15,width:6.75,height:.45},"stair-landing");
  // Quelques marquages pour que le parking soit immédiatement identifiable.
  for(let x=10;x<=62;x+=6)make("line",{x1:x,y1:37.5,x2:x,y2:41.3},"parking-mark");
 }else{
  for(let x=6;x<120;x+=10)make("line",{x1:x,y1:48,x2:x,y2:57},"parking-mark");
  make("line",{x1:0,y1:57,x2:120,y2:57},"parking-mark");
 }
 panel.append(svg);
 const labels=document.createElement("div");labels.className="plan-labels";
 if(scenario===scenarios.offices){
  labels.append(el("room-title", "BUREAUX",12,9));
  labels.append(el("room-title corridor-title","COULOIR",12,21));
  labels.append(el("room-title","PARKING",56,39));
  labels.append(el("room-title exterior-title","EXTÉRIEUR",36,3));
 }else{
  for(const a of scenario.areas){
   if(a.type==="outdoor")continue;
   const x=a.type==="officeWing"?10:a.x+a.width/2;
   const y=a.type==="officeWing"?28:a.y+a.height/2;
   labels.append(el("room-title",a.label,x,y));
  }
 }
 panel.append(labels);
}

 function renderEditor(registry,state){
  const area=$("plan-editor");area.hidden=!editing;
  if(!editing){area.replaceChildren();return;}
  const configured=state.plans.find(p=>p.buildingId===buildingId);
  const select=document.createElement("select");
  fill(select,Object.entries(scenarios).map(([id,p])=>[id,p.label]),template);
  select.onchange=()=>{template=select.value;render();};
  const label=text("label","Environnement");label.append(select);area.replaceChildren(label);
  const floors=[];
  for(let i=0;i<scenarios[template].levels;i++){
   const sel=document.createElement("select");
   const places=registry.places.filter(p=>placeWithin(registry,p.id,buildingId));
   fill(sel,[["","Choisir un lieu"],...places.map(p=>[p.id,p.name])],configured?.planId===template?configured.floors[i]:"");
   floors.push(sel);const lab=text("label",levelLabel(i));lab.append(sel);area.append(lab);
  }
  const save=text("button","Enregistrer");save.type="button";save.onclick=()=>{
   const r=radio.dispatch({type:"radio.plan.set",targetId:buildingId,params:{buildingId,planId:template,floors:floors.map(s=>s.value)}});
   if(r.success)editing=false;notify(r);
  };area.append(save);
 }
 function render(){
  const registry=snapshot(),state=current();
  if(buildingId&&!registry.places.some(p=>p.id===buildingId)||!buildingId&&state.plans.length===1)buildingId=state.plans[0]?.buildingId??"";
  fill($("building"),[["","Choisir un bâtiment"],...registry.places.map(p=>[p.id,p.name])],buildingId);
  const configured=state.plans.find(p=>p.buildingId===buildingId);
  $("edit").disabled=!buildingId||!radio.can("radio.plan.set",buildingId);
  renderEditor(registry,state);
  for(const key of ["workspace","diagnostic"])$(key).hidden=!configured;
  for(const key of ["floor","band","equipment","place","remove"])$(key).disabled=!configured;
  $("status").textContent=message||(!configured?"Aucun plan radio associé à ce bâtiment.":"");
  if(!configured)return;
  scenario=scenarios[configured.planId];if(floor>=scenario.levels)floor=0;
  fill($("floor"),Array.from({length:scenario.levels},(_,i)=>[String(i),levelLabel(i)]),String(floor));
  fill($("band"),Object.entries(WIFI_RADIO_OPTIONS).map(([id,p])=>[id,p.label]),band);
  const candidates=registry.assets.filter(a=>radioAssetKind(a)&&placeWithin(registry,a.placeId,configured.floors[floor]));
  if(!candidates.some(a=>a.id===selectedId)){selectedId=null;placing=false;}
  fill($("equipment"),[["","Choisir un équipement"],...candidates.map(a=>[a.id,a.name])],selectedId??"");
  const positioned=state.positions.filter(p=>p.buildingId===buildingId&&p.z===floor*3);
  const selected=positioned.find(p=>p.assetId===selectedId);
  $("place").disabled=!selectedId||!radio.can("radio.position.set",selectedId);
  $("place").textContent=placing?"Annuler le placement":selected?"Déplacer l’équipement":radioAssetKind(candidates.find(a=>a.id===selectedId))==="client"?"+ Placer le client":"+ Ajouter une borne";
  $("place").setAttribute("aria-pressed",String(placing));
  $("remove").disabled=!selected||!radio.can("radio.position.remove",selectedId);
  $("instruction").textContent=placing?"Clique sur le plan pour choisir son emplacement.":"Sélectionne un équipement dans la liste ou sur le plan.";
  panel.classList.toggle("placing",placing);
  const result=observeRadioCoverage({registry,state,buildingId,floor,band});
  if(!result.success){$("status").textContent=result.message;return;}
  panel.replaceChildren();panel.style.aspectRatio=scenario.width+"/"+scenario.height;
  planAreas(panel);if(result.accessPoints.some(p=>p.enabled&&p.radioEnabled))coverageCanvas(panel,result.coverage.points,scenario.step);
  drawings(panel);
  const byId=new Map(registry.assets.map(a=>[a.id,a]));
  for(const p of positioned){
   const asset=byId.get(p.assetId);if(!asset)continue;
   const ap=result.accessPoints.find(x=>x.id===asset.id);
   const marker=el("tx"+(selectedId===asset.id?" selected":"")+(ap?ap.enabled&&ap.radioEnabled?"":" inactive":" client"),asset.name,p.x,p.y);
   marker.dataset.assetId=asset.id;marker.setAttribute("role","button");marker.tabIndex=0;
   marker.setAttribute("aria-label","Sélectionner "+asset.name);marker.setAttribute("aria-pressed",String(selectedId===asset.id));
   const choose=()=>{selectedId=asset.id;placing=false;render();};
   marker.onclick=e=>{e.stopPropagation();choose();};marker.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();choose();}};panel.append(marker);
  }
  const counts={good:0,weak:0,bad:0};
  for(const p of result.coverage.points)counts[p.quality==="bonne"?"good":p.quality==="faible"?"weak":"bad"]++;
  $("title").textContent=scenario.label;$("floor-chip").textContent=levelLabel(floor);
  const total=result.coverage.totalCount,percentage=Math.round(result.coverage.coveredCount/Math.max(1,total)*100);
  $("percent").replaceChildren(document.createTextNode(String(percentage)),text("span","%"));
  for(const key of Object.keys(counts)){$(key).textContent=String(counts[key]);$("bar-"+key).style.width=(counts[key]/Math.max(1,total)*100)+"%";}
  $("sample").textContent="Points calculés : "+total;
  $("count").textContent=result.accessPoints.filter(p=>p.z===floor*3).length+" borne(s) sur cet étage · "+result.accessPoints.length+" au total";
  const diagnostic=$("diagnostic");
  diagnostic.replaceChildren(text("h2","Diagnostic des canaux"));
  for(const a of result.assignments)diagnostic.append(text("p",byId.get(a.apId)?.name+" : "+(a.mode==="automatic"?"Automatique ("+a.channel+")":String(a.channel))));
  for(const p of result.diagnostic.pairs)diagnostic.append(text("p",p.aName+" / "+p.bName+" : "+p.message));
  if(!result.assignments.length)diagnostic.append(text("p","Aucun canal opérationnel pour cette bande."));
  if(selected&&radioAssetKind(byId.get(selectedId))==="client"){
   for(const port of assembly.query({type:"network.interfaces",targetId:selectedId}).interfaces??[]){
    if(port.type!=="wifi")continue;
    const r=planRadioRoaming({registry,state,assetId:selectedId,portId:port.id});
    const actual=assembly.query({type:"network.wifi.association",targetId:selectedId,portId:port.id});
    const candidate=r.candidates?.find(c=>actual.success&&c.apId===actual.apId&&c.ssidId===actual.ssidId);
    if(candidate)diagnostic.append(text("p","Borne associée : "+candidate.apName+" · BSSID : "+candidate.bssid+" · "+candidate.rssi+" dBm"));
    else if(actual.success)diagnostic.append(text("p","Borne associée : "+(byId.get(actual.apId)?.name??actual.apId)+" · Signal non évalué"));
    else diagnostic.append(text("p","Wi-Fi non associé."));
   }
  }
 }
 $("building").onchange=()=>{buildingId=$("building").value;floor=0;selectedId=null;placing=false;editing=false;message="";render();};
 $("edit").onclick=()=>{editing=!editing;template=current().plans.find(p=>p.buildingId===buildingId)?.planId??"offices";render();};
 $("floor").onchange=()=>{floor=Number($("floor").value);selectedId=null;placing=false;render();};
 $("band").onchange=()=>{band=$("band").value;render();};
 $("equipment").onchange=()=>{selectedId=$("equipment").value||null;placing=false;render();};
 $("place").onclick=()=>{placing=!placing;render();};
 $("remove").onclick=()=>notify(radio.dispatch({type:"radio.position.remove",targetId:selectedId,params:{}}));
 panel.onclick=e=>{
  if(!placing||!selectedId||e.target.closest("[data-asset-id]"))return;
  const rect=panel.getBoundingClientRect();if(!rect.width||!rect.height)return;
  const x=Math.max(0,Math.min(scenario.width,(e.clientX-rect.left)/rect.width*scenario.width)),y=Math.max(0,Math.min(scenario.height,(e.clientY-rect.top)/rect.height*scenario.height));
  const result=radio.dispatch({type:"radio.position.set",targetId:selectedId,params:{assetId:selectedId,buildingId,x,y,z:floor*3}});
  if(result.success)placing=false;notify(result);
 };
 const unsub=assembly.subscribe(render);const unsubRadio=radio.subscribe?.(render);
 render();return {refresh:render,destroy(){unsub?.();unsubRadio?.();root.replaceChildren();root.classList.remove("wifi-coverage-v29");}};
}
