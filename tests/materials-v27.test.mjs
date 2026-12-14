import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { emptyGeneralScenario } from "../src/general-profiles-v27.js";
import { projectIpv4, projectVpn } from "../src/archir-ipv4-v1.js";
import { projectVlans } from "../src/archir-ethernet-v1.js";
import { createAssembly } from "../src/assembly-v1.js";
import { createParc } from "../src/parc-core-v1.js";
import { catalog } from "./materials-catalog-v27.mjs";
import { createNetworkLibrary, createLibraryParc, networkFamily } from "../src/network-library-v1.js";
import { projectActivePark } from "../src/archir-core-v1.js";
import { projectGeography } from "../src/archir-geography-v1.js";

function applied(r) {
  assert.equal(r.status, "applied", JSON.stringify(r));
  assert.equal(r.result.success, true);
  return r.result;
}
for (const [name, profile, type, family] of catalog)
  test(name + " " + (type || profile) + " depuis zéro", () => {
    const scenario = emptyGeneralScenario(),
      assembly = createAssembly({ scenario });
    let seq = 0;
    const commandId = () => String(++seq);
    const parc = createLibraryParc({
      assembly,
      parc: createParc({ assembly, commandId, can: () => true }),
      library: createNetworkLibrary(),
      commandId,
      enforceModelPolicy: true,
      singleLibrary: true,
    });
    const send = (type, targetId, params) =>
      applied(assembly.dispatch({ commandVersion: 1, id: commandId(), type, targetId, params }));
    assert.deepEqual(assembly.query({ type: "asset.list" }).assets, []);
    function add(profile, name) {
      const key = parc.creationProfiles().find((p) => p.name === profile)?.id;
      assert.ok(key, profile);
      return applied(
        parc.creationDefinition(key)
          ? parc.createFromProfile(key, { info: { name } })
          : parc.create(key, name),
      ).asset;
    }
    const { id } = add(profile, name);
    if (type) applied(parc.field(id, "type_ordinateur", type));
    if(["M21","M22"].includes(name))send("network.hosted",id,{action:"install",service:name==="M21"?"dhcp":"dns"});
    applied(parc.update(id, { name, manufacturer: "Atelier", model: "Essai", serialNumber: "SN-" + name }));
    const asset = () => parc.detail(id).asset;
    assert.equal(asset().serialNumber, "SN-" + name);
    if (family) assert.equal(networkFamily(asset()), family);
    if (type) {
      assert.equal(asset().values.type_ordinateur, type);
      const component = (kind, info) => send("component.add", id, { kind, info });
      component("cpu", { quantite: 1 });
      component("ram", { quantite: 2, capaciteGo: 16 });
      component("disk", { type: "SSD NVMe", capaciteGo: 500 });
      assert.equal(asset().ramModules[0].capaciteGo, 16);
      assert.equal(asset().processors.length, 1);
      assert.equal(assembly.query({ type: "storage.layout", targetId: id }).supports.length, 1);
      if (["PC portable", "Tout-en-un"].includes(type)) {
        component("screen", { diagonale: 15.6, resolution: "1920 x 1080", tactile: false, typeDalle: "IPS" });
        component("camera", { microphone: true });
        assert.ok(asset().integratedScreen && asset().integratedCamera.microphone);
      }
      if (["Smartphone", "Tablette"].includes(type)) {
        applied(parc.addExtension(id, { type: "cellular", prefix: "SIM", start: 1, count: 1, digits: 1 }));
        assert.ok(asset().ports.some((p) => p.type === "cellular"));
        const portId = asset().ports.find((p) => p.type === "cellular").id;
        send("network.cellular.configure", id, { portId, sim: "5G", active: true });
      }
    }
    if (name === "M14") assert.ok(asset().netCamera);
    if (name === "M17") assert.ok(asset().scanner);
    if (["M15", "M16", "M17"].includes(name)) {
      assert.ok(asset().printerConsumables);
      assert.equal(assembly.query({ type: "print.status", targetId: id }).status, "ok");
    }
    const port = profile === "Écran" ? "hdmi" : "ethernet-rj45";
    const find = (a) => a.ports.find((p) => p.type === port).id;
    const peer = add("Ordinateur", "Témoin");
    const path = {
      fromPortId: family === "box" ? asset().boxConfig.ports.lanPortIds[0] : find(asset()),
      toPortId: find(peer),
    };
    send("cable.connect", "registry", path);
    let verify = () => {};
    if (family?.startsWith("switch")) {
      const other = add("Ordinateur", "Second");
      send("cable.connect", "registry", { fromPortId: asset().ports[1].id, toPortId: find(other) });
      for (const [x, last] of [
        [peer, 1],
        [other, 2],
      ])
        send("network.ipv4.set", x.id, {
          portId: find(x),
          configuration: {
            mode: "static",
            status: "connected",
            address: "192.168.30." + last,
            prefix: 24,
            gateway: null,
            dns: [],
          },
        });
      verify = (a) =>
        assert.equal(
          a.query({
            type: "network.ping",
            sourceId: peer.id,
            sourcePortId: find(peer),
            targetId: other.id,
            targetPortId: find(other),
          }).success,
          true,
        );
    }
    if (family === "wifi") {
      const client = add("Ordinateur", "Sans fil"),
        portId = client.ports.find((p) => p.type === "wifi").id;
      const ssid = asset().wifiConfig.ssids[0];
      send("network.wifi.set", client.id, {
        portId,
        configuration: { ssid: ssid.name, security: "open", password: "" },
      });
      send("network.wifi.connect", client.id, { portId, apId: id, ssidId: ssid.id });
      verify = (a) =>
        assert.equal(
          a.query({ type: "network.wifi.association", targetId: client.id, portId }).success,
          true,
        );
    }
    if (family === "box") {
      const portId = find(peer);
      send("network.ipv4.set", peer.id, {
        portId,
        configuration: {
          mode: "dhcp",
          status: "disconnected",
          address: null,
          prefix: null,
          gateway: null,
          dns: [],
        },
      });
      assert.equal(send("network.dhcp.request", peer.id, { portId }).configuration.address, "192.168.1.100");
      verify = (a) =>
        assert.equal(
          a.query({ type: "network.interfaces", targetId: peer.id }).interfaces.find((p) => p.id === portId)
            .ipv4.address,
          "192.168.1.100",
        );
    }
    if (family === "router") {
      assert.equal(asset().ports.length, 4);
      const portId = asset().ports[1].id;
      const isp = send("cable.internet.add", "registry", { type: "ethernet-rj45" }).port;
      send("cable.connect", "registry", { fromPortId: portId, toPortId: isp.id });
      verify = (a) => assert.ok(projectIpv4(a).nodes.some((n) => n.kind === "internet"));
    }
    if (name === "M17") {
      send("storage.usb.mount", id, {
        spaceId: "usb-1",
        portId: asset().ports.find((p) => p.type === "usb-a").id,
      });
      assert.equal(
        send("scan.submit", id, { destination: "usb_key", spaceId: "usb-1", document: "preuve.pdf" }).code,
        "scan_completed",
      );
      verify = (a) =>
        assert.deepEqual(a.query({ type: "storage.files", targetId: id, letter: "D:" }).files, [
          "preuve.pdf",
        ]);
    }
    const ip = !family && name !== "M13";
    if (ip) {
      for (const [target, portId, last] of [
        [id, path.fromPortId, 1],
        [peer.id, path.toPortId, 2],
      ]) {
        send("network.ipv4.set", target, {
          portId,
          configuration: {
            mode: "static",
            status: "connected",
            address: "192.168.42." + last,
            prefix: 24,
            gateway: null,
            dns: name === "M22" && last === 2 ? ["192.168.42.1"] : [],
          },
        });
      }
      if (name === "M21") {
        send("network.dhcp.configure", id, {
          configuration: {
            assetId: id,
            enabled: true,
            pools: [
              {
                id: "lan",
                start: "192.168.42.100",
                end: "192.168.42.110",
                prefix: 24,
                gateway: "192.168.42.1",
                dns: [],
                leaseSeconds: 600,
              },
            ],
          },
        });
        const portId = find(peer);
        send("network.ipv4.set", peer.id, {
          portId,
          configuration: {
            mode: "dhcp",
            status: "disconnected",
            address: null,
            prefix: null,
            gateway: null,
            dns: [],
          },
        });
        assert.equal(
          send("network.dhcp.request", peer.id, { portId }).configuration.address,
          "192.168.42.100",
        );
      }
      if (name === "M22") {
        send("network.dns.configure", id, {
          configuration: {
            assetId: id,
            enabled: true,
            zones: [
              {
                domain: "atelier.test",
                records: [{ name: "pc.atelier.test", type: "A", value: "192.168.42.2", ttl: 120 }],
              },
            ],
          },
        });
        verify = (a) =>
          assert.equal(
            a.query({
              type: "network.dns.resolve",
              targetId: peer.id,
              portId: find(peer),
              name: "pc.atelier.test",
            }).address,
            "192.168.42.2",
          );
      }
      if (asset().printerConsumables)
        send("print.submit", id, {
          sourceAssetId: peer.id,
          sourcePortId: path.toPortId,
          targetPortId: path.fromPortId,
          document: "épreuve.pdf",
          pages: 1,
        });
    }
    const state = assembly.exportState();
    const restored = createAssembly({ scenario, savedState: JSON.parse(JSON.stringify(state)) });
    assert.deepEqual(restored.exportState(), state);
    for (const a of [assembly, restored]) {
      verify(a);
      if (["Smartphone", "Tablette"].includes(type)) {
        const portId = asset().ports.find((p) => p.type === "cellular").id;
        assert.equal(a.query({ type: "network.cellular.status", targetId: id, portId }).connected, true);
      }
      assert.equal(a.query({ type: "cable.path", ...path }).connected, true);
      if (ip) {
        assert.equal(
          a.query({
            type: "network.ping",
            sourceId: peer.id,
            sourcePortId: path.toPortId,
            targetId: id,
            targetPortId: path.fromPortId,
          }).success,
          true,
        );
        assert.ok(projectIpv4(a).nodes.some((n) => n.name === "192.168.42.0/24" && n.observed));
      }
      assert.equal(
        projectVlans(a).links.some((l) => l.ends.some((e) => e.assetId === id)),
        port !== "hdmi",
      );
      assert.deepEqual(projectVpn(a).edges, []);
      assert.ok(projectGeography(a).unplaced.some((n) => n.id === id));
      assert.ok(projectActivePark(a).nodes.some((n) => n.id === id));
    }
  });

