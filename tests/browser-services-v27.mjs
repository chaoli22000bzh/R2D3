import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import { agency, directory, openAgency, url, email, password } from "./agency-v27.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const base =
  process.env.CONVERGENCE_GENERALE_URL ?? "http://127.0.0.1:3000/recette-convergence-generale-v27/";
const h = agency();
const { sessionId } = directory(h);
const sender = "scan@agence.test";
h.send("scan.smtp.configure", h.mfc, {
  email: sender,
  host: "smtp.agence.test",
  port: "587",
  security: "starttls",
  username: sender,
  password,
});
h.send("scan.submit", h.mfc, { destination: "smtp", document: "contrat.pdf", to: email });
h.send("cloud.authenticate", h.mfc, { url, login: "lea", password });
h.send("scan.submit", h.mfc, { destination: "cloud", document: "dossier.pdf", folderId: "folder-1" });
const state = h.bank.exportState();
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("requestfailed", (r) => errors.push(r.url()));
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const nav = (name) =>
    page
      .getByRole("navigation", { name: "Navigation principale" })
      .getByRole("button", { name, exact: true });
  const link = (name) => page.getByRole("link", { name, exact: true });
  const restore = async (buffer) => {
    await nav("Sauvegardes").click();
    await page
      .locator("input[type=file]")
      .setInputFiles({ name: "agence.json", mimeType: "application/json", buffer });
    await page.getByRole("dialog").getByRole("button", { name: "Restaurer" }).click();
    await link("PC-ACCUEIL").waitFor();
  };
  assert.equal((await page.goto(base)).status(), 200);
  await link("PC01").waitFor();
  await restore(Buffer.from(JSON.stringify(state)));
  await link("PC-ACCUEIL").click();
  await page.getByText("Utilisateurs du parc : Léa Roux", { exact: true }).waitFor();
  await page.locator(".r2-detail-header").getByRole("button",{name:"Administration",exact:true}).click();
  await page.locator('.r2-admin-window:visible [data-computer-admin="desktop"]').click();
  await page.getByLabel("Session active").selectOption(sessionId);
  await page.getByText("En service · lea", { exact: true }).waitFor();
  await button(">_ Invite de commandes").dblclick();
  const input = page.getByLabel("Commande Windows");
  const terminal = page.locator(".c2win-terminal pre");
  for (const [cmd, result] of [
    ["ipconfig /all", "192.168.10.100"],
    ["nslookup cloud.agence.test", "Nom :    cloud.agence.test\nAddress:  192.168.10.4"],
    ["ping 192.168.10.5", "Réponse de 192.168.10.5."],
    ["arp -a", "192.168.10.5"],
  ]) {
    const before = await terminal.innerText();
    await input.fill(cmd);
    await input.press("Enter");
    await terminal.filter({ hasText: result }).waitFor();
    assert.ok((await terminal.innerText()).slice(before.length).includes(result), cmd);
  }
  await input.press("ArrowUp");
  assert.equal(await input.inputValue(), "arp -a");
  await page.locator(".r2-admin-window:visible").getByRole("button",{name:"Fermer l’administration"}).click();
  await nav("Cloud").click();
  assert.equal(await page.locator("[name=cloud-pc]").inputValue(), h.pc.id);
  await page.locator("[name=cloud-url]").fill(url);
  await page.locator("[name=login]").fill("lea");
  await page.locator("[name=password]").fill(password);
  await button("Se connecter").click();
  await page.getByText("dossier.pdf", { exact: true }).waitFor();
  await nav("Messagerie").click();
  const mail = page.locator("article[data-mail-message]");
  await mail.getByText("Pièce jointe : contrat.pdf", { exact: true }).waitFor();
  await button("Marquer comme lu").click();
  await mail.getByText("Lu", { exact: true }).waitFor();
  await nav("Tickets").click();
  await page.getByText("Dossier accueil", { exact: true }).first().waitFor();
  await nav("Sauvegardes").click();
  const download = page.waitForEvent("download");
  await button("Exporter la sauvegarde").click();
  const bytes = await readFile(await (await download).path());
  const saved = JSON.parse(bytes.toString());
  assert.equal(saved.version, 2);
  assert.deepEqual(saved.serviceDefinitions, state.serviceDefinitions);
  assert.deepEqual(saved.d3, state.d3);
  assert.deepEqual(saved.users, state.users);
  assert.deepEqual(openAgency(saved).bank.exportState(), saved);
  await button("Nouveau parc vide").click();
  await page.getByRole("dialog").getByRole("button", { name: "Charger" }).click();
  await link("PC-ACCUEIL").waitFor({ state: "detached" });
  await restore(bytes);
  await nav("Messagerie").click();
  await mail.getByText("Lu", { exact: true }).waitFor();
  await nav("Cloud").click();
  await button("Se connecter").waitFor();
  assert.equal(await page.getByText("dossier.pdf", { exact: true }).count(), 0);
  await nav("Configuration des services").waitFor();
  await nav("Accès aux équipements").waitFor();
  await page.locator("#demo-role").selectOption("user-4");
  await nav("Accès aux équipements").waitFor();
  assert.equal(await nav("Configuration des services").count(), 0);
  await page.locator("#demo-role").selectOption("user-5");
  await nav("Tickets").waitFor();
  for (const name of [
    "Configuration des services",
    "Accès aux équipements",
    "Sauvegardes",
    "Cloud",
    "Messagerie",
  ])
    assert.equal(await nav(name).count(), 0, name);
  assert.deepEqual(errors, []);
  console.log("OK • Agence, bureau Windows, réseau, Cloud, messagerie, D3, JSON V2 et habilitations");
} finally {
  await browser.close();
}
