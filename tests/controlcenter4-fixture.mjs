import { fixture } from "./printer-web-fixture.mjs";
import { createAssembly } from "../src/assembly-v1.js";

export function setup(n) {
  const { scenario, pc, pc2, imp } = fixture();
  const a = scenario.registry.assets.find((x) => x.id === imp.id);
  const portId = a.ports[0].id,
    cable = a.ports[0].connectedCableIds[0];
  a.interfaceIpv4[portId] = {
    mode: "static",
    status: "connected",
    address: "192.168.1.80",
    prefix: 24,
    gateway: "192.168.1.1",
    dns: [],
  };
  if (n === 3) {
    const init = createAssembly({ scenario });
    init.dispatch({
      commandVersion: 1,
      id: "unplug",
      type: "cable.detach",
      targetId: cable,
      params: { end: 0 },
    });
    scenario.registry = init.getSnapshot().registry;
  }
  const goal = {
    source: n === 1 ? "adf" : "plate",
    type: [0, 6, 1, 5, 5][n],
    size: 0,
    color: 3,
    dpi: n === 2 ? 3 : 2,
    folder: n === 2 ? 2 : n === 4 ? 1 : 0,
    preview: n === 2,
    failure: n === 3 ? "offline" : n === 4 ? "denied" : null,
  };
  scenario.controlCenter4 = {
    devices: [{ scanner: imp.id, plate: n >= 3, adf: n === 1 }],
    stations: [{ pc: pc.id, scanner: imp.id, goal, denied: n === 4 ? [0] : [] }],
  };
  return { scenario, pc, pc2, imp, cable, portId };
}