test("M20 M23–M29 · bâtiment, brassage, profil libre, HTTP et rupture", () => {
  const scenario = emptyGeneralScenario();
  let a = createAssembly({ scenario }),
    seq = 0;
  const send = (type, targetId, params) =>
    applied(a.dispatch({ commandVersion: 1, id: String(++seq), type, targetId, params }));
  const create = (type, params) => send(type + ".create", "registry", params);
  let placeId = null;
  for (const name of ["Site", "Bâtiment", "Étage", "Salle", "Baie"])
    placeId = create("place", { name, parentId: placeId }).place.id;
  const panel = create("panel", { placeId, name: "Panneau", count: 2, start: 1 }).panel.ports[0];
  const outlet = create("outlet", { placeId, name: "Prise" }).outlet.ports[0];
  const wire = (from, to) =>
    send("cable.connect", "registry", { fromPortId: from.id, toPortId: to.id }).cableId;
  const permanent = wire(panel.back, outlet.back);
  const profile = create("profile", { name: "Capteur local" }).profile.id;
  const { key } = send("profile.field.add", profile, {
    field: { label: "Capacité", type: "number", unit: "Go" },
  }).field;
  for (const [type, prefix] of [
    ["ethernet-rj45", "RJ"],
    ["ethernet-fibre", "LC"],
  ])
    send("profile.port.add", profile, { group: { type, prefix, start: 1, count: 1, digits: 1 } });
  const client = create("asset", { profileId: profile, info: { name: "M20" } }).asset;
  send("asset.field", client.id, { key, value: 32 });
  const pc = a.query({ type: "profile.list" }).profiles.find((p) => p.name === "Ordinateur");
  const server = create("asset", { profileId: pc.id, info: { name: "M23" } }).asset;
  send("asset.field", server.id, { key: "type_ordinateur", value: "Serveur" });
  send("asset.move", server.id, { placeId });
  const port = server.ports.find((p) => p.type === "ethernet-rj45");
  wire(client.ports[0], outlet.front);
  wire(panel.front, port);
  const isp = send("cable.internet.add", "registry", { type: "ethernet-fibre" }).port;
  wire(isp, client.ports[1]);
  for (const [asset, p, last] of [
    [client, client.ports[0], 1],
    [server, port, 2],
  ])
    send("network.ipv4.set", asset.id, {
      portId: p.id,
      configuration: {
        mode: "static",
        status: "connected",
        address: "192.168.22." + last,
        prefix: 24,
        gateway: null,
        dns: [],
      },
    });
  const reach = () =>
    a.query({
      type: "network.applicationReachability",
      service: "http",
      sourceId: client.id,
      sourcePortId: client.ports[0].id,
      targetId: server.id,
      targetPortId: port.id,
    }).status;
  send("network.setApplicationService", server.id, { portId: port.id, service: "http", enabled: false });
  assert.equal(reach(), "unreachable");
  send("network.setApplicationService", server.id, { portId: port.id, service: "http", enabled: true });
  assert.equal(reach(), "reachable");
  const savedState = a.exportState();
  a = createAssembly({ scenario, savedState });
  assert.deepEqual(a.exportState(), savedState);
  assert.equal(a.query({ type: "asset.get", targetId: client.id }).asset.values[key], 32);
  assert.equal(reach(), "reachable");
  send("cable.detach", permanent, { end: 0 });
  assert.equal(reach(), "unreachable");
});

