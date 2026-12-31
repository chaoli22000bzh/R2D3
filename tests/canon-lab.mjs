import assert from "node:assert/strict";
import { fixture, open, targets, cloudLogin, smbLogin } from "./canon-fixture.mjs";
import { readCanonEvidence } from "../src/canon-evidence.js";
import { defaults } from "../src/canon-scan.js";
const cache = new Map();
function lab(destination = "smtp", goal = {}, prepare) {
  const key = JSON.stringify([destination, goal]);
  if (!cache.has(key)) cache.set(key, fixture(destination, goal));
  const data = prepare ? prepare(structuredClone(cache.get(key))) : cache.get(key),
    h = open(data);
  const {
    pc,
    mfc,
    send,
    save,
    sessionId
  } = h;
  const config = {
    pc: pc.id,
    scanner: mfc.id,
    actorId: "user-4"
  };
  const proof = (trace = save().pedagogicalTrace) => readCanonEvidence(trace, config);
  let name = 0;
  const start = (route = {}, settings = {}) => send("winprint.canonStart", {
    destination,
    ...targets[destination],
    name: "Bon" + ++name,
    settings: {
      ...defaults,
      ...settings
    },
    ...route
  });
  function scan(route, settings) {
    const r = start(route, settings);
    return r.success ? send("scan.submit", {
      canonId: r.detail033.id
    }) : r;
  }
  const view = (id, user = sessionId) => send("winprint.canonView", {
    id,
    scanner: mfc.id,
    sessionId: user
  }, pc);
  const plug = a => send("storage.usb.mount", {
    spaceId: "usb-1",
    portId: a.ports.find(p => p.type === "usb-a").id
  }, a);
  function login() {
    if (destination === "smb") assert.ok(send("scan.smb.authenticate", smbLogin).success);
    if (destination === "cloud") for (const a of [pc, mfc]) assert.ok(send("cloud.authenticate", cloudLogin, a).success);
    if (destination === "usb_key") assert.ok(plug(mfc).success);
  }
  return {
    ...h,
    proof,
    start,
    scan,
    view,
    login,
    plug,
    data
  };
}
export { lab };
