import test from "node:test";
import assert from "node:assert/strict";
import {fixture} from "./originals-fixture.mjs";
import {createAssembly} from "../src/assembly-v1.js";
import {createFunctionalHost} from "../src/functional-host-v26.js";
import {initialUsers} from "./fixtures/diagnostic-product-v29.mjs";
import {exportAutonomousPark,preparePark} from "../src/general-park-v28.js";

function lab(t,scenario,raw,provenance="student"){
  let actorId="user-1";
  const bank=createFunctionalHost({
    scenario,authoring:true,storageV29:true,initialUsers:raw?.users??initialUsers,
    scope:raw?.scope??{studentId:"test",tpId:"test"},can:()=>true,
    getContext:()=>({actorId,provenance}),clock:()=>new Date().toISOString()
  });
  t.after(()=>bank.destroy());
  if(raw)bank.restore(raw);
  const targetId=scenario.scanOriginals.devices[0].scanner;
  const read=()=>bank.assembly.query({type:"winprint.originals",targetId});
  const save=()=>JSON.parse(JSON.stringify(exportAutonomousPark(bank,scenario)));
  const send=(params,type="winprint.originals")=>bank.assembly.dispatch({
    type,commandVersion:1,id:crypto.randomUUID(),targetId,params
  });
  const act=(action,source,sheet=null,to)=>send({action,source,sheet,revision:read().revision,...(to?{to}:{})}).result;
  return {bank,read,save,send,act,as:id=>{actorId=id}};
}
test("O1 • identité, ordre de pile, vitre et récupération sans duplication",t=>{
 const {scenario,device}=fixture(), h=lab(t,scenario);
 assert.equal(h.read().capabilities.adfReadSide,"up");
 assert.ok(h.act("move","adf","s1","plate").success);
 assert.equal(h.act("move","adf","s2","plate").success,false);
 assert.equal(h.act("move","adf",null,"output").success,false);
 assert.equal(h.act("flip","plate").detail033.after.plate[0],1);
 assert.ok(h.act("move","plate",null,"desk").success);
 assert.deepEqual(h.act("flip","adf").detail033.after.adf,[3,2]);
 assert.deepEqual(h.act("reverse","adf").detail033.after.adf,[2,3]);
 assert.ok(h.act("move","adf",null,"desk").success);
 assert.ok(h.act("earlier","desk","s2").success);
 assert.ok(h.act("later","desk","s2").success);
 assert.deepEqual(h.act("move","desk",null,"adf").detail033.after.adf,[1,2,3]);
 assert.deepEqual(h.save().autonomous.definition.scanOriginals.devices[0],device);
 assert.equal(device.initial.adf[0].up,"back");
});
test("O1 • gestes de deux acteurs, refus et reprise autonome JSON",t=>{
 const {scenario}=fixture(), h=lab(t,scenario);
 h.as("user-2");
 h.act("move","adf","s1","plate");
 h.as("user-1");
 h.act("flip","plate");
 const snapshot=h.read();
 assert.equal(h.send({action:"flip",source:"plate",sheet:null,revision:0}).result.code,"original_stale");
 assert.equal(h.send({action:"flip",source:"plate",sheet:null,revision:2,actorId:"user-2"}).result.success,false);
 assert.deepEqual(h.read(),snapshot);
 const raw=h.save(),rows=raw.pedagogicalTrace.entries;
 assert.equal(rows.length,4);
 for(const [i,e] of rows.entries()){
   const d=e.r2.detail033;
   assert.equal(d.version,2);
   assert.equal(d.actorId,e.context.actorId);
   assert.equal(d.actorId,i?"user-1":"user-2");
   assert.equal(d.changed,i<2);
   if(i>=2)assert.deepEqual(d.before,d.after);
 }
 const restored=lab(t,preparePark({mode:"import",raw,storageV29:true}).scenario,raw);
 assert.deepEqual(restored.read(),snapshot);
 assert.deepEqual(restored.save().pedagogicalTrace,raw.pedagogicalTrace);
 assert.deepEqual(restored.act("move","plate",null,"desk").detail033.after.desk,[1]);
 assert.deepEqual(h.read(),snapshot);
});
for(const n of [0,1,100,101])test("O1 • limite ADF "+n,t=>{
 const {scenario}=fixture(n);
 if(n>100)return assert.throws(()=>createAssembly({scenario}),/capacité/);
 const h=lab(t,scenario);
 assert.equal(h.read().positions.adf.length,n);
 assert.equal(h.act("flip","adf").success,n!==0);
 assert.equal(h.save().pedagogicalTrace.entries[0].r2.detail033.after.adf.length,n);
});
test("O1 • capacité réglable, récupération de sortie, vitre seule",t=>{
 const {scenario,device,mfc}=fixture(3,1);
 device.initial.output=device.initial.adf.splice(1);
 const h=lab(t,scenario);
 assert.equal(h.act("move","output",null,"adf").success,false);
 assert.ok(h.act("move","output",null,"desk").success);
 mfc.scanner.type="À plat";mfc.scanner.adfFeuilles=0;
 device.settings.source="plate";
 device.initial.desk=[...device.initial.adf,...device.initial.output];
 device.initial.adf=[];device.initial.output=[];
 const g=lab(t,scenario);
 assert.equal(g.act("move","desk","s1","adf").success,false);
 assert.equal(g.act("move","desk","s1","plate").success,true);
});
test("O1 • contrat strict et restauration atomique",t=>{
 const {scenario}=fixture(),h=lab(t,scenario);
 h.act("flip","adf");
 for(const edit of [
  d=>d.initial.adf.pop(),d=>d.initial.adf.push(d.initial.adf[0]),d=>d.initial.adf[0].up="side",
  d=>d.initial.plate=[],d=>d.sheets[0].front="../test",d=>d.settings.dpi=1200,
  d=>d.settings.source="usb",d=>d.adfReadSide="down",d=>d.settings.format="doc",d=>d.scanner="missing"
 ]){
  const copy=structuredClone(scenario);edit(copy.scanOriginals.devices[0]);
  assert.throws(()=>createAssembly({scenario:copy}),/Originaux/);
 }
 const before=h.read(),broken=h.save();
 broken.assembly.modules.scanOriginals.devices[0].positions.adf.pop();
 assert.throws(()=>h.bank.restore(broken),/Originaux/);
 assert.deepEqual(h.read(),before);
});
test("O1 • ancien parc sans activation et modèle à sens explicite",()=>{
 const {scenario,device,mfc}=fixture();
 mfc.model="Autre";assert.throws(()=>createAssembly({scenario}),/sens/);
 device.adfReadSide="down";
 const active=createAssembly({scenario});
 assert.equal(active.query({type:"winprint.originals",targetId:mfc.id}).capabilities.adfReadSide,"down");
 delete scenario.scanOriginals;
 const legacy=createAssembly({scenario}), savedState=legacy.exportState();
 assert.ok(!Object.hasOwn(savedState.modules,"scanOriginals"));
 assert.deepEqual(createAssembly({scenario,savedState}).exportState(),savedState);
 assert.throws(()=>createAssembly({scenario,savedState:active.exportState()}),/définition absente/);
});
test("O1 • aucune attribution élève pour un automatisme ou un acteur simulé",t=>{
 for(const origin of ["system","simulated"]){
  const h=lab(t,fixture().scenario,null,origin);
  assert.ok(h.act("flip","adf").success);
  const raw=h.save(), e=raw.pedagogicalTrace.entries[0];
  assert.equal(e.context.provenance,origin);
  assert.equal(e.r2.detail033.actorId,null);
  delete raw.assembly.modules.scanOriginals;
  assert.throws(()=>h.bank.restore(raw),/état physique manquant/);
  assert.equal(h.read().revision,1);
 }
});
test("O1 • aucune lecture fictive par les anciennes commandes",t=>{
 const h=lab(t,fixture().scenario),before=h.read();
 for(const type of ["winprint.ccOriginal","winprint.canonOriginal","scan.submit","winprint.canonStart"]){
  const r=h.send({},type);
  assert.ok(!r.result?.success);
  assert.deepEqual(h.read(),before);
 }
});
test("O9 • orientation, ordre, emplacement ou révision contradictoires : reprise atomique",t=>{
 const {scenario}=fixture(), h=lab(t,scenario);
 h.act("flip","adf");
 const raw=h.save();
 for(const edit of [
  d=>d.positions.adf[0].up="back",
  d=>d.positions.adf.reverse(),
  d=>d.positions.plate=d.positions.adf.pop(),
  d=>d.revision++,
  d=>d.revision--
 ]){
  const copy=structuredClone(raw);
  edit(copy.assembly.modules.scanOriginals.devices[0]);
  assert.throws(()=>preparePark({mode:"import",raw:copy,storageV29:true}),/continuité/);
  assert.throws(()=>h.bank.restore(copy),/continuité/);
  assert.deepEqual(h.save(),raw);
 }
 assert.equal(h.act("flip","adf").detail033.before.revision,1);
});
test("O9 • plafond réel atteint, reprise et geste suivant, refus limité sans changement",t=>{
 const {scenario}=fixture(100),h=lab(t,scenario);
 for(let i=0;i<80;i++)h.act("flip","adf");
 const raw=h.save();
 assert.ok(raw.pedagogicalTrace.entries.at(-1).r2.limite);
 const resumed=lab(t,preparePark({mode:"import",raw,storageV29:true}).scenario,raw);
 assert.deepEqual(resumed.read(),h.read());
 assert.equal(resumed.act("flip","adf").detail033.after.revision,81);
 const other=lab(t,scenario);
 other.act("flip","adf");
 other.act("move","adf",null,"plate");
 const refused=other.save();
 refused.pedagogicalTrace.entries.at(-1).r2={v:1,limite:true};
 other.bank.restore(refused);
 refused.assembly.modules.scanOriginals.devices[0].positions.adf[0].up="back";
 assert.throws(()=>other.bank.restore(refused),/continuité/);
});
test("O9 • continuité entre gestes et révision après détail limité",t=>{
 const {scenario}=fixture(), h=lab(t,scenario);
 h.act("flip","adf");
 h.act("move","adf","s1","plate");
 const raw=h.save(),last=raw.pedagogicalTrace.entries.at(-1);
 last.r2.detail033.before.adf.reverse();
 assert.throws(()=>h.bank.restore(raw),/continuité/);
 last.r2={v:1,limite:true};
 h.bank.restore(raw);
 raw.assembly.modules.scanOriginals.devices[0].revision=1;
 assert.throws(()=>h.bank.restore(raw),/continuité/);
});

