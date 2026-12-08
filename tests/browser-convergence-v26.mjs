import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {readFile} from "node:fs/promises";
import {ARCHIR_UI_VERSION} from "../src/archir-ui-v1.js";

const {chromium}=createRequire(import.meta.url)("playwright");
const base=process.env.CONVERGENCE_URL ?? "http://127.0.0.1:3000/recette-convergence-fonctionnelle-v26/banc.html";
const browser=await chromium.launch({
 ...(process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH} : {}),
 args:["--no-sandbox"]
});
const image=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAYAAACp8Z5+AAAAEUlEQVR4nGNgaPj/HwWTLgAAMG8n4SHrh5IAAAAASUVORK5CYII=","base64");
const png={name:"portrait.png",mimeType:"image/png",buffer:image};
const json=(name,raw)=>({name,mimeType:"application/json",buffer:Buffer.from(JSON.stringify(raw))});
try {
 for(const [colorScheme,viewport] of [["light",{width:1440,height:900}],["dark",{width:390,height:844}]]){
  const page=await browser.newPage({colorScheme,viewport,acceptDownloads:true});
  page.setDefaultTimeout(4500);
  const errors=[],failures=[],external=[],dialogs=[];
  page.on("pageerror",error=>errors.push(error.message));
  page.on("console",message=>{if(message.type()==="error")errors.push(message.text());});
  page.on("requestfailed",request=>failures.push(request.url()));
  page.on("response",response=>{if(response.status()>=400)failures.push(response.url());});
  page.on("request",request=>{if(/^https?:/.test(request.url())&&new URL(request.url()).origin!==new URL(base).origin)external.push(request.url());});
  page.on("dialog",async dialog=>{
   dialogs.push(dialog.message());
   if(dialog.type()==="prompt")await dialog.accept("https://example.test/fiche");
   else await dialog.accept();
  });
  const click=name=>page.getByRole("button",{name,exact:typeof name==="string"}).click();
  const nav=name=>page.getByRole("navigation",{name:"Navigation principale"}).getByRole("button",{name,exact:true}).click();
  const visible=selector=>selector.waitFor({state:"visible"});
  const noOverflow=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),await page.evaluate(()=>`${document.documentElement.scrollWidth}px / ${innerWidth}px`));
  const checked=async (name,value)=>assert.equal(await page.getByLabel(name,{exact:true}).isChecked(),value);

  const response=await page.goto(base);
  assert.equal(response.status(),200);
  await visible(page.getByRole("link",{name:"PC01",exact:true}));
  assert.equal(await page.locator("html").getAttribute("data-ctp-theme"),colorScheme==="dark"?"dark":"pure");
  assert.match(await page.getByText("V26 · 1.0.2").textContent(),/1\.0\.2/);
  assert.match(await page.evaluate(()=>window.Quill.version),/^2\./);
  await noOverflow();
  await nav("Architecture");
  await visible(page.getByRole("heading",{name:new RegExp("ArchirCore "+ARCHIR_UI_VERSION)}));
  await noOverflow();
  await nav("Parc");
  await page.getByRole("link",{name:"PC01",exact:true}).click();
  // Bureau natif du PC réel du banc, sans fixture de substitution.
  const bureau=page.getByText("Bureau Windows",{exact:true});
  await bureau.click();
  const desktop=page.locator(".c2win");
  await desktop.locator(".c2win-icons [data-app=ip-scanner]").click();
  await desktop.locator("[name=scan-range]").fill("192.168.10.21-22");
  await desktop.getByRole("button",{name:"Analyser",exact:true}).click();
  await visible(desktop.getByText(/Analyse terminée : 2 interface/));
  await desktop.locator("[data-close]").click();
  await desktop.locator(".c2win-icons [data-app=network-command]").click();
  await desktop.locator("[name=windows-network-command]").fill("arp -a");
  await desktop.getByRole("button",{name:"Exécuter",exact:true}).click();
  const arp=await desktop.getByRole("log").textContent();
  assert.match(arp,/192\.168\.10\.21/);
  assert.match(arp,/192\.168\.10\.22/);
  await desktop.locator("[data-close]").click();
  await bureau.click();
  await desktop.waitFor({state:"detached"});
  await page.getByLabel("Nom",{exact:true}).fill("PC01 brouillon");
  await click("Supprimer");
  await visible(page.getByText(/Débrancher tous les câbles/));
  assert.equal(await page.getByLabel("Nom",{exact:true}).inputValue(),"PC01 brouillon");
  await click("Annuler");
  await page.getByRole("checkbox",{name:/julie\.accueil@example\.test/i}).check();
  await click("Enregistrer");
  await click("Retour au parc");
  await nav("Utilisateurs");
  await page.getByRole("button",{name:"Bernard Julie",exact:true}).nth(1).click();
  await checked("PC01",true);
  await page.getByRole("checkbox",{name:"MOBILE01",exact:true}).uncheck();
  await page.getByLabel("Importer ou remplacer la photo").setInputFiles(png);
  await visible(page.getByText("Photo prête. Enregistrez la fiche."));
  await page.locator(".users-form").getByRole("button",{name:"Enregistrer",exact:true}).click();
  await visible(page.getByRole("img",{name:"Aperçu de la photo"}));
  await click("Ouvrir PC01");
  await visible(page.getByRole("heading",{name:"PC01",exact:true}));
  await nav("Utilisateurs");
  await page.getByRole("button",{name:"Bernard Julie",exact:true}).first().click();
  await click(/Consulter AGDLP/);
  await visible(page.getByText("Groupes effectifs du compte associé"));
  await nav("Tickets");
  await click("Accès au poste PC01");
  const requester=page.getByRole("button",{name:/^Demandeur :/});
  await requester.click();
  await page.getByRole("textbox",{name:"Rechercher demandeur"}).fill("julie");
  await visible(page.getByRole("button",{name:/julie\.accueil@example\.test/}));
  await page.getByRole("button",{name:/julie\.accueil@example\.test/}).click();
  await page.getByLabel("Périmètre").selectOption("user");
  await page.getByRole("button",{name:/^Équipement :/}).click();
  assert.equal(await page.getByRole("button",{name:/^MOBILE01/}).count(),0);
  await page.getByLabel("Périmètre").selectOption("all");
  await page.getByRole("button",{name:/^MOBILE01/}).click();

  const desc=page.getByRole("textbox",{name:"Description",exact:true});
  await desc.fill("Diagnostic enrichi");
  await desc.press("Control+a");
  await page.locator(".d3-signal-form .ql-bold").click();
  await click("Enregistrer le signalement");
  await visible(page.locator(".d3-signal-form .ql-editor strong").getByText("Diagnostic enrichi",{exact:true}));
  await click(/Prendre en charge/);
  const note=page.locator(".d3-note-add");
  const followup=note.getByRole("textbox",{name:"Suivi",exact:true});
  await followup.fill("Suivi vérifié");
  // L'éditeur reçoit une vraie image locale via le même champ que sa barre d'outils.
  await note.locator("input[type=file]").setInputFiles(png);
  await visible(note.locator('.ql-editor img[src^="data:image/png"]'));
  // Le presse-papiers HTML est assaini avant la conversion Quill.
  await followup.evaluate(node=>{
   const transfer=new DataTransfer();
   transfer.setData("text/html",'<span>Test collé</span><img src="https://example.test/trace.png"><a href="javascript:alert(1)"> lien</a>');
   node.dispatchEvent(new ClipboardEvent("paste",{clipboardData:transfer,bubbles:true,cancelable:true}));
  });
  assert.equal(await note.locator('.ql-editor img').count(),1);
  assert.equal(await note.locator('.ql-editor a').count(),0);
  await click("Ajouter un suivi");
  await visible(page.locator(".c2-editor-readonly .ql-editor img"));
  await click(/Mettre en attente/);
  await page.getByLabel("Motif",{exact:true}).fill("Pièce attendue");
  await page.getByRole("button",{name:"Mettre en attente",exact:true}).last().click();
  await click(/Reprendre/);
  await click(/Le problème est réglé/);
  await click(/Clôturer/);
  assert.equal(await page.getByRole("button",{name:/Modifier le suivi/}).count(),0);
  await noOverflow();

  await nav("Sauvegardes");
  const downloading=page.waitForEvent("download");
  await click("Exporter la sauvegarde");
  const download=await downloading;
  const saved=JSON.parse(await readFile(await download.path(),"utf8"));
  assert.equal(saved.format,"r2d3-functional-state");
  assert.equal(saved.users.users.find(u=>u.id==="user-3").photo.startsWith("data:image/webp"),true);
  assert.equal(saved.d3.tickets[0].description.ops[0].attributes.bold,true);
  assert.ok(saved.d3.tickets[0].notes[0].text.ops.some(op=>op.insert?.image?.startsWith("data:image/png")));
  const invalid=structuredClone(saved);
  invalid.d3.tickets[0].description={ops:[{insert:{image:"https://example.test/trace.png"}}]};
  const input=page.getByLabel("Restaurer un JSON");
  await input.setInputFiles(json("invalide.json",invalid));
  await visible(page.getByText(/Image locale encodée attendue/));
  await click("Réinitialiser");
  await visible(page.getByText("Banc réinitialisé."));
  await input.setInputFiles(json("sauvegarde.json",saved));
  await visible(page.getByText("Sauvegarde restaurée."));
  await nav("Tickets");
  await click("Accès au poste PC01");
  await visible(page.locator(".c2-editor-readonly .ql-editor strong").getByText("Diagnostic enrichi",{exact:true}));
  await visible(page.locator(".c2-editor-readonly .ql-editor img"));
  await page.getByLabel("Rôle du banc").selectOption("n2");
  assert.equal(await page.getByRole("button",{name:"Sauvegardes",exact:true}).count(),0);
  await noOverflow();
  await page.getByLabel("Thème").selectOption(colorScheme==="dark"?"pure":"dark");
  assert.equal(await page.locator("html").getAttribute("data-ctp-theme"),colorScheme==="dark"?"pure":"dark");
  assert.deepEqual(dialogs.filter(message=>message.includes("Abandonner")),[]);
  assert.deepEqual(errors,[]);
  assert.deepEqual(failures,[]);
  assert.deepEqual(external,[]);
  console.log(`Chromium ${viewport.width}×${viewport.height} ${colorScheme} — parcours complet, sans erreur HTTP/JS ni ressource externe`);
  await page.close();
 }
} finally { await browser.close(); }
