import { readControlCenterEvidence } from "../src/controlcenter4-evidence.js";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { resolve, sep } from "node:path";
import assert from "node:assert/strict";
const { chromium, firefox } = createRequire(import.meta.url)("playwright");
import { setup } from "./controlcenter4-fixture.mjs";
import { initialUsers } from "./fixtures/diagnostic-product-v29.mjs";

import { createFunctionalHost } from "../src/functional-host-v26.js";
import { exportAutonomousPark } from "../src/general-park-v28.js";
const roundtrip = process.env.CC4_JSON === "1";
function serialize(scenario) {
  const host = createFunctionalHost({
    scenario,
    authoring: true,
    storageV29: true,
    initialUsers,
    scope: { studentId: "test", tpId: "test" },
    can: () => true,
    getContext: () => ({ actorId: "user-1", provenance: "student" }),
    clock: () => new Date().toISOString(),
  });
  try {
    return JSON.stringify(exportAutonomousPark(host, scenario));
  } finally {
    host.destroy();
  }
}
const late = process.env.CC4_LATE === "1";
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
      for (const dark of [false, true])
        for (const n of late ? [4] : [1, 2, 3, 4]) {
          const { scenario, pc, imp, cable, portId } = setup(n);
          const goal = scenario.controlCenter4.stations[0].goal;
          if (n === 2) goal.requirePlacement = true;
          if (n === 3) goal.requireConnection = true;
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
            async ({ scenario, json, pc, imp, cable, portId, initialUsers, dark }) => {
              document.documentElement.dataset.ctpTheme = dark ? "dark" : "light";
              const { mountAssemblyDesktop } = await import("/src/assembly-desktop-ui-v1.js");

              const { createFunctionalHost } = await import("/src/functional-host-v26.js");
              const { mountAssemblyAdmin } = await import("/src/assembly-network-admin-ui-v1.js");
              const { preparePark } = await import("/src/general-park-v28.js");
              const raw = json ? JSON.parse(json) : null;
              const park = raw ? preparePark({ mode: "import", raw, storageV29: true }) : { scenario };
              const bank = createFunctionalHost({
                scenario: park.scenario,
                initialAssembly: park.initialAssembly,
                authoring: true,
                storageV29: true,
                scope: raw?.scope ?? { studentId: "test", tpId: "test" },
                initialUsers: raw?.users ?? initialUsers,
                can: () => true,
                getContext: () => ({ actorId: "user-1", provenance: "student" }),
                clock: () => new Date().toISOString(),
              });
              if (raw) bank.restore(raw);
              const assembly = bank.assembly,
                commandId = () => crypto.randomUUID();
              window.bank = bank;
              window.state = () => assembly.query({ type: "winprint.ccState", targetId: pc.id });
              window.plug = () =>
                assembly.dispatch({
                  commandVersion: 1,
                  type: "cable.attach",
                  targetId: cable,
                  id: commandId(),
                  params: { portId, end: 0 },
                });
              const hardware = document.createElement("section");
              document.body.append(hardware);
              mountAssemblyAdmin({ root: hardware, assembly, commandId, fixedAssetId: imp.id });
              mountAssemblyDesktop({
                root: document.getElementById("root"),
                assembly,
                assetId: pc.id,
                commandId,
              });
            },
            {
              ...(roundtrip ? { json: serialize(scenario) } : { scenario, initialUsers }),
              pc,
              imp,
              cable,
              portId,
              dark,
            },
          );
          const click = (t) =>
            (t.startsWith("Placer") ? page : page.locator("#modal"))
              .getByRole("button", { name: t, exact: true })
              .first()
              .click();
          const change = (id, index) => page.locator("#modal #" + id).selectOption({ index });
          const proof = () => page.evaluate(() => state().assessment);
          if (n === 2) {
            await page.locator('.pw [data-key="physical"]').click();
            await click("Placer le bon sur la vitre");
          }
          await page.locator('.c2win-icons [data-app="controlcenter4"]').click();
          const start = async () => {
            await page.locator("#file").click();
            assert.equal(await page.locator("#modal #type option").count(), 16);
          };
          await start();
          if (late) {
            // Le premier enregistrement précède le refus sur le Bureau.
            await click("Parcourir");
            await click("Documents");
            await click("Numérisation");
            await click("Terminer");
            await click("Fermer");
            assert.equal((await proof()).technical, true);
            await start();
          }
          if (n === 1) await change("type", 6);
          if (n === 2) {
            await change("type", 1);
            await change("dpi", 3);
            await page.check("#modal #pre");
          }
          if (n >= 3) {
            await click("Numérisation");
            if (n === 4) await click("Terminer");
            await click("OK");
            assert.equal((await proof()).reproduced, true);
            if (n === 3) assert.equal((await page.evaluate(() => plug())).status, "applied");
            await start();
          }
          if (n === 2 || n === 4) {
            await click("Parcourir");
            await click(n === 2 ? "Images" : "Documents");
          }
          await click("Numérisation");
          if (n === 2) await click("Numérisation");
          await click("Terminer");
          await page.locator("#modal button.item").first().click();
          if (n === 1) {
            assert.equal((await proof()).procedure, false);
            await click("›");
          }
          assert.equal((await proof()).procedure, !late);
          await click("Fermer");
          const result = await page.evaluate(() => {
            const s = bank.exportState();
            bank.restore(s);
            return {
              trace: s.pedagogicalTrace,
              assessment: state().assessment,
              events: s.pedagogicalTrace.entries
                .filter((e) => e.action.startsWith("winprint.cc"))
                .map((e) => e.r2?.detail033),
            };
          });
          assert.equal(result.assessment.procedure, !late);
          assert.ok(result.events.every((e) => e?.operation));
          if (n >= 3)
            assert.ok(result.events.some((e) => e.code === (n === 3 ? "offline" : "denied") && !e.success));
          assert.equal(result.events.at(-1).assessment.procedure, !late);
          assert.equal(result.assessment.technical, true);
          const filter = { pc: pc.id, scanner: imp.id, actorId: "user-1" };
          assert.equal(readControlCenterEvidence(result.trace, filter).procedure, !late);
          assert.equal(
            readControlCenterEvidence(result.trace, { ...filter, actorId: "user-2" }).coverage,
            "missing",
          );
          delete result.trace.entries.at(-1).r2;
          assert.equal(readControlCenterEvidence(result.trace, filter).coverage, "missing");
          assert.deepEqual(errors, []);
          console.log(
            "PASS",
            late ? "D5 tardif" : "nominal",
            roundtrip ? "JSON" : "direct",
            name,
            dark ? "sombre" : "clair",
            n,
            result.events.length,
          );
          await page.close();
        }
    } finally {
      await browser.close();
    }
  }
} finally {
  server.close();
}