function readPages(h,settings={},revision=h.read().revision){
 return h.send({revision,settings:{...h.read().settings,...settings}},"winprint.acquire").result;
}
test("O2 • trois mêmes bons, essai comparatif puis correction et reprise",t=>{
 const {scenario,device}=fixture(),h=lab(t,scenario);
 const initial=readPages(h);
 assert.ok(initial.success);
 assert.deepEqual(initial.detail033.pages,[-1,-2,-3]);
 assert.deepEqual(initial.detail033.quality,Array(3).fill("showThrough"));
 assert.deepEqual(initial.detail033.automatic.feed,[-1,-2,-3]);
 assert.equal(h.read().positions.adf.length,0);
 assert.deepEqual(h.read().positions.output,device.initial.adf);
 assert.equal(readPages(h).code,"adf_empty");
 h.act("move","output","s1","plate");
 assert.deepEqual(h.read().document.pages.map(p=>p.face),[-1,-2,-3]);
 assert.deepEqual(readPages(h,{source:"plate"}).detail033.pages,[1]);
 assert.equal(h.read().positions.plate.sheet,"s1");
 h.act("move","plate",null,"desk");
 h.act("move","output",null,"desk");
 h.act("flip","desk");
 h.act("reverse","desk");
 h.act("move","desk",null,"adf");
 h.as("user-2");
 assert.deepEqual(readPages(h).detail033.pages,[1,2,3]);
 const saved=h.save(),proof=saved.pedagogicalTrace.entries.at(-1).r2.detail033;
 assert.equal(proof.actorId,"user-2");
 assert.deepEqual(proof.quality,Array(3).fill("readable"));
 assert.equal(proof.version,2);
 assert.equal(proof.operation,"acquire");
 assert.equal(saved.pedagogicalTrace.entries.length,10);
 assert.deepEqual(lab(t,preparePark({mode:"import",raw:saved,storageV29:true}).scenario,saved).read(),h.read());
 for(const mutate of [s=>s.last.input.reverse(),s=>s.last.settings.dpi=600,s=>s.positions.output.reverse(),s=>delete s.last]){
  const broken=structuredClone(saved);
  mutate(broken.assembly.modules.scanOriginals.devices[0]);
  assert.throws(()=>h.bank.restore(broken),/continuité/);
  assert.deepEqual(h.save(),saved);
 }
});
test("O2 • vitre vide, face vers le haut, recto verso et pages réellement vierges",t=>{
 const {scenario,device}=fixture();
 device.sheets[0].back="annexe";
 device.sheets[2].front=null;
 const h=lab(t,scenario);
 assert.deepEqual(readPages(h,{source:"plate"}).detail033.pages,[0]);
 assert.equal(h.read().document.pages[0].quality,"blank");
 h.act("move","adf","s2","plate");
 h.act("flip","plate");
 assert.deepEqual(readPages(h,{source:"plate"}).detail033.quality,["showThrough"]);
 const d=readPages(h,{sides:"Recto verso"}).detail033;
 assert.deepEqual(d.pages,[-1,1,-3,3]);
 assert.deepEqual(h.read().document.pages.map(p=>p.ref),["annexe","bl-1042",null,null]);
 assert.equal(h.read().positions.plate.sheet,"s2");
 assert.equal(h.read().positions.output.length,2);
});
test("O2 • sens inverse, refus matériel, révision périmée et réglages invalides",t=>{
 const {scenario,mfc,device}=fixture();
 mfc.model="Autre";device.adfReadSide="down";mfc.scanner.rectoVerso=false;
 const h=lab(t,scenario), before=h.read();
 for(const settings of [{sides:"Recto verso"},{dpi:1200},{source:"plate",sides:"Recto verso"},{actorId:"user-2"}]){
   assert.equal(readPages(h,settings).code,"scan_settings");
   assert.deepEqual(h.read(),before);
 }
 assert.equal(readPages(h,{},9).code,"original_stale");
 assert.deepEqual(readPages(h).detail033.pages,[1,2,3]);
 mfc.poweredOn=false;
 const off=lab(t,scenario);
 assert.equal(readPages(off).code,"scanner_offline");
 assert.deepEqual(off.read().positions,before.positions);
});
test("O2 • cent feuilles recto verso, trace complète et restauration",t=>{
 const {scenario}=fixture(100),h=lab(t,scenario);
 readPages(h,{sides:"Recto verso"});
 const raw=h.save();
 assert.equal(raw.pedagogicalTrace.entries[0].r2.detail033.pages.length,200);
 assert.equal(lab(t,scenario,raw).read().document.pages.length,200);
});
test("O2 • aperçu indépendant, catalogue paramétrable et contrôle du document sauvegardé",t=>{
 const {scenario,device}=fixture(1);
 device.documents[0].title="Inventaire";
 const h=lab(t,scenario);
 readPages(h);
 const doc=h.read().document;
 assert.equal(doc.pages[0].content.title,"Inventaire");
 doc.pages[0].content.title="Modifié";
 assert.equal(h.read().document.pages[0].content.title,"Inventaire");
 for(const edit of [d=>d.quality[0]="readable",d=>d.pages[0]=1,d=>d.automatic.feed=[]]){
  const raw=h.save();edit(raw.pedagogicalTrace.entries[0].r2.detail033);
  assert.throws(()=>h.bank.restore(raw),/continuité du document/);
 }
 device.documents.push(device.documents[0]);
 assert.throws(()=>createAssembly({scenario}),/document/);
});
test("O2 • lecture après saturation réelle, ancienne copie O1 et reprise après récupération",t=>{
 const {scenario,device}=fixture(100);
 delete device.documents;
 const h=lab(t,scenario);
 for(let i=0;i<80;i++)h.act("flip","adf");
 const resumed=lab(t,scenario,h.save());
 assert.ok(readPages(resumed).success);
 assert.equal(resumed.save().pedagogicalTrace.entries.at(-1).r2.limite,true);
 resumed.act("move","output",null,"desk");
 const next=lab(t,scenario,resumed.save());
 assert.deepEqual(next.read().document,resumed.read().document);
 assert.equal(next.read().positions.desk.length,100);
});

