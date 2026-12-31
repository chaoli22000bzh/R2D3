import test from "node:test";
import assert from "node:assert/strict";
import { setup } from "./controlcenter4-fixture.mjs";
import { initialUsers } from "./fixtures/diagnostic-product-v29.mjs";
import { createFunctionalHost } from "../src/functional-host-v26.js";
import { autonomousDefinition, exportAutonomousPark, preparePark } from "../src/general-park-v28.js";
import { defaults } from "../src/controlcenter4-v1.js";
import { readControlCenterEvidence } from "../src/controlcenter4-evidence.js";

const student = "user-1",
  other = "user-2";
function host(t, scenario, raw, initialAssembly) {
  let actorId = student;
  const bank = createFunctionalHost({
    scenario,
    authoring: true,
    storageV29: true,
    initialAssembly,
    initialUsers: raw?.users ?? initialUsers,
    scope: raw?.scope ?? { studentId: "test", tpId: "test" },
    can: () => true,
    getContext: () => ({ actorId, provenance: "student" }),
    clock: () => new Date().toISOString(),
  });
  t.after(() => bank.destroy());
  if (raw) bank.restore(raw);
  const json = () => JSON.stringify(exportAutonomousPark(bank, scenario));
  const send = (type, targetId, params) =>
    bank.assembly.dispatch({ type, targetId, params, id: crypto.randomUUID(), commandVersion: 1 });
  return {
    scenario,
    bank,
    json,
    send,
    actAs: (id) => {
      actorId = id;
    },
  };
}
// Le seul argument métier est le texte du fichier autonome.
function reopen(t, json) {
  const raw = JSON.parse(json);
  const { scenario, initialAssembly } = preparePark({ mode: "import", raw, storageV29: true });
  return host(t, scenario, raw, initialAssembly);
}
function run(h, { pc, imp, portId, cable }, n, { who = student, noop = false } = {}) {
  const cc = (op, p) => h.send("winprint.cc" + op, pc.id, { scanner: imp.id, ...p }).result;
  const scan = (cfg) => cc("Start", { cfg });
  const put = () =>
    h.send("winprint.ccOriginal", imp.id, { source: "plate", loaded: true, actorId: student }).result;
  const state = () => h.bank.assembly.query({ type: "winprint.ccState", targetId: pc.id });
  const cfg = defaults();
  if (n === 1) cfg.type = 6;
  if (n === 2) {
    h.actAs(who);
    assert.ok(put().detail033.changed);
    h.actAs(student);
    if (noop) assert.equal(put().detail033.changed, false);
    Object.assign(cfg, { type: 1, folder: 2, dpi: 3, pre: true });
  }
  if (n === 3) {
    assert.equal(scan(cfg).code, "offline");
    assert.equal(state().assessment.reproduced, true);
    h.actAs(who);
    assert.equal(h.send("cable.attach", cable, { portId, end: 0, actorId: student }).status, "applied");
    h.actAs(student);
  }
  if (n === 4) {
    const id = scan(cfg).detail033.acquisitionId;
    assert.ok(cc("Read", { id }).success);
    assert.equal(cc("Save", { id, folder: 0 }).code, "denied");
    assert.equal(state().session.files.length, 0);
    cfg.folder = 1;
  }
  const id = scan(cfg).detail033.acquisitionId;
  assert.ok(cc("Read", { id }).success);
  assert.ok(cc("Save", { id, folder: cfg.folder }).success);
  for (let page = 0; page < (n === 1 ? 2 : 1); page++) assert.ok(cc("View", { id, page }).success);
  return state();
}
function proof(h, { pc, imp }, options = {}) {
  return readControlCenterEvidence(h.bank.exportState().pedagogicalTrace, {
    pc: pc.id,
    scanner: imp.id,
    actorId: student,
    ...options,
  });
}
for (const n of [1, 2, 3, 4])
  test("D6 • situation " + n + " avant, après import JSON seul et après réexport du résultat", (t) => {
    const fixture = setup(n);
    const h = host(t, fixture.scenario);
    const json = h.json();
    const round = reopen(t, json);
    assert.deepEqual(round.scenario.controlCenter4, fixture.scenario.controlCenter4);
    const before = run(h, fixture, n),
      after = run(round, fixture, n);
    assert.equal(before.assessment.procedure, true);
    assert.deepEqual(after.assessment, before.assessment);
    assert.deepEqual(
      after.session.files.map((f) => [f.pages, f.names]),
      before.session.files.map((f) => [f.pages, f.names]),
    );
    const saved = reopen(t, round.json());
    assert.deepEqual(saved.scenario.controlCenter4, fixture.scenario.controlCenter4);
    assert.deepEqual(proof(saved, fixture), proof(round, fixture));
    assert.equal(proof(saved, fixture).procedure, true);
    assert.equal(
      saved.bank.assembly.query({ type: "winprint.ccOriginals", targetId: fixture.imp.id }).originals.adf,
      false,
    );
  });
