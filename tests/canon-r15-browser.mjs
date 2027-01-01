import {createRequire} from "node:module";
import {readFile,mkdir} from "node:fs/promises";
import assert from "node:assert/strict";
import {lab} from "./canon-lab.mjs";
import {fixture} from "./originals-fixture.mjs";
import {withOriginals} from "./originals-delivery.mjs";
const {chromium,firefox}=createRequire(import.meta.url)("playwright");
const root=new URL("../",import.meta.url);
const out=process.env.CAPTURES;
if(out)await mkdir(out,{recursive:true});
const names=["X","Facture.pdf","A-2027.pdf","B-2027.pdf","Facture_"+"0123456789".repeat(10)+".pdf"];
const h=lab("smtp",{},withOriginals);
const {mfc,pc}=h,port=a=>a.ports.find(p=>p.type==="ethernet-rj45").id;
for(const document of names)h.send("print.submit",{sourceAssetId:pc.id,sourcePortId:port(pc),targetPortId:port(mfc),document,pages:1});
const raw=h.save();
h.bank.destroy();
const html='<!doctype html><meta charset="utf-8">'+
 ["c2-parc-theme-v27","parc-ui-v1","printer-admin-ui-v1","mfc-admin-ui-v1","printer-window"].map(name=>'<link rel="stylesheet" href="/src/'+name+'.css">').join("")+
 '<body class="parc-ui"><div id="parc" style="max-width:1080px;margin:auto"><div class="r2-admin-content"></div></div></body>';
async function mount({raw,id,theme}){
 document.documentElement.dataset.ctpTheme=theme;
 const identityModule=await import("/vendor/identity-access-v1/identity-access-core.js");
 const {preparePark,resolveSmbCredential}=await import("/src/general-park-v28.js");
 const {createFunctionalHost}=await import("/src/functional-host-v26.js");
 const {mountAssemblyAdmin}=await import("/src/assembly-network-admin-ui-v1.js");
 const {scenario,initialAssembly}=preparePark({mode:"import",raw,identityModule});
 const bank=createFunctionalHost({scenario,initialAssembly,identityModule,resolveSmbCredential,authoring:true,scope:raw.scope,initialUsers:raw.users,can:()=>true,getContext:()=>({actorId:"user-4",provenance:"student"}),clock:()=>new Date().toISOString()});
 bank.restore(raw);
 mountAssemblyAdmin({root:document.querySelector(".r2-admin-content"),fixedAssetId:id,assembly:bank.assembly,commandId:()=>crypto.randomUUID()});
}
for(const engine of [chromium,firefox]){
 const name=engine.name();
 if(process.env.BROWSER&&name!==process.env.BROWSER)continue;
 const browser=await engine.launch({executablePath:process.env[name.toUpperCase()+"_PATH"]});
 try{for(const theme of ["light","dark"])for(const [width,height] of [[1366,768],[1920,1080]]){
  const page=await browser.newPage({viewport:{width,height},colorScheme:theme}),errors=[];
  page.on("pageerror",e=>errors.push(String(e)));
  const snap=async label=>{if(out)await page.screenshot({path:out+"/"+name+"-"+theme+"-"+width+"-"+label+".png"})};
  await page.route("**/*",async route=>{
   const url=new URL(route.request().url()),file=new URL(url.pathname.slice(1),root);
   if(url.origin!=="https://recette.test"||!file.href.startsWith(root.href))return route.abort();
   if(url.pathname==="/")return route.fulfill({contentType:"text/html",body:html});
   try{await route.fulfill({body:await readFile(file),contentType:file.pathname.endsWith(".css")?"text/css":"text/javascript"});}
   catch{await route.abort()}
  });
  await page.goto("https://recette.test/");
  const data=structuredClone(raw);
  const device=fixture(4).device;device.scanner=mfc.id;
  data.autonomous.definition.scanOriginals.devices=[device];
  delete data.assembly.modules.scanOriginals;
  await page.evaluate(mount,{raw:data,id:mfc.id,theme});
  const panel=page.locator("[data-canon]").first();
  const tap=label=>panel.getByRole("button",{name:label,exact:true}).first().click();
  const rows=panel.locator(".tasks .task");
  async function checkRows(label){
   await snap(label);
   const report=await rows.evaluateAll(nodes=>nodes.map(row=>{
    const span=row.firstElementChild,range=document.createRange();range.selectNodeContents(span);
    const box=row.parentElement.getBoundingClientRect();
    const rects=[...range.getClientRects()];
    return [span.innerText,rects.every(r=>r.left>=box.left&&r.right<=box.right&&r.top>=box.top&&r.bottom<=box.bottom)];
   }));
   assert.deepEqual(report.map(r=>r[0]).sort(),names.slice().sort());
   assert.ok(report.every(r=>r[1]),JSON.stringify(report));
  }
  await tap("Suivi statut/Annulation");
  await checkRows("file");
  for(const n of names){
   await rows.filter({hasText:n}).first().click();await tap("Annuler");await tap("Oui");
  }
  await tap("Journal des tâches");await checkRows("journal");
  assert.deepEqual(await rows.locator("span:last-child").allInnerTexts(),names.map(()=>"NG"));
  await rows.first().click();await tap("Détails");
  await panel.getByText(/Impression annulée/).waitFor();
  await snap("details");await tap("Fermer");await tap("Fermer");
  await page.click("[data-hardware-open]");
  const adf=page.locator('.pw-table [data-zone="adf"]');
  await snap("materiel");
  const visible=await adf.locator(".pw-original-sheet").evaluateAll(items=>items.map(b=>{
   const r=b.getBoundingClientRect(),p=b.parentElement.getBoundingClientRect();
   return r.left>=p.left&&r.right<=p.right&&r.top>=0&&r.bottom<=innerHeight&&b.contains(document.elementFromPoint(r.right-3,r.bottom-3));
  }));
  assert.deepEqual(visible,[true,true,true,true]);
  await adf.getByRole("button",{name:"Feuille 4",exact:true}).click();
  assert.equal(await adf.locator('.pw-original-sheet[aria-pressed=true]').count(),1);
  if(width===1366){
   await page.reload();
   const large=fixture(12).device;large.scanner=mfc.id;
   data.autonomous.definition.scanOriginals.devices=[large];
   await page.evaluate(mount,{raw:data,id:mfc.id,theme});
   await page.click("[data-hardware-open]");
   const last=adf.getByRole("button",{name:"Feuille 12",exact:true});
   await last.click();
   assert.equal(await last.getAttribute("aria-pressed"),"true");
   await page.locator(".pw-table").getByRole("button",{name:"Retourner la feuille",exact:true}).click();
   assert.equal(await last.getAttribute("data-face"),"ink");
   assert.equal(await adf.locator(".pw-original-sheet").count(),12);
  }
  assert.deepEqual(errors,[]);
  console.log("PASS",name,theme,width,height);
  await page.close();
 }}finally{await browser.close()}
}