test("O11 • chaque acquisition reste contrôlée après une deuxième lecture",t=>{
 const {scenario}=fixture(), h=lab(t,scenario);
 readPages(h,{sides:"Recto verso"});
 readPages(h,{source:"plate"});
 const raw=h.save();
 h.bank.restore(raw);
 for(const edit of [d=>d.pages.reverse(),d=>d.quality[0]="readable",
    d=>d.automatic.feed.reverse(),d=>delete d.pages,d=>d.settings.sides="Recto"]){
  const copy=structuredClone(raw);
  edit(copy.pedagogicalTrace.entries[0].r2.detail033);
  assert.throws(()=>h.bank.restore(copy),/continuité/);
  assert.throws(()=>preparePark({mode:"import",raw:copy,storageV29:true}),/continuité/);
  assert.deepEqual(h.save(),raw);
 }
});
test("O12 • les feuilles déjà en sortie précèdent le lot entraîné dans son ordre",t=>{
 const {scenario,device}=fixture(4);
 device.initial.output=device.initial.adf.splice(0,2);
 const h=lab(t,scenario);
 assert.deepEqual(readPages(h).detail033.after.output,[-1,-2,-3,-4]);
 const raw=h.save();
 h.bank.restore(raw);
 for(const order of [[1,0,2,3],[0,1,3,2],[2,3,0,1]]){
  const copy=structuredClone(raw), proof=copy.pedagogicalTrace.entries[0].r2.detail033;
  const pos=copy.assembly.modules.scanOriginals.devices[0].positions;
  proof.after.output=order.map(i=>proof.after.output[i]);
  pos.output=order.map(i=>pos.output[i]);
  assert.throws(()=>h.bank.restore(copy),/continuité/);
  assert.throws(()=>preparePark({mode:"import",raw:copy,storageV29:true}),/continuité/);
  assert.deepEqual(h.save(),raw);
 }
});
test("O12 • la vitre ne déplace aucune feuille, même lors d'une lecture à vide",t=>{
 const {scenario}=fixture(),h=lab(t,scenario);
 readPages(h,{source:"plate"});
 const raw=h.save();
 raw.pedagogicalTrace.entries[0].r2.detail033.after.adf.reverse();
 raw.assembly.modules.scanOriginals.devices[0].positions.adf.reverse();
 assert.throws(()=>h.bank.restore(raw),/continuité/);
});
test("O11/O12 • une lecture limitée ne masque pas une contradiction antérieure",t=>{
 const {scenario}=fixture(100),h=lab(t,scenario);
 readPages(h);
 for(let i=0;i<80;i++)h.act("flip","output");
 readPages(h,{source:"plate"});
 const raw=h.save();
 assert.ok(raw.pedagogicalTrace.entries.at(-1).r2.limite);
 h.bank.restore(raw);
 const corrupted=structuredClone(raw);
 corrupted.pedagogicalTrace.entries[0].r2.detail033.quality[0]="blank";
 assert.throws(()=>h.bank.restore(corrupted),/continuité/);
 assert.deepEqual(h.save(),raw);
});
