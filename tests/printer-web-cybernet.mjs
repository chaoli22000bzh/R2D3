// Exécution locale : node tests/windows-printers-browser.mjs chemin/vers/CyberNet-D3-02.json
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { resolve, sep } from "node:path";
import assert from "node:assert/strict";
const { chromium, firefox } = createRequire(import.meta.url)("playwright");
const park = JSON.parse(readFileSync(process.argv[2], "utf8"));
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
await new Promise((r) => server.listen(0, "127.0.0.1", r));
try {
  for (const engine of [firefox, chromium]) {
    const name = engine.name(),
      executablePath = process.env[name.toUpperCase() + "_PATH"];
    const browser = await engine.launch({
      executablePath,
      args: name === "chromium" ? ["--no-sandbox", "--disable-gpu"] : [],
    });
    try {
      for (const dark of [false, true]) {
        const page = await browser.newPage({ viewport: { width: 1024, height: 600 } });
        page.setDefaultTimeout(6000);
        const errors = [];
        page.on("pageerror", (e) => errors.push(String(e)));
        await page.goto("http://127.0.0.1:" + server.address().port + "/");
        await page.addStyleTag({ url: "/src/windows-c2.css" });
        await page.addStyleTag({ content: "body{margin:0}.c2win-desktop{height:540px!important}" });
        await page.evaluate(
          async ({ raw, dark }) => {
            document.documentElement.dataset.ctpTheme = dark ? "dark" : "light";
            const { mountAssemblyDesktop } = await import("/src/assembly-desktop-ui-v1.js");
            const { preparePark, autonomousDefinition } = await import("/src/general-park-v28.js");
            const identityModule = await import("/vendor/identity-access-v1/identity-access-core.js");
            const { native, scenario } = preparePark(
              { mode: "import", raw, identityModule, storageV29: true },
              { scenario: autonomousDefinition(raw) },
            );
            const { createFunctionalHost } = await import("/src/functional-host-v26.js");
            const { resolveSmbCredential } = await import("/src/general-park-v28.js");
            const actorId = raw.users.users.find((u) => u.supportLevel === 1 && u.active).id;
            const bank = createFunctionalHost({
              scenario,
              authoring: true,
              pedagogicalDeposit: async ({ state }) => {
                window.deposit = structuredClone(state);
                return { ok: true, depositId: "local", revision: 1 };
              },
              initialAssembly: native.exportState(),
              initialUsers: raw.users,
              scope: raw.scope,
              getContext: () => ({ actorId, provenance: "student" }),
              clock: () => new Date().toISOString(),
              can: () => true,
              storageV29: true,
              identityModule,
              resolveSmbCredential,
            });
            const assembly = bank.assembly;
            window.bank = bank;
            const assetId = assembly.query({ type: "asset.list" }).assets.find((a) => a.name === "PC01").id;
            window.state = () => assembly.query({ type: "winprint.state", targetId: assetId });
            mountAssemblyDesktop({
              root: document.getElementById("root"),
              assembly,
              assetId,
              commandId: () => crypto.randomUUID(),
            });
          },
          { raw: park, dark },
        );
        await page.locator('.c2win-icons [data-app="web-browser"]').click();
        const web = page.locator('[data-hosted-window="web-browser"]');
        for (const [ip, model] of [
          ["192.168.10.61", "HL-L5210DN"],
          ["192.168.10.62", "HL-L8260CDW"],
        ]) {
          await web.getByLabel("Adresse Web").fill(ip);
          await web.getByLabel("Adresse Web").press("Enter");
          await web.getByText(model, { exact: true }).first().waitFor();
          await web.locator("#pass").fill("Atelier-C");
          await web.locator("#pass").press("Enter");
          for (const key of ["h1", "h2", "h3"]) await web.locator('[data-action="' + key + '"]').click();
          assert.equal(await web.locator("#w0").inputValue(), ip);
          await web.locator("#w0").fill("192.168.10.199");
          await web.getByText("Annuler", { exact: true }).click();
          assert.equal(await web.locator("#w0").inputValue(), ip);
          await web.getByText("Envoyer", { exact: true }).click();
          await web.getByText("Aucune modification.").waitFor();
        }
        assert.equal(await page.evaluate(async () => (await bank.submitPedagogicalWork()).ok), true);
        await page.evaluate(() => bank.restore(window.deposit));
        const proof = await page.evaluate(() =>
          window.deposit.pedagogicalTrace.entries
            .filter((e) => e.action === "winprint.webSave")
            .map((e) => e.r2.detail033),
        );
        assert.equal(proof.length, 2);
        assert.ok(proof.every((p) => !p.changed && p.before.address === p.after.address));
        assert.deepEqual(errors, []);
        console.log("PASS CyberNet", name, dark ? "sombre" : "clair");
        await page.close();
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  server.close();
}
