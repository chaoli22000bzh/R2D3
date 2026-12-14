import { catalog } from "./materials-catalog-v27.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
const { chromium } = createRequire(import.meta.url)("playwright");
const base =
  process.env.CONVERGENCE_GENERALE_URL ?? "http://127.0.0.1:3000/recette-convergence-generale-v27/";
const browser = await chromium.launch({
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [],
    failures = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("requestfailed", (request) => failures.push(request.url()));
  page.on("response", (response) => {
    if (response.status() >= 400) failures.push(response.url());
  });
  const nav = (name) =>
    page
      .getByRole("navigation", { name: "Navigation principale" })
      .getByRole("button", { name, exact: true })
      .click();
  const confirm = async (name) => {
    const dialog = page.locator(".c2-modal").getByRole("dialog");
    await dialog.getByRole("button", { name, exact: true }).click();
    await dialog.waitFor({ state: "detached" });
  };
  assert.equal((await page.goto(base)).status(), 200);
  await page.getByRole("link", { name: "PC01", exact: true }).waitFor();
  page.setDefaultTimeout(15000);
  await nav("Sauvegardes");
  await page.getByRole("button", { name: "Nouveau parc vide", exact: true }).click();
  await confirm("Charger");
  const button = (name) => page.getByRole("button", { name, exact: true });
  const link = (name) => page.getByRole("link", { name, exact: true });
  const save = async () => {
    await nav("Sauvegardes");
    const download = page.waitForEvent("download");
    await button("Exporter la sauvegarde").click();
    return readFile(await (await download).path());
  };
  const empty = JSON.parse(await save());
  assert.deepEqual(empty.assembly.modules.registry.assets, []);
  await nav("Parc");
  for (const [id, profile, type, , admin] of catalog) {
    console.log(id, profile);
    await page.getByRole("button", { name: /Nouvel équipement/ }).click();
    if(["M15","M16","M17"].includes(id)){
      const tile=page.locator('[data-profile-id="family:printer"]');
      assert.equal(await tile.count(),1);
      await tile.click();
      await page.getByLabel("Mode d’impression",{exact:true}).selectOption(id==="M15"?"mono":"color");
      await page.getByLabel("Scanner intégré",{exact:true}).selectOption(id==="M17"?"true":"false");
    }else await page.locator("[data-profile-id]").filter({ hasText: profile }).click();
    await page.getByLabel("Nom", { exact: true }).filter({ visible: true }).fill(id);
    if (type) await page.getByLabel("Type d’ordinateur").selectOption({ label: type });
    await button("Créer").click();
    await nav("Parc");
    await link(id).click();
    const control = button("Administration");
    if (admin) {
      if (await control.count()) {
        await control.click();
        const frame = page.locator(".r2-admin-window:visible");
        if (id === "M06") await frame.locator('[data-tab="networks"]').click();
        if(["M21","M22"].includes(id)){
          const title=id==="M21"?"Serveur DHCP":"Serveur DNS";
          await frame.getByRole("button",{name:"Installer "+title,exact:true}).click();
          await frame.getByRole("button",{name:"Administrer "+title,exact:true}).waitFor();
          if(id==="M21"){
            for(const [key,value] of [["Identifiant","lan"],["Début","192.168.1.10"],["Fin","192.168.1.20"]])
              await frame.getByLabel(key,{exact:true}).fill(value);
            await frame.getByRole("button",{name:"Ajouter la plage"}).click();
          }
        }
        const text = await frame.innerText();
        if (!admin.test(text)) failures.push([id, text.slice(0, 320)]);
        if (["M21", "M22"].includes(id)) {
          const toggle = frame.getByRole("button", { name: /^(Démarrer|Arrêter)$/ });
          const old = await toggle.innerText();
          assert.equal(old,"Démarrer");
          await toggle.click();
          await frame
            .getByRole("button", { name: old === "Démarrer" ? "Arrêter" : "Démarrer", exact: true })
            .waitFor();
        }
        if (["M21","M22"].includes(id)){
          const action=name=>frame.getByRole("button",{name,exact:true});
          const start=Date.now();
          await action("Redémarrer").click();
          await frame.getByText("Redémarrage en cours (3 s)",{exact:true}).waitFor();
          await action("Arrêter").waitFor();
          assert.ok(Date.now()-start>=3000);
          await action("Arrêter").click();
          await action("Démarrer").click();
          await action("Désinstaller").click();
          await confirm("Annuler");
          await action("Arrêter").waitFor();
          await action("Désinstaller").click();
          await confirm("Désinstaller");
          await action("Installer Serveur "+(id==="M21"?"DHCP":"DNS")).waitFor();
        }
        if (id === "M14") {
          assert.deepEqual(await frame.locator("[data-nc-tab]").allTextContents(), [
            "Réseau",
            "Caméra",
            "Informations",
            "Live",
          ]);
          await frame.locator('[data-nc-tab="live"]').click();
          await frame.locator(".nc-live-panel").waitFor();
        }
        if (["M15", "M16", "M17"].includes(id)) {
          const tabs = frame.locator(".mfc-tabs button,.r2-print-tabs button");
          assert.deepEqual(
            await tabs.allTextContents(),
            id === "M17" ? ["Impression", "Scanner", "Journal"] : ["Impression", "Journal"],
          );
          for (const tab of await tabs.all()) await tab.click();
        }
        await frame.getByRole("button", { name: "Fermer l’administration" }).click();
      } else failures.push(id + " administration absente");
    }
    if (id === "M07") {
      await page.locator("summary").filter({ hasText: "Composants" }).click();
      await page.locator('select[name="component-kind"]').selectOption("ram");
      const section = page.locator("details").filter({ has: page.locator('select[name="component-kind"]') });
      await section.locator('[name="quantite"]').fill("2");
      await section.locator('[name="capaciteGo"]').fill("16");
      await button("Ajouter le composant").click();
      await button("Modifier le composant").waitFor();
    }
    if (id === "M14" || id === "M17") {
      await page.locator("summary").filter({ hasText: "Composants" }).click();
      const section = page.locator("details").filter({ has: page.locator('select[name="component-kind"]') });
      assert.equal(await section.locator('[name="component-kind"]').inputValue(), id === "M14" ? "camera" : "scanner");
      if (id === "M14") {
        await section.locator('[name="resolution"]').selectOption("1080p");
        await section.locator('[name="microphone"]').selectOption("Oui");
        assert.equal(await section.getByRole("button", {name:"Retirer le composant"}).count(), 0);
      } else {
        await section.locator('[name="type"]').fill("Mixte");
        await section.locator('[name="adfFeuilles"]').fill("50");
        await section.locator('[name="rectoVerso"]').selectOption("Oui");
        await section.locator('[name="resolution"]').fill("600 dpi");
        await section.locator('[name="format"]').fill("A4 et A3");
      }
      await section.getByRole("button", { name: "Modifier le composant" }).click();
      await section.getByRole("button", { name: "Modifier le composant" }).waitFor();
    }
    if (type) {
      assert.equal(await page.locator("summary").filter({ hasText: "Composants" }).count(), 1, id);
      assert.equal(await page.locator("summary").filter({hasText:"Bureau Windows"}).count(),0,id);
      await page.locator(".r2-detail-header").getByRole("button",{name:"Administration",exact:true}).click();
      const computerDialog=page.locator(".r2-admin-window:visible");
      await computerDialog.locator('[data-computer-admin="desktop"]').click();
      if(["M11","M12"].includes(id)){
        await computerDialog.getByText(id==="M11"?"Android · Smartphone":"Android · Tablette",{exact:true}).waitFor();
        assert.equal(await computerDialog.locator(".c2win-desktop").count(),0);
      }else{
        await computerDialog.locator(".c2win-desktop").waitFor();
        assert.ok((await computerDialog.innerText()).includes(type==="Serveur"?"Windows Server":"Windows 11"),id);
      }
      await computerDialog.locator('[data-computer-admin="network"]').click();
      await computerDialog.locator('[data-computer-admin-panel="network"]:visible').waitFor();
      await computerDialog.getByRole("button",{name:"Fermer l’administration"}).click();
    }
    await nav("Parc");
  }
  await nav("Bibliothèque de profils");
  await button("+ Nouveau profil").click();
  await page.getByLabel("Nouveau profil", { exact: true }).fill("Capteur local");
  await button("Créer le profil").click();
  await nav("Parc");
  await page.getByRole("button", { name: /Nouvel équipement/ }).click();
  await page.locator("[data-profile-id]").filter({ hasText: "Capteur local" }).click();
  await page.getByLabel("Nom", { exact: true }).filter({ visible: true }).fill("M20");
  await button("Créer").click();
  await nav("Parc");
  await link("M20").waitFor();
  const data = await save();
  const registry = (raw) => JSON.parse(raw).assembly.modules.registry;
  for (const [id, , type] of catalog) {
    const a = registry(data).assets.find((x) => x.name === id);
    assert.ok(a?.ports.length, id);
    if (type) assert.equal(a.values.type_ordinateur, type);
    if (id === "M07") {
      assert.equal(a.ramModules[0].quantite, 2);
      assert.equal(a.ramModules[0].capaciteGo, 16);
    }
    if (id === "M14") {
      assert.equal(a.netCamera.resolution, "1080p");
      assert.equal(a.netCamera.microphone, true);
    }
    if (id === "M17") {
      assert.equal(a.scanner.type, "Mixte");
      assert.equal(a.scanner.adfFeuilles, 50);
      assert.equal(a.scanner.rectoVerso, true);
      assert.equal(a.scanner.resolution, "600 dpi");
      assert.equal(a.scanner.format, "A4 et A3");
    }
  }
  await button("Nouveau parc vide").click();
  await confirm("Charger");
  await nav("Sauvegardes");
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: "materiels.json", mimeType: "application/json", buffer: data });
  await confirm("Restaurer");
  for (const [id] of catalog) await link(id).waitFor();
  await link("M20").waitFor();
  assert.deepEqual(registry(await save()), registry(data));
  await nav("Architecture");
  for (const view of ["Physique", "Géographique", "VLAN", "IPv4", "VPN"]) {
    await button(view).click();
    await page
      .getByText(new RegExp("ArchirCore .*Vue " + view, "i"))
      .first()
      .waitFor();
  }
  assert.deepEqual([...errors, ...failures], []);
} finally {
  await browser.close();
}
