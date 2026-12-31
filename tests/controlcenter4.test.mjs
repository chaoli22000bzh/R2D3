import test from "node:test";
import assert from "node:assert/strict";
import { createAssembly } from "../src/assembly-v1.js";
import { defaults } from "../src/controlcenter4-v1.js";
import { setup } from "./controlcenter4-fixture.mjs";

function lab(n) {
  const { scenario, pc, pc2, imp, cable, portId } = setup(n);
  let a = createAssembly({ scenario }),
    seq = 0;
  const send = (type, targetId, params) =>
    a.dispatch({ type, targetId, params, commandVersion: 1, id: "cc-" + ++seq });
  const cmd = (op, params = {}, target = pc.id) =>
    send("winprint.cc" + op, target, { scanner: imp.id, ...params }).result;
  const state = (targetId = pc.id) => a.query({ type: "winprint.ccState", targetId });
  const proof = () => state().assessment;
  const original = (source, loaded = true) => cmd("Original", { source, loaded }, imp.id);
  const start = (cfg = {}) => cmd("Start", { cfg: { ...defaults(), ...cfg } });
  const scan = (cfg = {}) => {
    const {
      detail033: { acquisitionId: id },
      success,
    } = start(cfg);
    assert.ok(success);
    assert.ok(cmd("Read", { id }).success);
    return cmd("Save", { id, folder: cfg.folder ?? 0 });
  };
  const view = (page = 0, id = state().session.serial) => cmd("View", { id, page });
  const attach = () => send("cable.attach", cable, { portId, end: 0 });
  const detach = () => send("cable.detach", cable, { end: 0 });
  const exportState = () => a.exportState();
  const restore = (savedState = exportState()) => {
    a = createAssembly({ scenario, savedState });
  };
  return {
    cmd,
    state,
    proof,
    original,
    start,
    scan,
    view,
    attach,
    detach,
    restore,
    exportState,
    pc2,
    scenario,
  };
}

