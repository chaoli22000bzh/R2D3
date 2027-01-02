import { readPrinterDiagnostic } from "../src/printer-diagnostic-evidence-v1.js";
// Recette hors ligne du lot C sur parc synthétique.
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { resolve, sep } from "node:path";
import assert from "node:assert/strict";
const { chromium, firefox } = createRequire(import.meta.url)("playwright");
import { fixture } from "./printer-web-fixture.mjs";
import { initialUsers } from "./fixtures/diagnostic-product-v29.mjs";
const { scenario, pc, imp } = fixture();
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
        page.setDefaultTimeout(10000);
        const errors = [];
        page.on("pageerror", (e) => {
          errors.push(String(e));
          console.error(e.message);
        });
        await page.goto("http://127.0.0.1:" + server.address().port + "/");
        await page.addStyleTag({ url: "/src/windows-c2.css" });
        await page.addStyleTag({ content: "body{margin:0}.c2win-desktop{height:540px!important}" });
        await page.evaluate(
          async ({ scenario, pc, imp, initialUsers, dark }) => {
            document.documentElement.dataset.ctpTheme = dark ? "dark" : "light";
            const { mountAssemblyDesktop } = await import("/src/assembly-desktop-ui-v1.js");

            const { createFunctionalHost } = await import("/src/functional-host-v26.js");
            const { mountAssemblyAdmin } = await import("/src/assembly-network-admin-ui-v1.js");
            const bank = createFunctionalHost({
              scenario,
              scope: { studentId: "test", tpId: "test" },
              initialUsers,
              can: () => true,
              getContext: () => ({ actorId: "user-1", provenance: "student" }),
              clock: () => new Date().toISOString(),
            });
            const assembly = bank.assembly,
              commandId = () => crypto.randomUUID();
            window.bank = bank;
            window.state = () => assembly.query({ type: "winprint.state", targetId: pc.id });
            window.send = (op, params = {}, targetId = pc.id) =>
              assembly.dispatch({ commandVersion: 1, id: commandId(), targetId, type: "winprint." + op, params });
            window.physical = () => assembly.query({ type: "winprint.output", targetId: imp.id });
            window.showPrinter = () => {
              const p = document.createElement("section");
              document.body.append(p);
              mountAssemblyAdmin({ root: p, assembly, commandId, fixedAssetId: imp.id });
            };
            assembly.dispatch({
              type: "network.dhcp.request",
              targetId: imp.id,
              params: { portId: imp.ports[0].id },
              commandVersion: 1,
              id: commandId(),
            });
            send("install", {
              name: "Bureau",
              driver: "Pilote générique PCL 6",
              endpoint: { ip: "192.168.1.3", number: 9100, name: "IP_ancienne" },
            });
            mountAssemblyDesktop({ root: document.getElementById("root"), assembly, assetId: pc.id, commandId });
          },
          { scenario, pc, imp, initialUsers, dark },
        );
        const app = (id) => page.locator('.c2win-icons [data-app="' + id + '"]').click();
        const click = (id) => page.locator('[data-do="' + id + '"]').click();
        const hide = (id) => page.locator('[data-hosted-window="' + id + '"] button[aria-label="Réduire"]').click();
        await app("winprint");
        await click("open:1");
        await click("test");
        await page.waitForFunction(() => state().spool.jobs.at(-1)?.status === "blocked");
        await click("general");
        await click("ports");
        await hide("winprint");
        await app("ip-scanner");
        await page.getByRole("button", { name: "Analyser", exact: true }).click();
        await page.getByText(/Analyse terminée/).waitFor();
        await page.getByRole("button", { name: "192.168.1.87" }).click();
        const web = page.locator('[data-hosted-window="web-browser"]');
        await web.locator("#pass").fill("bad-password");
        await web.locator("#pass").press("Enter");
        await web.getByText("Mot de passe incorrect.").waitFor();
        await web.locator("#pass").fill("Atelier-C");
        await web.locator("#pass").press("Enter");
        const act = (k) => web.locator('[data-action="' + k + '"]').click();
        await act("m1");
        await act("m5");
        await act("m6");
        await act("m7");
        await act("m2");
        await web.locator("#method").selectOption("STATIC");
        await web.locator("#w0").fill("192.168.1.26");
        await web.getByText("Envoyer", { exact: true }).click();
        await web.getByText("Cette adresse est déjà utilisée.").waitFor();
        await web.locator("#w0").fill("192.168.1.3");
        await web.getByText("Envoyer", { exact: true }).click();
        await web.getByText(/Reconnectez-vous à la nouvelle adresse/).waitFor();
        await page.waitForFunction(() => physical().jobs.length === 1, null, { timeout: 15000 });
        await page.evaluate(() => send("test", { id: 1 }));
        await page.waitForFunction(() => physical().jobs.length === 2, null, { timeout: 15000 });
        await page.evaluate(() => showPrinter());
        await page.locator('.pw [data-key="network"]').click();
        const networkCard=page.locator(".pw .pw-card:visible").filter({hasText:"Adresse IPv4"}).first();
        assert.equal(await networkCard.locator("dd").first().innerText(),"192.168.1.3");
        assert.equal(await page.getByRole("button",{name:"Configuration réseau",exact:true}).count(),0);
        await page.locator('.pw [data-key="queue"]').click();

        await page.locator('[data-spool^="preview:"]').first().click();

        const stored = await page.evaluate(() => {
          const s = bank.exportState();
          bank.restore(s);
          return s.pedagogicalTrace.entries;
        });
        const verdict = readPrinterDiagnostic(
          { entries: stored },
          {
            pc: pc.id,
            id: 1,
            printerId: imp.id,
            actorId: "user-1",
            from: 3,
            plan: { lease: "192.168.1.87", fixed: "192.168.1.3", pool: ["192.168.1.87", "192.168.1.99"] },
          },
        );
        assert.ok(verdict.procedure, JSON.stringify(verdict));
        assert.equal(verdict.test.jobId, 2);
        assert.ok(
          !JSON.stringify(stored).includes("bad-password") && !JSON.stringify(stored).includes("Atelier-C"),
        );
        assert.ok(stored.some((e) => e.r2?.detail033?.after?.address === "192.168.1.3"));
        assert.ok(stored.some((e) => e.r2?.detail033?.found?.some((x) => x.assetId === imp.id)));
        assert.equal(await page.evaluate(() => physical().jobs.length), 2);
        await page.evaluate(() => bank.destroy());
        assert.deepEqual(errors, []);
        console.log("PASS lot C", name, dark ? "sombre" : "clair");
        await page.close();
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  server.close();
}
