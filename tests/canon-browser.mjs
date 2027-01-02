import {withOriginals} from "./originals-delivery.mjs";
import { setup } from "./controlcenter4-fixture.mjs";
import { initialUsers } from "./fixtures/diagnostic-product-v29.mjs";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { resolve, sep } from "node:path";
import assert from "node:assert/strict";
const {
  chromium,
  firefox
} = createRequire(import.meta.url)("playwright");
import { fixture, targets, cloudLogin, smbLogin } from "./canon-fixture.mjs";
import { readCanonEvidence } from "../src/canon-evidence.js";
const brother = setup(1);
brother.scenario.controlCenter4.stations[0].goal.folder = 1;
const cases = [["brother", {
  pc: brother.pc,
  mfc: brother.imp
}], ...Object.keys(targets).map(k => [k, fixture(k)]), ["smtp", fixture("smtp"), "strict"], ["smtp", fixture("smtp", {
  confidentiality: "report"
}), "report"]];
const originals=Object.keys(targets).map(k=>{
  const data=withOriginals(fixture(k));
  const adf=data.raw.autonomous.definition.scanOriginals.devices[0].initial.adf;
  adf[0].up=adf[2].up="front";
  return [k,data,"originals"];
});
if(process.env.ORIGINALS_ONLY)cases.length=0;
cases.push(...originals);
for(const phase of ["options","reading","preview","writing"])cases.push(["usb_key",originals.find(x=>x[0]==="usb_key")[1],phase]);
const server = createServer((req, res) => {
  const path = resolve("." + req.url.split("?")[0]);
  if (!path.startsWith(process.cwd() + sep) || !/[.](css|js)$/.test(path)) {
    res.end("<!doctype html><meta charset=utf-8><div id='root'></div>");
    return;
  }
  try {
    res.setHeader("Content-Type", path.endsWith(".js") ? "text/javascript" : "text/css");
    res.end(readFileSync(path));
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
try {
  for (const engine of [firefox, chromium]) {
    if (process.env.BROWSER && process.env.BROWSER !== engine.name()) continue;
    const name = engine.name(),
      executablePath = process.env[name.toUpperCase() + "_PATH"];
    const browser = await engine.launch({
      executablePath,
      args: name === "chromium" ? ["--no-sandbox", "--disable-gpu"] : []
    });
    try {
      for (const dark of [false, true]) for (const [destination, {
        raw,
        pc,
        mfc,
        sessionId
      }, wrong] of cases) {
        const interruption=["options","reading","preview","writing"].includes(wrong);
        if(process.env.REMOVAL_ONLY&&!interruption)continue;
        if(process.env.DEST && process.env.DEST!==destination)continue;
        console.log(name, dark, destination, wrong ?? "nominal");
        const page = await browser.newPage({
          viewport: {
            width: 1024,
            height: 600
          }
        });
        page.setDefaultTimeout(10000);
        const errors = [];
        page.on("pageerror", e => {
          errors.push(String(e));
          console.error(e.message);
        });
        await page.goto("http://127.0.0.1:" + server.address().port + "/");
        await page.addStyleTag({
          url: "/src/windows-c2.css"
        });
        await page.addStyleTag({
          content: "body{margin:0}.c2win-desktop{height:540px!important}"
        });
        if (destination === "brother") {
          await page.evaluate(async ({
            scenario,
            pc,
            initialUsers,
            dark
          }) => {
            document.documentElement.dataset.ctpTheme = dark ? "dark" : "light";
            const {
              mountAssemblyDesktop
            } = await import("/src/assembly-desktop-ui-v1.js");
            const {
              createFunctionalHost
            } = await import("/src/functional-host-v26.js");
            const bank = window.bank = createFunctionalHost({
              scenario,
              initialUsers,
              authoring: true,
              storageV29: true,
              scope: {
                studentId: "test",
                tpId: "test"
              },
              can: () => true,
              getContext: () => ({
                actorId: "user-1",
                provenance: "student"
              }),
              clock: () => new Date().toISOString()
            });
            mountAssemblyDesktop({
              root: document.getElementById("root"),
              assembly: bank.assembly,
              assetId: pc.id,
              commandId: () => crypto.randomUUID()
            });
            window.result = () => bank.assembly.query({
              type: "winprint.ccState",
              targetId: pc.id
            }).assessment;
          }, {
            scenario: brother.scenario,
            pc,
            initialUsers,
            dark
          });
          const app = id => page.locator('.c2win-icons [data-app="' + id + '"]').click();
          const cc = label => page.locator("#modal").getByRole("button", {
            name: label,
            exact: true
          }).first().click();
          await app("controlcenter4");
          await page.locator("#file").click();
          await page.locator("#modal #type").selectOption({
            index: 6
          });
          await cc("Parcourir");
          await cc("Documents");
          await cc("Numérisation");
          await cc("Terminer");
          await cc("Fermer");
          await page.locator('button[data-action="close"].close').click();
          await app("scan-files");
          const win = page.locator("#root [data-canon]");
          const file = name => win.getByRole("button", {
            name,
            exact: typeof name === "string"
          }).first().click({
            timeout: 12000
          });
          await file("Explorateur de fichiers");
          await file("Documents");
          await file(/pdf/i);
          assert.equal(await page.evaluate(() => result().procedure), false);
          await file("›");
          assert.equal(await page.evaluate(() => result().procedure), true);
          assert.deepEqual(errors, []);
          await page.close();
          continue;
        }
        await page.evaluate(async ({
          raw,
          pc,
          mfc,
          dark,
          sessionId,
          destination,
          smbLogin,
          cloudLogin
        }) => {
          document.documentElement.dataset.ctpTheme = dark ? "dark" : "light";
          const identityModule = await import("/vendor/identity-access-v1/identity-access-core.js");
          const {
            mountAssemblyDesktop
          } = await import("/src/assembly-desktop-ui-v1.js");
          const {
            mountAssemblyAdmin
          } = await import("/src/assembly-network-admin-ui-v1.js");
          const {
            createFunctionalHost
          } = await import("/src/functional-host-v26.js");
          const {
            preparePark,
            resolveSmbCredential
          } = await import("/src/general-park-v28.js");
          const {
            scenario,
            initialAssembly
          } = preparePark({
            mode: "import",
            raw,
            identityModule
          });
          const bank = window.bank = createFunctionalHost({
            scenario,
            initialAssembly,
            identityModule,
            resolveSmbCredential,
            authoring: true,
            scope: raw.scope,
            initialUsers: raw.users,
            can: () => true,
            getContext: () => ({
              actorId: "user-4",
              provenance: "student"
            }),
            clock: () => new Date().toISOString()
          });
          bank.restore(raw);
          const assembly = bank.assembly,
            commandId = () => crypto.randomUUID();
          const send = (type, targetId, params) => assembly.dispatch({
            type,
            targetId,
            params,
            id: commandId(),
            commandVersion: 1
          });
          if (destination === "smb") send("scan.smb.authenticate", mfc.id, smbLogin);
          if (destination === "cloud") send("cloud.authenticate", pc.id, cloudLogin);
          mountAssemblyAdmin({
            root: document.body.appendChild(document.createElement("section")),
            assembly,
            commandId,
            fixedAssetId: mfc.id
          });
          mountAssemblyDesktop({
            root: document.getElementById("root"),
            assembly,
            assetId: pc.id,
            commandId,
            identityEnabled: true,
            fixedSessionId: sessionId
          });
        }, {
          raw,
          pc,
          mfc,
          dark,
          sessionId,
          destination,
          smbLogin,
          cloudLogin
        });
        const root = page.locator(".pw [data-canon]").first();
        const click = label => root.getByRole("button", {
          name: label,
          exact: true
        }).first().click({
          timeout: 12000
        });
        const row = i => root.locator(".fileRow").nth(i).click({
          timeout: 12000
        });
        if(destination==="smtp"&&!wrong){
          await page.evaluate(({pc,mfc})=>{
            const port=a=>bank.assembly.query({type:"asset.get",targetId:a.id}).asset.ports.find(p=>p.type==="ethernet-rj45").id;
            const run=(type,params)=>{const r=bank.assembly.dispatch({type,targetId:mfc.id,params,id:crypto.randomUUID(),commandVersion:1});if(!r.result?.success)throw Error(JSON.stringify(r));};
            for(const document of ["Un","Deux","Trois"])run("print.submit",{sourceAssetId:pc.id,sourcePortId:port(pc),targetPortId:port(mfc),document,pages:1});
            run("print.advance",{});
          },{pc,mfc});
          await click("Suivi statut/Annulation");
          const task=name=>root.locator(".task").filter({hasText:name});
          await task("Trois").click();await click("Interruption/Imp. priorit.");await click("Interrompre et imprimer");
          assert.match(await task("Trois").innerText(),/Impression/);
          await task("Deux").click();await click("Interruption/Imp. priorit.");await click("Impression avec priorité");
          assert.match(await root.locator(".task").nth(1).innerText(),/Deux/);
          await task("Deux").click();await click("Annuler");await click("Oui");
          await click("Journal des tâches");assert.equal(await task("Deux").locator("span:last-child").innerText(),"NG");
          await task("Deux").click();await click("Détails");
          await root.getByText(/Impression annulée/).waitFor();await click("Fermer");
          await click("Fermer");
        }
        if (destination === "usb_key") {
          await page.click('[data-hardware-open]');
          await page.locator(".pw-gestures").getByRole("button",{name:"Brancher",exact:true}).click();
          await click("Clé USB · Libre");
          await page.locator(".pw-hardware-window").getByText("Fermer",{exact:true}).click();
          if(!interruption){
            await click("Retirer support");await click("Supprimer");
            await page.click("[data-hardware-open]");
            await page.locator('.pw-gestures [data-action="removeKey:"]').click();
            if(wrong==="originals"){
              await page.locator(".pw-hardware-window").getByText("Fermer",{exact:true}).click();
              await click("OK");
              await page.click("[data-hardware-open]");
            }
            await page.locator('.pw-gestures [data-action="chooseKey:"]').click();
            await click("Clé USB · Libre");
            await page.locator(".pw-hardware-window").getByText("Fermer",{exact:true}).click();
            assert.equal(await root.getByText("Retirez le support mémoire.").count(),0);
            assert.equal(await root.getByRole("button",{name:"Retirer support",exact:true}).count(),1);
          }
          await click("Lire et mémoriser");
          await click("Support mémoire");
          await click("Clé USB");
          await click("Lire");
          if(interruption){
            await click("Options");
            if(wrong!=="options"){
              await click("Prévisualisation");await click("Fermer");
              await page.clock.install({time:new Date("2026-03-01T10:00:00Z")});
              await page.clock.pauseAt(new Date("2026-03-01T10:00:10Z"));
              await click("Début");
              if(wrong!=="reading")await page.clock.runFor(700);
              if(wrong==="writing")await click("Début mémo.");
              if(wrong==="preview")await root.getByText(/Prévisualisation ·/).waitFor();
            }
            await page.click('[data-hardware-open]');
            await page.locator(".pw-gestures [data-action^=removeKey]").click();
            await click("Retirer");
            if(wrong!=="options")await page.clock.runFor(2500);
            await root.getByText("Support retiré.",{exact:true}).first().waitFor();
            const states=await page.evaluate(()=>(bank.exportState().assembly.modules.canonScan??[]).flatMap(p=>p.jobs.map(j=>j.status)));
            assert.equal(states.length,wrong==="options"?0:1);
            assert.ok(states.every(status=>status==="failed"||status==="cancelled"));
            assert.deepEqual(errors,[]);
            await page.close();
            continue;
          }
        } else if (destination === "cloud") {
          await click("Cloud Connector");
          await root.locator("#pin").fill(cloudLogin.password);
          await root.locator(".runbar .green").click();
          await row(0);
          await click("Numériser ici");
        } else {
          if (destination === "smb") {
            await click("Lire et Envoyer");
            await click("Nouv. destinataire");
            await click("Fichier");
            await root.locator("#server").fill(smbLogin.server);
            await root.locator("#share").fill("Compta" + String.fromCharCode(92) + "bilite");
            await click("OK");
            await click("Début");
            await click("OK");
            assert.equal(await page.evaluate(() => bank.exportState().assembly.modules.canonScan[0].jobs[0].status), "failed");
          }
          if (wrong && wrong!=="originals") {
            await click("Lire et Envoyer");
            await click("Carnet d’adresses");
            await row(1);await click("OK");
            await click("Début");
            await click("OK");
          }
          await click("Lire et Envoyer");
          await click("Carnet d’adresses");
          await row(destination === "smtp" ? 0 : 2);await click("OK");
        }
        // Le premier essai SMB a entraîné les feuilles malgré le chemin refusé.
        if(wrong==="originals"&&destination==="smb"){
          await page.click('[data-hardware-open]');
          const hw=page.locator(".pw-table");
          await hw.locator('[data-zone="output"] .pw-original-line button').click();
          await hw.locator('[data-zone="adf"]').getByText("Déposer ici",{exact:true}).click();
          await page.locator(".pw-hardware-window").getByText("Fermer",{exact:true}).click();
        }
        await click("Options");
        await click("Prévisualisation");
        await click("Fermer");
        await click("Début");
        await click(destination === "usb_key" ? "Début mémo." : "Début envoi");
        await click("OK");
        if (destination === "usb_key") {
          await click("Retirer support");
          await click("Supprimer");
          await page.click('[data-hardware-open]');
          await page.locator('.pw-gestures [data-action="removeKey:"]').click();
          await page.locator(".pw-hardware-window").getByText("Fermer",{exact:true}).click();
          await click("OK");await click("OK");
          assert.equal(await root.getByRole("button",{name:"Retirer support",exact:true}).count(),0);
        }
        await page.locator('.c2win-icons [data-app="scan-files"]').click({
          timeout: 12000
        });
        const win = page.locator("#root [data-canon]");
        const file = name => win.getByRole("button", {
          name,
          exact: typeof name === "string"
        }).first().click({
          timeout: 12000
        });
        if (destination === "usb_key") {
          await file("Brancher une clé");
          await file("Clé USB");
          await file(/Clé USB/);
        }
        if (destination === "smtp") {
          await file("Outlook");
          await file(/Document numérisé/);
        }
        if (destination === "smb") {
          await file("Explorateur de fichiers");
          await file(targets.smb.path);
        }
        if (destination === "cloud") {
          await file("Cloud");
          await file("/Accueil");
        }
        await file(/Document.*pdf/);
        if(wrong==="originals"){
          const canvas=win.locator("canvas");
          await canvas.waitFor();
          const min=()=>canvas.evaluate(c=>{
            const x=c.getContext("2d").getImageData(0,0,c.width,c.height).data;
            let v=255;for(let i=0;i<x.length;i+=40)v=Math.min(v,x[i]);return v;
          });
          assert.ok(await min()<80);
          await file("Suivante");
          assert.ok(await min()>100);
          await file("Suivante");
          assert.ok(await min()<80);
          const details=await page.evaluate(()=>bank.exportState().pedagogicalTrace.entries.map(e=>e.r2?.detail033).filter(d=>d?.version===2));
          assert.deepEqual(details.filter(d=>d.operation==="canonView").map(d=>d.page),[1,2,3]);
          assert.ok(details.some(d=>d.operation==="canonSend"&&d.received));
          if(destination==="smtp"){
            await page.evaluate(async({pc,sessionId})=>{
              const {mountAssemblyOutlook}=await import("/src/assembly-outlook-ui-v1.js");
              const root=document.createElement("section");root.id="nativeMail";document.body.append(root);
              mountAssemblyOutlook({root,assembly:bank.assembly,assetId:pc.id,session:{id:sessionId},commandId:()=>crypto.randomUUID()});
            },{pc,sessionId});
            const mail=page.locator("#nativeMail");
            await mail.locator("[data-message]").filter({hasText:/Document numérisé/i}).first().click();
            await mail.locator('[data-action="preview-attachment"]').first().click();
            await mail.locator("dialog canvas").waitFor();
            await mail.getByRole("button",{name:"Suivante"}).click();
            await mail.getByText("Page 2 sur 3").waitFor();
          }
          assert.deepEqual(errors,[]);
          await page.close();
          continue;
        }
        await win.locator(".paper").waitFor({
          timeout: 3000
        });
        const trace = await page.evaluate(() => bank.exportState().pedagogicalTrace);
        const proof = readCanonEvidence(trace, {
          pc: pc.id,
          scanner: mfc.id,
          actorId: "user-4"
        });
        assert.equal(proof.technical, true, JSON.stringify(proof));
        assert.equal(proof.verified, true);
        assert.equal(proof.procedure, wrong !== "strict", JSON.stringify(proof));
        assert.equal(proof.disclosures.length, wrong ? 1 : 0);
        assert.deepEqual(errors, []);
        await page.close();
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  server.close();
}
