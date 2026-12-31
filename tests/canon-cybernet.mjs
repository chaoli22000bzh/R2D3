import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { preparePark, autonomousDefinition, exportAutonomousPark, resolveSmbCredential } from "../src/general-park-v28.js";
import * as identityModule from "../vendor/identity-access-v1/identity-access-core.js";
import { createFunctionalHost } from "../src/functional-host-v26.js";
import { defaults } from "../src/canon-scan.js";
const raw = JSON.parse(readFileSync(process.argv[2], "utf8"));
const actorId = raw.users.users.find(u => u.supportLevel === 1 && u.active).id;
function load(raw) {
  const {
    scenario,
    initialAssembly
  } = preparePark({
    mode: "import",
    raw,
    identityModule,
    storageV29: true
  }, {
    scenario: autonomousDefinition(raw)
  });
  const bank = createFunctionalHost({
    scenario,
    initialAssembly,
    initialUsers: raw.users,
    scope: raw.scope,
    getContext: () => ({
      actorId,
      provenance: "student"
    }),
    clock: () => new Date().toISOString(),
    can: () => true,
    authoring: true,
    storageV29: true,
    identityModule,
    resolveSmbCredential
  });
  bank.restore(raw);
  return {
    bank,
    scenario
  };
}
const {
  bank,
  scenario
} = load(raw);
const {
  assembly
} = bank;
const assets = assembly.query({
  type: "asset.list"
}).assets;
const devices = assets.filter(a => assembly.query({
  type: "winprint.canonState",
  targetId: a.id
}).status === "ok");
assert.equal(devices.length, 2);
const port = a => a.ports.find(p => p.type === "usb-a" && !p.connectedCableIds?.length)?.id;
const pc = assets.find(a => port(a) && assembly.query({
  type: "winprint.canonFiles",
  targetId: a.id
}).enabled);
assert.ok(pc);
const send = (a, type, params) => {
  const r = assembly.dispatch({
    commandVersion: 1,
    id: crypto.randomUUID(),
    type,
    targetId: a.id,
    params
  });
  assert.ok(r.result?.success, JSON.stringify(r));
  return r.result;
};
for (const a of devices) {
  const {
    id: spaceId
  } = assembly.query({
    type: "storage.usb.list"
  }).spaces.find(s => !s.mount && s.reserve);
  send(a, "winprint.canonOriginal", {
    loaded: true
  });
  send(a, "storage.usb.mount", {
    spaceId,
    portId: port(a)
  });
  send(a, "winprint.canonStart", {
    name: "Bon",
    destination: "usb_key",
    spaceId,
    settings: defaults
  });
  send(a, "scan.submit", {
    canonId: 1
  });
  send(a, "winprint.canonEject", {
    spaceId
  });
  send(a, "storage.usb.remove", {
    spaceId
  });
  send(pc, "storage.usb.mount", {
    spaceId,
    portId: port(pc)
  });
  assert.ok(send(pc, "winprint.canonView", {
    id: 1,
    scanner: a.id
  }).detail033.safe);
  send(pc, "storage.usb.remove", {
    spaceId
  });
  console.log(a.name, "→", pc.name, spaceId);
}
const saved = exportAutonomousPark(bank, scenario);
const restored = load(JSON.parse(JSON.stringify(saved))).bank;
assert.deepEqual(restored.exportState().assembly.modules.canonScan, saved.assembly.modules.canonScan);
if (process.env.F_OUT) {
  const resumed = restored.exportState().pedagogicalTrace;
  assert.deepEqual(resumed, saved.pedagogicalTrace);
  writeFileSync(process.env.F_OUT + "/cybernet.json", JSON.stringify({
    name: "cybernet", actor: actorId, base: raw, state: saved, resumed
  }), { mode: 0o600 });
}
console.log("CyberNet • reprise des deux copieurs PASS");
restored.destroy();
bank.destroy();