test("Fidélité des six feuilles natives et chargement par le banc", () => {
  // Blobs Git du référentiel de thèmes autorisé, figé au commit
  // 11c89056c855c3ace9d160024c75e9223885a5ce, et non de l'ancien banc d'accès distant.
  const expected = {
    box: "287128b55834c44848c09d4b51a2ed2e03def139",
    switch: "f6a1cf7c227963893d260f2c73f88caeb71b2d19",
    wifi: "ed3cabbc5456c1fdc3737526b4da320a984eaf8d",
    netcam: "61c2b52f5fa723962d64ec02423ec51f82060e1c",
    mfc: "45effd1b1b9e6b7c21e1131202578802faabc878",
    printer: "4150bbef26c268e4df0e926939774d364778933c",
  };
  const read = (path) => readFileSync(new URL("../" + path, import.meta.url));
  const html = read("recette-convergence-generale-v27/index.html").toString("utf8");
  for (const [family, sha] of Object.entries(expected)) {
    const path = "src/" + family + "-admin-ui-v1.css";
    assert.ok(html.includes('href="../' + path), path);
    const bytes = read(path);
    const blob = createHash("sha1").update("blob " + bytes.length + "\0").update(bytes).digest("hex");
    assert.equal(blob, sha, path);
  }
});

