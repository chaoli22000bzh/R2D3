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
function lab(t, model, authoring = false) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { scenario, pc, pc2, imp } = fixture(model);
  const bank = createFunctionalHost({
    authoring,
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
    scenario,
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
export { lab, lease, fixed, other, gateway, plan };