test("D6 • ancienne définition, validation et isolation des copies", (t) => {
  const { scenario } = setup(2);
  const raw = JSON.parse(host(t, scenario).json());
  autonomousDefinition(raw).controlCenter4.devices[0].plate = true;
  assert.equal(raw.autonomous.definition.controlCenter4.devices[0].plate, false);
  raw.autonomous.definition.controlCenter4.stations[0].goal.requirePlacement = "oui";
  assert.throws(() => autonomousDefinition(raw), /ControlCenter4/);
  delete raw.autonomous.definition.controlCenter4;
  assert.equal(reopen(t, JSON.stringify(raw)).scenario.controlCenter4, undefined);
});
for (const [n, flag, actorKey] of [
  [2, "requirePlacement", "placementActorId"],
  [3, "requireConnection", "connectionActorId"],
]) {
  for (const [strict, who] of [
    [true, student],
    [true, other],
    [false, other],
  ]) {
    test("D7 • " + flag + "=" + strict + " • geste de " + who + " puis acquisition par " + student, (t) => {
      const f = setup(n);
      f.scenario.controlCenter4.stations[0].goal[flag] = strict;
      const h = reopen(t, host(t, f.scenario).json());
      const state = run(h, f, n, { who, noop: true });
      const expected = !strict || who === student;
      assert.equal(state.assessment.technical, true);
      assert.equal(state.assessment.procedure, expected);
      for (const copy of [h, reopen(t, h.json())]) {
        const result = proof(copy, f);
        assert.equal(result.technical, true);
        assert.equal(result[actorKey], who);
        assert.equal(result.procedure, expected);
        assert.equal(proof(copy, f, { [flag]: true }).procedure, who === student);
        assert.notEqual(proof(copy, f, { actorId: other }).procedure, true);
        const trace = copy.bank.exportState().pedagogicalTrace;
        trace.entries = trace.entries.filter(
          (e) => e.action !== (n === 2 ? "winprint.ccOriginal" : "cable.attach"),
        );
        assert.equal(
          readControlCenterEvidence(trace, { actorId: student, pc: f.pc.id, scanner: f.imp.id, [flag]: true })
            .coverage,
          "missing",
        );
      }
    });
  }
}
test("D7 • après une nouvelle coupure, la pose précédente du câble ne valide pas celle du tiers", (t) => {
  const f = setup(3);
  f.scenario.controlCenter4.stations[0].goal.requireConnection = true;
  const h = host(t, f.scenario);
  assert.equal(run(h, f, 3).assessment.procedure, true);
  assert.equal(h.send("cable.detach", f.cable, { end: 0 }).status, "applied");
  const next = reopen(t, h.json());
  const result = run(next, f, 3, { who: other });
  assert.equal(result.assessment.technical, true);
  assert.equal(result.assessment.procedure, false);
  assert.equal(proof(next, f).connectionActorId, other);
});
test("D7 • un original retiré puis remplacé change de responsable", (t) => {
  const f = setup(2);
  f.scenario.controlCenter4.stations[0].goal.requirePlacement = true;
  const h = host(t, f.scenario);
  assert.equal(run(h, f, 2).assessment.procedure, true);
  assert.equal(h.send("winprint.ccOriginal", f.imp.id, { source: "plate", loaded: false }).status, "applied");
  const next = reopen(t, h.json());
  const result = run(next, f, 2, { who: other });
  assert.equal(result.assessment.technical, true);
  assert.equal(result.assessment.procedure, false);
  assert.equal(proof(next, f).placementActorId, other);
});
