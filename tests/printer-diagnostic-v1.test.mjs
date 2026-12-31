import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./printer-web-fixture.mjs";
import { initialUsers } from "./fixtures/diagnostic-product-v29.mjs";
import { createFunctionalHost } from "../src/functional-host-v26.js";
import { scanNetwork } from "../src/ip-scanner-v1.js";
import { readPrinterDiagnostic } from "../src/printer-diagnostic-evidence-v1.js";
import { navigateAssemblyWeb } from "../src/assembly-web-browser-v27.js";
const lease = "192.168.1.87",
  fixed = "192.168.1.3",
  other = "192.168.1.55",
  gateway = "192.168.1.1";
const plan = { lease, fixed, pool: [lease, "192.168.1.99"], gateway, prefix: 24 };
function lab(t, model) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { scenario, pc, pc2, imp } = fixture(model);
  const bank = createFunctionalHost({
    scenario,
    scope: { studentId: "test", tpId: "test" },
    initialUsers,
    can: () => true,
    getContext: () => ({ actorId: "user-1", provenance: "student" }),
    clock: () => new Date().toISOString(),
  });
  t.after(() => bank.destroy());
  const assembly = bank.assembly,
    commandId = () => crypto.randomUUID();
  const send = (op, params = {}, targetId = pc.id) =>
    assembly.dispatch({
      type: op.startsWith("network.") ? op : "winprint." + op,
      targetId,
      params,
      commandVersion: 1,
      id: commandId(),
    });
  const tick = () => {
    for (let i = 0; i < 4; i++) t.mock.timers.tick(2300);
  };
  const portId = pc.ports[0].id,
    driver = "Pilote générique PCL 6";
  const endpoint = (ip) => ({ ip, name: fixed, number: 9100 });
  const install = (target) => send("install", { driver, name: "Bureau", endpoint: endpoint(fixed) }, target);
  assert.equal(
    send("network.dhcp.request", { portId: imp.ports[0].id }, imp.id).result.configuration.address,
    lease,
  );
  install(pc.id);
  install(pc2.id);
  const web = (address = lease, source = pc, service = "https") =>
    navigateAssemblyWeb({
      assembly,
      assetId: source.id,
      portId: source.ports[0].id,
      address: service + "://" + address,
    });
  const read = () => assembly.query({ type: "winprint.output", targetId: imp.id }).jobs;
  const print = () => {
    send("test", { id: 1 });
    tick();
  };
  const preview = () => send("preview", { pc: pc.id, jobId: read().at(-1).jobId }, imp.id);
  const edit = (ip) => send("properties", { id: 1, port: fixed, driver, ports: [endpoint(ip)] });
  const route = { service: "https", port: 443, sourcePortId: portId, printerId: imp.id, address: lease };
  const login = send("webLogin", { ...route, password: "Atelier-C" });
  assert.ok(login.result.success);
  const session = bank.exportState().pedagogicalTrace.entries.at(-1).operationId;
  const view = () => send("webView", { ...route, session, page: "tcp" });
  const expected = web().printer.config;
  const save = (address, params = {}) =>
    send("webSave", {
      ...route,
      session,
      expected,
      configuration: { address, mask: "255.255.255.0", gateway, apipa: true, mode: "static" },
      ...params,
    });
  const trace = () => bank.exportState().pedagogicalTrace;
  const facts = (mode = "printer", opts = {}) =>
    readPrinterDiagnostic(trace(), {
      actorId: "user-1",
      pc: pc.id,
      id: 1,
      printerId: imp.id,
      from: 4,
      mode,
      plan,
      ...opts,
    });
  const prior = () => {
    print();
    send("view", { id: 1, page: "ports" });
    scanNetwork({ assembly, assetId: pc.id, portId, range: "192.168.1.0/24", commandId });
    assert.ok(view().result.success);
  };
  return {
    prior,
    edit,
    preview,
    save,
    tick,
    print,
    facts,
    read,
    web,
    bank,
    pc,
    pc2,
    imp,
    send,
    view,
    trace,
    route,
    session,
    expected,
  };
}
test("C • DHCP réel, HTTP et HTTPS, page automatique, nouvelle page, aperçu et reprise", (t) => {
  const x = lab(t, "HL-L6410DN");
  assert.ok(x.web(lease, x.pc, "http").success);
  assert.equal(x.web(lease + ":9100").success, false);
  x.prior();
  assert.ok(x.save(fixed).changed);
  x.tick();
  assert.equal(x.web().success, false);
  assert.equal(x.web(fixed, x.pc2).printer.config.address, fixed);
  assert.equal(x.read().length, 1);
  x.preview();
  assert.equal(x.facts().resolved, true);
  assert.equal(x.facts().procedure, false);
  x.print();
  assert.equal(x.facts().procedure, false);
  x.preview();
  assert.ok(x.facts().procedure, JSON.stringify(x.facts()));
  x.bank.restore(x.bank.exportState());
  assert.ok(x.facts().procedure);
  assert.equal(x.read().length, 2);
  x.edit(other);
  assert.equal(x.facts().procedure, false);
});
test("C1 • le retour au port initial n’efface pas une modification enregistrée", (t) => {
  const x = lab(t);
  x.prior();
  x.edit(lease);
  x.edit(fixed);
  x.save(fixed);
  x.tick();
  x.print();
  x.preview();
  const r = x.facts();
  assert.ok(r.resolved && r.conformity && r.violation);
  assert.equal(r.procedure, false);
});
test("C2 • une adresse fonctionnelle doit être autorisée dans le plan", (t) => {
  const x = lab(t);
  x.prior();
  x.save(other);
  x.edit(other);
  x.tick();
  x.print();
  x.preview();
  const r = x.facts("free");
  assert.ok(r.resolved && r.test && r.preview);
  assert.equal(r.conformity, false);
  assert.equal(r.procedure, false);
  assert.ok(x.facts("free", { plan: { ...plan, extra: [other] } }).procedure);
});
test("C3 • le bail converti en IP fixe exige une réservation explicite pour cette MAC", (t) => {
  const x = lab(t);
  x.prior();
  x.save(lease);
  x.edit(lease);
  x.tick();
  x.print();
  x.preview();
  const r = x.facts("free");
  assert.ok(r.resolved);
  assert.equal(r.conformity, false);
  assert.equal(r.procedure, false);
  const reserved = (mac) =>
    x.facts("free", { plan: { ...plan, reservations: [{ address: lease, mac, allowStatic: true }] } });
  assert.equal(reserved("incorrecte").procedure, false);
  assert.ok(reserved(x.web().printer.mac).procedure);
});
test("C • correction Windows seule, ancienne copie, séparation par poste, acteur et preuves absentes", (t) => {
  const x = lab(t);
  x.prior();
  x.edit(lease);
  x.tick();
  x.print();
  x.preview();
  assert.ok(x.facts("windows").procedure);
  assert.ok(x.facts("free").procedure);
  assert.equal(x.facts().procedure, false);
  assert.equal(x.facts("windows", { actorId: "user-2" }).procedure, false);
  assert.equal(x.facts("windows", { from: 9999 }).procedure, null);
  assert.equal(x.bank.assembly.query({ type: "winprint.state", targetId: x.pc2.id }).state.ports[0].ip, fixed);
  const s = x.bank.exportState();
  assert.ok(!JSON.stringify(s).includes("Atelier-C"));
  x.bank.restore(s);
  assert.equal(x.view().result.success, false);
});
test("C • refus, conflit, absence de modification et persistance APIPA", (t) => {
  const x = lab(t);
  assert.equal(x.save(fixed, { session: "autre" }).result.success, false);
  assert.equal(x.save("192.168.1.26").result.code, "address_conflict");
  assert.equal(x.save("192.168.1.255").result.code, "invalid_ipv4");
  assert.equal(x.save(fixed, { configuration: { mode: "dhcp", apipa: true } }).changed, false);
  assert.ok(x.save(fixed, { configuration: { mode: "dhcp", apipa: false } }).changed);
  assert.equal(x.save(fixed).result.code, "stale");
  x.bank.restore(x.bank.exportState());
  assert.equal(x.web().printer.config.apipa, false);
});
test("C • diagnostic facultatif et essai neuf après correction", (t) => {
  const x = lab(t);
  x.edit(lease);
  x.print();
  x.preview();
  assert.equal(x.facts("windows").procedure, false);
  assert.ok(x.facts("windows", { strict: false }).procedure);
});
test("C • passage STATIC vers DHCP et nouvelle attribution sur le réseau du parc", (t) => {
  const x = lab(t);
  assert.ok(x.save(fixed).changed);
  const route = { ...x.route, address: fixed };
  assert.ok(x.send("webLogin", { ...route, password: "Atelier-C" }).result.success);
  const session = x.trace().entries.at(-1).operationId;
  const save = x.send("webSave", {
    ...route,
    session,
    expected: x.web(fixed).printer.config,
    configuration: { mode: "dhcp", apipa: true },
  });
  assert.ok(save.changed, JSON.stringify(save));
  const config = save.result.detail033.after;
  assert.equal(config.mode, "dhcp");
  assert.equal(config.address, lease);
  x.bank.restore(x.bank.exportState());
  assert.ok(x.web(lease).success);
});
test("C • TCP rétabli avant la sortie, reprise automatique et procédure restent distincts", (t) => {
  const x = lab(t);
  x.prior();
  x.save(fixed);
  const r = x.facts();
  assert.equal(r.communication, true);
  assert.equal(r.conformity, true);
  assert.equal(r.resolved, false);
  x.tick();
  assert.equal(x.facts().resolved, true);
  assert.equal(x.facts().procedure, false);
});
test("C • une preuve tronquée ou un test d’un autre acteur ne valide pas la démarche", (t) => {
  const x = lab(t);
  x.prior();
  x.edit(lease);
  x.tick();
  x.print();
  x.preview();
  const trace = x.trace(),
    opts = { actorId: "user-1", pc: x.pc.id, id: 1, printerId: x.imp.id, from: 4, mode: "windows", plan };
  assert.ok(readPrinterDiagnostic(trace, opts).procedure);
  trace.entries.findLast((e) => e.action === "winprint.test").context.actorId = "user-2";
  assert.equal(readPrinterDiagnostic(trace, opts).procedure, false);
  trace.entries.find((e) => e.action === "winprint.properties").r2 = { v: 1, limite: true };
  assert.equal(readPrinterDiagnostic(trace, opts).coverage, "missing");
});
test("C • l’arrêt HTTPS ne coupe pas HTTP et interdit l’écriture via l’ancienne session", (t) => {
  const x = lab(t);
  const params = { portId: x.imp.ports[0].id, service: "https", enabled: false };
  assert.ok(x.send("network.setApplicationService", params, x.imp.id).changed);
  assert.equal(x.web().success, false);
  assert.ok(x.web(lease, x.pc, "http").success);
  assert.equal(x.save(fixed).result.success, false);
});