const connectors = {
  "ethernet-rj45": "rj45-male",
  "ethernet-fibre": "lc-plug",
  "usb-a": "usb-a-plug",
  "usb-b": "usb-b-plug",
  "usb-c": "usb-c-plug",
  hdmi: "hdmi-plug",
  vga: "vga-male",
  dvi: "dvi-male",
  displayport: "displayport-plug",
  "mini-displayport": "mini-displayport-plug",
  db9: "db9-female",
};
for (const [type, plug] of Object.entries(connectors))
  test("M26 C07–09 · " + type + " · deux extrémités, retrait et reprise", () => {
    const scenario = emptyGeneralScenario(),
      a = createAssembly({ scenario });
    let seq = 0;
    const run = (type, targetId, params) =>
      a.dispatch({ type, targetId, params, commandVersion: 1, id: String(++seq) });
    const profileId = applied(run("profile.create", "registry", { name: "Banc de connectique" })).profile.id;
    applied(
      run("profile.port.add", profileId, { group: { type, prefix: "P", count: 1, start: 1, digits: 1 } }),
    );
    const [fromPortId, toPortId] = ["A", "B"].map(
      (name) => applied(run("asset.create", "registry", { profileId, info: { name } })).asset.ports[0].id,
    );
    const path = { fromPortId, toPortId };
    const connected = (h) => h.query({ type: "cable.path", ...path }).connected;
    const { cable, cableId } = applied(run("cable.connect", "registry", path));
    assert.deepEqual(cable.connectors, [plug, plug]);
    assert.equal(connected(a), true);
    applied(run("cable.detach", cableId, { end: 1 }));
    assert.equal(connected(a), false);
    const savedState = a.exportState();
    assert.equal(run("cable.attach", cableId, { end: 1, portId: fromPortId }).status, "rejected");
    assert.deepEqual(a.exportState(), savedState);
    const restored = createAssembly({ scenario, savedState });
    assert.equal(connected(restored), false);
    applied(
      restored.dispatch({
        commandVersion: 1,
        id: "reprise",
        type: "cable.attach",
        targetId: cableId,
        params: { end: 1, portId: toPortId },
      }),
    );
    assert.equal(connected(restored), true);
  });
