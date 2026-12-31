import test from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, readFileSync } from "node:fs";
import { lab as canon } from "./canon-lab.mjs";
import { readCanonEvidence } from "../src/canon-evidence.js";
import { targets } from "./canon-fixture.mjs";
import { lab as dhcp, lease } from "./printer-diagnostic-v1-lab.mjs";
import { fixture } from "./windows-spool-fixture.mjs";
import { setup } from "./controlcenter4-fixture.mjs";
import { initialUsers } from "./fixtures/diagnostic-product-v29.mjs";
import { createFunctionalHost } from "../src/functional-host-v26.js";
import { exportAutonomousPark } from "../src/general-park-v28.js";
import { defaults } from "../src/controlcenter4-v1.js";
import { readPrintEvidence } from "../src/windows-print-evidence-v1.js";
function record(name, base, bank, save, verify, actor = "user-1") {
  verify();
  const state = save();
  bank.restore(JSON.parse(JSON.stringify(state)));
  verify();
  assert.deepEqual(save().pedagogicalTrace, state.pedagogicalTrace);
  if (process.env.F_OUT) writeFileSync(process.env.F_OUT + "/" + name + ".json", JSON.stringify({
    name,
    actor,
    base,
    state,
    resumed: save().pedagogicalTrace
  }), {
    mode: 0o600
  });
}
function host(t, {
  scenario,
  pc,
  imp
}) {
  t.mock.timers.enable({
    apis: ["setTimeout"]
  });
  const bank = createFunctionalHost({
    scenario,
    authoring: true,
    initialUsers,
    scope: {
      studentId: "test",
      tpId: "test"
    },
    can: () => true,
    clock: () => new Date().toISOString(),
    getContext: () => ({
      actorId: "user-1",
      provenance: "student"
    })
  });
  t.after(() => bank.destroy());
  const save = () => exportAutonomousPark(bank, scenario);
  const send = (op, params) => bank.assembly.dispatch({
    type: "winprint." + op,
    params,
    targetId: pc.id,
    commandVersion: 1,
    id: crypto.randomUUID()
  }).result;
  return {
    bank,
    pc,
    imp,
    send,
    save,
    base: save()
  };
}
for (const ok of [true, false]) {
  const run = (name, fn) => test(name + (ok ? "-ok" : "-contre"), t => fn(t, t.name));
  run("dhcp", (t, name) => {
    const x = dhcp(t, "HL-L6410DN", true),
      save = () => exportAutonomousPark(x.bank, x.scenario);
    const base = save();
    x.prior();
    x.edit(lease);
    x.tick();
    x.preview();
    if (ok) {
      x.print();
      x.preview();
    }
    record(name, base, x.bank, save, () => assert.equal(x.facts("windows").procedure, ok));
  });
  for (const queue of [true, false]) run(queue ? "file" : "spouleur", (t, name) => {
    const {
      bank,
      save,
      base,
      send,
      pc,
      imp
    } = host(t, fixture());
    assert.ok(send("install", {
      name: "Bureau",
      driver: "Pilote générique PCL 6",
      endpoint: {
        name: "192.168.10.12",
        ip: "192.168.10.12",
        number: 9100
      }
    }).success);
    const goal = {
      pc: pc.id,
      id: 1,
      printerId: imp.id,
      actorId: "user-1"
    };
    if (queue) {
      for (const doc of ["Un", "Deux"]) assert.ok(send("document", {
        id: 1,
        name: doc,
        pages: 1
      }).success);
      send("job", {
        id: 1,
        jobId: 1,
        action: "pause"
      });
      goal.steps = ["pause", "resume", "cancel"].map((action, i) => ({
        action,
        operation: "job",
        scope: "individual",
        jobId: [2, 1, 2][i]
      }));
      for (const {
        action,
        jobId
      } of goal.steps) {
        if (!ok && action !== "cancel") send("all", {
          id: 1,
          action
        });
        else send("job", {
          id: 1,
          jobId,
          action
        });
      }
      for (let j = 0; j < 4; j++) t.mock.timers.tick(2300);
      goal.initialJobId = 1;
    } else {
      goal.requireRetest = true;
      for (let i = 0; i < 2; i++) {
        send("service", {
          action: "stop"
        });
        assert.equal(send("test", {
          id: 1
        }).success, false);
        send("service", {
          action: "start"
        });
        if (i === 0 || ok) send("test", {
          id: 1
        });
        for (let j = 0; j < 4; j++) t.mock.timers.tick(2300);
      }
    }
    record(name, base, bank, save, () => {
      const proof = readPrintEvidence(save().pedagogicalTrace, goal);
      if (queue) assert.ok(proof.initialPrinted);
      assert.equal(proof.procedure, ok);
    });
  });
  for (const pdf of [true, false]) run(pdf ? "pdf" : "refus", (t, name) => {
    const data = setup(pdf ? 1 : 4);
    if (pdf) data.scenario.controlCenter4.stations[0].goal.folder = 1;
    const {
      bank,
      save,
      base,
      send,
      pc,
      imp
    } = host(t, data);
    const cmd = (op, data) => send("cc" + op, {
      scanner: imp.id,
      ...data
    });
    let id;
    function scan(folder) {
      id = cmd("Start", {
        cfg: {
          ...defaults(),
          type: pdf ? 6 : 5,
          folder
        }
      }).detail033.acquisitionId;
      assert.ok(cmd("Read", {
        id
      }).success);
      return cmd("Save", {
        id,
        folder
      });
    }
    if (!pdf) {
      if (!ok) assert.ok(scan(1).success);
      assert.equal(scan(0).code, "denied");
    }
    assert.ok(scan(1).success);
    assert.ok(cmd("View", {
      id,
      page: 0
    }).success);
    if (pdf && ok) assert.ok(cmd("View", {
      id,
      page: 1
    }).success);
    record(name, base, bank, save, () => {
      const a = bank.assembly.query({
        type: "winprint.ccState",
        targetId: pc.id
      }).assessment;
      assert.ok(a.technical);
      assert.equal(a.procedure, ok);
    });
  });
  for (const k of Object.keys(targets)) run(k, (t, name) => {
    const h = canon(k, {
      confidentiality: "strict"
    }, data => {
      if (k === "cloud") data.raw.serviceDefinitions.cloud.services[0].accounts[0].folders.push({
        id: "folder-2",
        path: "/Archives",
        files: []
      });
      if (k === "cloud") Object.values(data.raw.assembly.modules.cloud)[0].accounts[0].folders.push({
        id: "folder-2",
        path: "/Archives",
        files: []
      });
      return data;
    });
    t.after(() => h.bank.destroy());
    const old = !ok && ["smb", "cloud"].includes(k);
    if (old) {
      h.login();
      assert.ok(h.scan({
        name: "Bon",
        ...(k === "cloud" ? {
          folderId: "folder-2"
        } : {})
      }).success);
    }
    const base = h.save();
    if (!old) h.login();
    if (k === "smtp" && !ok) assert.ok(h.scan({
      to: "scan@agence.test"
    }).success);
    if (k === "smb" && !ok) {
      assert.equal(h.scan({
        path: "\\\\SRV-AGENCE\\Compta\\bilite"
      }).success, false);
      assert.ok(h.view(1).success);
    } else {
      assert.ok(h.scan({
        name: "Bon"
      }).success);
      if (k === "usb_key") {
        if (!ok) h.context.actorId = "user-5";
        assert.ok(h.send("winprint.canonEject", targets.usb_key).success);
        h.context.actorId = "user-4";
        h.send("storage.usb.remove", targets.usb_key);
        h.plug(h.pc);
      }
      if (k === "cloud" && !ok) assert.ok(h.view(1).success);else assert.ok(h.view(k === "smtp" && !ok ? 2 : 1).success);
    }
    record(name, base, h.bank, h.save, () => {
      const p = readCanonEvidence(h.save().pedagogicalTrace, {
        pc: h.pc.id,
        scanner: h.mfc.id,
        actorId: "user-4",
        from: base.pedagogicalTrace.entries.length + 1
      });
      assert.equal(p.procedure ?? false, ok);
      if (k === "smtp") assert.equal(p.confidentialityError, !ok);
      if (k === "cloud" || k === "usb_key") assert.ok(p.technical);
    }, "user-4");
  });
}
test("smtp-report", t => {
  const h = canon("smtp", {
    confidentiality: "report"
  });
  t.after(() => h.bank.destroy());
  const base = h.save();
  assert.ok(h.scan({
    to: "scan@agence.test"
  }).success);
  assert.ok(h.scan().success);
  assert.ok(h.view(2).success);
  record(t.name, base, h.bank, h.save, () => {
    assert.ok(h.proof().confidentialityError);
    assert.ok(h.proof().procedure);
  }, "user-4");
});
if (process.env.F_LEGACY) test("legacy", t => {
  const raw = JSON.parse(readFileSync(process.env.F_LEGACY, "utf8"));
  assert.ok(!raw.pedagogicalTrace);
  const actor = raw.users.users.find(u => u.active && u.supportLevel === 1).id;
  assert.equal(readPrintEvidence(raw.pedagogicalTrace, {
    pc: "pc",
    printerId: "imp",
    id: 1
  }).procedure, null);
  if (process.env.F_OUT) writeFileSync(process.env.F_OUT + "/legacy.json", JSON.stringify({
    name: t.name,
    actor,
    base: raw,
    state: raw
  }), {
    mode: 0o600
  });
});