test("D4 • absence de preuve, échec immédiat, rebranchement et nouvelle acquisition", () => {
  const l = lab(3);
  assert.equal(l.proof().reproduced, false);
  const r = l.start();
  assert.equal(r.code, "offline");
  assert.equal(r.detail033.assessment.reproduced, true);
  assert.equal(l.proof().technical, false);
  l.restore();
  l.attach();
  assert.equal(l.proof().procedure, false);
  l.scan();
  assert.equal(l.proof().technical, true);
  assert.equal(l.proof().procedure, false);
  l.view();
  assert.equal(l.proof().procedure, true);
});
test("D4 • le premier rebranchement précède la panne provoquée ensuite", () => {
  const l = lab(3);
  l.attach();
  l.restore();
  l.detach();
  l.start();
  l.attach();
  l.scan();
  l.view();
  assert.equal(l.proof().technical, true);
  assert.equal(l.proof().prior, false);
  assert.equal(l.proof().procedure, false);
});
test("D5 • Documents, Bureau refusé, Documents puis vérification", () => {
  const l = lab(4);
  l.scan({ folder: 1 });
  l.restore();
  assert.equal(l.scan().code, "denied");
  assert.equal(l.state().session.files.length, 1);
  l.restore();
  l.scan({ folder: 1 });
  l.view();
  assert.equal(l.proof().technical, true);
  assert.equal(l.proof().reproduced, true);
  assert.equal(l.proof().procedure, false);
  assert.notEqual(...l.state().session.files.map((f) => f.names[0]));
});
test("D5 • consultation et abandon avant le refus, puis Enregistrer sous", () => {
  const l = lab(4);
  l.cmd("Open");
  l.cmd("Discard");
  l.scan();
  l.start({ ask: true });
  const id = l.state().session.serial;
  l.cmd("Read", { id });
  l.cmd("Save", { id, folder: 1 });
  l.view();
  l.restore();
  assert.equal(l.proof().procedure, true);
});
test("Chargeur prioritaire, deux monopages distincts, pas de validation par cumul", () => {
  const l = lab(1);
  l.original("plate");
  assert.equal(l.scan().detail033.fileCount, 2);
  l.view();
  l.view(1);
  assert.equal(l.proof().procedure, false);
  l.original("adf");
  l.scan({ type: 6 });
  l.view();
  l.view(1, 1);
  assert.equal(l.proof().verified, false);
  l.view(1);
  assert.equal(l.proof().procedure, true);
});
test("Vitre vide, résolution incorrecte ou aperçu manquant", () => {
  const l = lab(2),
    cfg = { pre: true, dpi: 3, type: 1, folder: 2 };
  l.scan(cfg);
  l.view();
  assert.equal(l.proof().saved, false);
  l.original("plate");
  l.scan({ ...cfg, dpi: 2 });
  l.view();
  assert.equal(l.proof().technical, false);
  l.scan({ ...cfg, pre: false });
  l.view();
  assert.equal(l.proof().technical, true);
  assert.equal(l.proof().procedure, false);
  l.scan(cfg);
  l.view();
  assert.equal(l.proof().procedure, true);
});
test("Pré-numérisation invalidée si le document change, annulation et ordre des opérations", () => {
  const l = lab(2);
  l.start({ pre: true });
  l.original("plate");
  assert.equal(l.cmd("Read", { id: 1 }).code, "original_changed");
  l.start();
  assert.equal(l.cmd("Save", { id: 2, folder: 0 }).success, false);
  l.cmd("Cancel", { id: 2 });
  assert.equal(l.cmd("Read", { id: 2 }).success, false);
  assert.equal(l.state().session.files.length, 0);
});
test("Perte de liaison pendant la lecture et reprise sans réutilisation d’une ancienne vérification", () => {
  const l = lab(3);
  l.start();
  l.attach();
  l.scan();
  l.view();
  assert.equal(l.proof().procedure, true);
  l.start();
  l.detach();
  assert.equal(l.cmd("Read", { id: 3 }).code, "offline");
  assert.equal(l.proof().procedure, false);
  l.attach();
  l.scan();
  l.view(0, 2);
  assert.equal(l.proof().procedure, false);
});
test("Postes indépendants, réglages persistants, originaux communs et anciens états", () => {
  const l = lab(1);
  const old = l.exportState();
  assert.ok(!old.modules.controlCenter4);
  l.restore(old);
  const cfg = { ...defaults(), dpi: 4 };
  assert.equal(l.cmd("Defaults", { cfg }).detail033.changed, true);
  assert.equal(l.cmd("Defaults", { cfg }).detail033.changed, false);
  l.scan({ type: 6 });
  l.restore();
  assert.equal(l.state().session.profile.dpi, 4);
  assert.equal(l.state(l.pc2.id).session.profile.dpi, 2);
  assert.equal(l.state(l.pc2.id).session.files.length, 0);
  assert.equal(l.cmd("View", { id: 1, page: 0 }, l.pc2.id).success, false);
  l.cmd("Start", { cfg }, l.pc2.id);
  assert.equal(l.cmd("Read", { id: 1 }, l.pc2.id).detail033.source, "plate");
  l.restore(old);
  assert.deepEqual(l.exportState(), old);
});
test("Refus des configurations et pages incohérentes", () => {
  const l = lab(1);
  for (const cfg of [{ dpi: 6 }, { type: 9 }, { name: "../test" }, { folder: -1 }, { quality: 0 }])
    assert.equal(l.start(cfg).success, false);
  l.scan();
  assert.equal(l.view(2).success, false);
  const bad = l.exportState();
  bad.modules.controlCenter4.sessions[0].files[0].seen = [3];
  assert.throws(() => l.restore(bad), /ControlCenter4/);
});
test("Un pilote ou une imprimante Brother HL ne crée pas de scanner", () => {
  const { scenario, pc, imp } = setup(1);
  delete scenario.controlCenter4;
  scenario.registry.assets.find((a) => a.id === imp.id).model = "HL-L5210DN";
  const a = createAssembly({ scenario });
  assert.deepEqual(a.query({ type: "winprint.ccState", targetId: pc.id }).items, []);
});
test("Les consultations ne modifient pas la copie, aucun nom libre dans detail033", () => {
  const l = lab(1);
  const open = l.cmd("Open");
  assert.equal(open.detail033.changed, false);
  assert.equal(l.exportState().modules.controlCenter4, undefined);
  const cfg = { ...defaults(), name: "Personnel" };
  for (const e of [
    l.cmd("Defaults", { cfg }),
    l.start(cfg),
    l.cmd("Read", { id: 1 }),
    l.cmd("Save", { id: 1, folder: 0 }),
  ]) {
    assert.ok(e.success);
    assert.ok(!JSON.stringify(e.detail033).includes("Personnel"));
  }
  assert.equal(l.state().session.files[0].names[0], "Personnel_001.pdf");
});
test("Les preuves de numérisation seules ne valent pas diagnostic ou impression", async () => {
  const { readPrintEvidence } = await import("../src/windows-print-evidence-v1.js");
  const { readPrinterDiagnostic } = await import("../src/printer-diagnostic-evidence-v1.js");
  const { readControlCenterEvidence } = await import("../src/controlcenter4-evidence.js");
  const trace = {
    entries: [
      {
        action: "winprint.ccStart",
        sequence: 1,
        targetId: "pc",
        source: "assembly",
        context: {},
        outcome: { status: "reussie" },
        r2: { detail033: { operation: "ccStart", scanner: "imp", pc: "pc" } },
      },
    ],
  };
  const options = {
    pc: "pc",
    id: 1,
    printerId: "imp",
    scanner: "imp",
    plan: { lease: "192.168.1.87", fixed: "192.168.1.3" },
  };
  for (const read of [readPrintEvidence, readPrinterDiagnostic, readControlCenterEvidence])
    assert.equal(read(trace, options).coverage, "missing");
});
