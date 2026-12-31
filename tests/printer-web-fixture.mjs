import assert from "node:assert/strict";
import {
  createAssetRegistry,
  installDesktopProfile,
  installMonochromePrinterProfile,
} from "../src/asset-profiles.js";
import { createRouter, configureRouterPort } from "../src/router-interfaces-v1.js";
import { configureRouterDhcp } from "../src/router-dhcp-service-v1.js";
import { addTestSwitchPorts, usePrinterMedium, wireTestPorts } from "./assembly-test-media.mjs";
const ok = (r) => assert.equal(r.success, true, JSON.stringify(r));
export function fixture(model = "MFC-L5700DN") {
  const r = createAssetRegistry(),
    profile = installDesktopProfile(r).profile,
    swp = r.createProfile("Switch simple").profile;
  const medium = "ethernet-rj45";
  ok(r.addPortGroup(profile.id, { type: medium, prefix: "LAN", start: 1, count: 1 }));
  addTestSwitchPorts(r, swp, [medium, medium, medium, medium]);
  ok(r.setProfileNetworkCapability(swp.id, "ethernet-switching", true));
  const pc = r.createAsset(profile.id, { name: "PC-JULIE" }).asset,
    pc2 = r.createAsset(profile.id, { name: "PC-02" }).asset;
  const imp = r.createAsset(usePrinterMedium(r, installMonochromePrinterProfile(r).profile, medium).id, {
    name: "BROTHER-01",
  }).asset;
  const sw = r.createAsset(swp.id, { name: "SW" }).asset,
    rt = createRouter(r, { name: "Routeur DHCP", ports: 4 }).asset;
  const lan = rt.ports[1],
    gateway = "192.168.1.1";
  ok(configureRouterPort(r, rt.id, lan.id, { role: "lan", mode: "static", address: gateway, prefix: 24 }));
  ok(
    configureRouterDhcp(r, rt.id, {
      enabled: true,
      pools: [
        {
          id: "lan",
          portId: lan.id,
          start: "192.168.1.87",
          end: "192.168.1.99",
          prefix: 24,
          gateway,
          dns: [],
          leaseSeconds: 3600,
        },
      ],
    }),
  );
  for (const [i, a] of [pc, pc2].entries()) {
    ok(r.setAssetField(a.id, "type_ordinateur", "PC fixe"));
    ok(
      r.setAssetInterfaceIpv4(a.id, a.ports[0].id, {
        mode: "static",
        status: "connected",
        address: "192.168.1." + (26 + i),
        prefix: 24,
        gateway,
        dns: [],
      }),
    );
  }
  ok(
    r.setAssetInterfaceIpv4(imp.id, imp.ports[0].id, {
      mode: "dhcp",
      status: "disconnected",
      address: null,
      prefix: null,
      gateway: null,
      dns: [],
    }),
  );
  [pc.ports[0], pc2.ports[0], imp.ports[0], lan].forEach((port, i) => wireTestPorts(r, port, sw.ports[i]));
  const scenario = {
    format: "r2d3-assembly-scenario",
    schemaVersion: 1,
    scenarioId: "web33",
    scenarioVersion: "1",
    registry: r.exportState(),
  };
  Object.assign(
    scenario.registry.assets.find((a) => a.id === imp.id),
    { manufacturer: "Brother", model },
  );
  return { scenario, pc, pc2, imp };
}
