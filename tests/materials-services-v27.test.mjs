import {assertRefus} from "./assert-refus-v29.mjs";
import { createNetworkLibrary, createLibraryParc } from "../src/network-library-v1.js";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { prepareGeneralPark, resolveSmbCredential } from "../recette-convergence-generale-v27/scenario.js";
import { createFunctionalHost } from "../src/functional-host-v26.js";
import * as identityModule from "../vendor/identity-access-v1/identity-access-core.js";
const identityTemplate = JSON.parse(
  readFileSync(new URL("../vendor/identity-access-v1/cybernet.json", import.meta.url)),
);
const scope = { studentId: "eleve-recette", tpId: "convergence-generale-v27" };
const initialUsers = {
  format: "r2d3-users",
  version: 1,
  nextId: 3,
  services: [],
  users: [
    {
      id: "user-1",
      firstName: "Camille",
      lastName: "Martin",
      active: true,
      supportLevel: 1,
      serviceIds: [],
      assetIds: [],
      accountRefs: [],
    },
    {
      id: "user-2",
      firstName: "Noa",
      lastName: "Leroy",
      active: true,
      supportLevel: 2,
      serviceIds: [],
      assetIds: [],
      accountRefs: [],
    },
  ],
};
let seq = 0;
const commandId = () => "general-test-" + ++seq;
const prepare = (mode, raw) => prepareGeneralPark({ mode, raw, identityTemplate, identityModule, commandId });
const host = ({ scenario, initialAssembly }) =>
  createFunctionalHost({
    scenario,
    initialAssembly,
    identityModule,
    resolveSmbCredential,
    scope,
    initialUsers,
    authoring: true,
    commandId,
    clock: () => "2026-12-13T14:00:00Z",
    getContext: () => ({ actorId: "user-1", provenance: "student" }),
    can: () => true,
  });
const send = (a, type, targetId, params) => {
  const r = a.dispatch({ commandVersion: 1, id: commandId(), type, targetId, params });
  assert.equal(r.status, "applied", JSON.stringify(r));
  assert.equal(r.result?.success, true, JSON.stringify(r));
  return r.result;
};

// Les quatre cas sont isolés pour empêcher un refus AD de masquer les autres.
for (const [service, type, options] of [
  ["AD DS", "identity.domain.create", { shortName: "ATELIER", dnsName: "atelier.test", login: "admin" }],
  ["SMB", "identity.smb.enable", {}],
  [
    "SMTP/IMAP",
    "mail.account.add",
    {
      email: "test@atelier.test",
      password: "fictif",
      protocol: "imap",
      smtpHost: "smtp.atelier.test",
      incomingHost: "imap.atelier.test",
    },
  ],
  [
    "HTTPS",
    "cloud.account.add",
    { url: "https://cloud.atelier.test", login: "test", password: "fictif", path: "/Documents" },
  ],
]) {
  for (const configured of [false, true])
    test("M09 · " + service + (configured ? " avec IPv4" : " sans IPv4 explicite"), () => {
      const bank = host(prepare("empty")),
        a = bank.assembly;
      const profile = bank.parc.profiles().find((p) => p.name === "Ordinateur");
      const server = bank.parc.create(profile.id, "SERVEUR").result.asset;
      const assetId = server.id,
        portId = server.ports.find((p) => p.type === "ethernet-rj45").id;
      assert.equal(bank.parc.field(assetId, "type_ordinateur", "Serveur").status, "applied");
      if (configured)
        send(a, "network.ipv4.set", assetId, {
          portId,
          configuration: {
            mode: "static",
            status: "disconnected",
            address: "192.168.10.5",
            prefix: 24,
            gateway: null,
            dns: [],
          },
        });
      bank.configureServices({ type: "identity.machine.add", assetId, portId, login: "Administrateur" });
      const before = bank.exportState();
      if (!configured) {
        // S01 : l'activation d'un service exige une configuration IPv4 explicite.
        assert.throws(() => bank.configureServices({ type, assetId, portId, ...options }), /IPv4/i);
        assertRefus(before,bank.exportState(),type);
        return;
      }
      bank.configureServices({ type, assetId, portId, ...options });
      const state = bank.exportState();
      assert.notDeepEqual(state.assembly, before.assembly);
      const restored = host(prepare("import", state));
      restored.restore(state);
      assert.deepEqual(restored.exportState(), state);
    });
}

for (const destination of ["smtp", "cloud", "smb"])
  test("M17 → M09 · dépôt " + destination + " depuis zéro", () => {
    const bank = host(prepare("empty")),
      a = bank.assembly;
    const make = (name, profile) =>
      bank.parc.create(bank.parc.profiles().find((p) => p.name === profile).id, name).result.asset;
    const srv = make("SRV", "Ordinateur"),
      mfc = make("MFC", "Photocopieur multifonction laser couleur");
    assert.equal(bank.parc.field(srv.id, "type_ordinateur", "Serveur").status, "applied");
    const port = (x) => x.ports.find((p) => p.type === "ethernet-rj45").id;
    const dns = make("DNS", "Ordinateur");
    assert.equal(bank.parc.field(dns.id,"type_ordinateur","Serveur").status,"applied");
    send(a,"network.hosted",dns.id,{service:"dns",action:"install"});
    const parc = createLibraryParc({
      parc: bank.parc,
      assembly: a,
      library: createNetworkLibrary(),
      commandId,
      singleLibrary: true,
      enforceModelPolicy: true,
    });
    const sw = parc.createFromProfile("library:profile:builtin:switch-simple", { info: { name: "SW" } })
      .result.asset;
    for (const [x, last] of [
      [srv, 1],
      [mfc, 2],
      [dns, 3],
    ]) {
      send(a, "cable.connect", "registry", { fromPortId: port(x), toPortId: sw.ports[last - 1].id });
      send(a, "network.ipv4.set", x.id, {
        portId: port(x),
        configuration: {
          mode: "static",
          status: "connected",
          address: "192.168.10." + last,
          prefix: 24,
          gateway: null,
          dns: x === mfc ? ["192.168.10.3"] : [],
        },
      });
    }
    const records = ["smtp", "cloud", "smb"].map((label) => ({
      name: label + ".atelier.test",
      type: "A",
      value: "192.168.10.1",
      ttl: 120,
    }));
    send(a, "network.dns.configure", dns.id, {
      configuration: { assetId: dns.id, enabled: true, zones: [{ domain: "atelier.test", records }] },
    });
    const op = (type, target, more = {}) =>
      bank.configureServices({ type, assetId: target.id, portId: port(target), ...more });
    op("identity.machine.add", srv, { login: "Administrateur" });
    op("identity.machine.add", mfc);
    const password = "fictif",
      document = "preuve.pdf";
    if (destination === "cloud") {
      const url = "https://cloud.atelier.test",
        login = "test",
        folderId = "folder-1";
      op("cloud.account.add", srv, { url, login, password, path: "/Documents" });
      op("cloud.client.add", mfc);
      send(a, "cloud.authenticate", mfc.id, { url, login, password });
      send(a, "scan.submit", mfc.id, { destination, folderId, document });
      assert.deepEqual(a.query({ type: "cloud.files", targetId: mfc.id, folderId }).files, [document]);
    } else if (destination === "smb") {
      op("identity.smb.enable", srv);
      const machineId = srv.id,
        principalId = bank
          .exportState()
          .assembly.modules.identity.accounts.find((x) => x.ownerId === machineId).id;
      let actorSessionId;
      const command = (type, params) =>
        send(a, "identity.command", "identity", {
          request: { type, params, ...(actorSessionId ? { actorSessionId } : {}) },
        }).data;
      actorSessionId = command("session.open", { machineId, accountId: principalId, credentialRevision: 0 })
        .session.id;
      const name = "Depot";
      const folderId = command("folder.create", { machineId, parentId: null, name }).folder.id;
      const shareId = command("share.create", { machineId, folderId, name }).share.id;
      command("share.setPermission", { shareId, principalId, level: "write" });
      command("ntfs.setPermission", { folderId, principalId, level: "write", inheritable: true });
      const path = "\\\\SRV\\Depot";
      send(a, "scan.smb.configure", mfc.id, { paths: [path] });
      send(a, "scan.smb.authenticate", mfc.id, {
        server: "SRV",
        login: "SRV\\Administrateur",
        password: "0",
      });
      send(a, "scan.submit", mfc.id, { destination, path, document });
      assert.ok(
        bank
          .exportState()
          .assembly.modules.identity.files.some((f) => f.folderId === folderId && f.name === document),
      );
    } else {
      const email = "copieur@atelier.test",
        smtpHost = "smtp.atelier.test";
      op("mail.account.add", srv, {
        email,
        password,
        protocol: "imap",
        smtpHost,
        incomingHost: "imap.atelier.test",
      });
      op("mail.client.add", mfc);
      send(a, "scan.smtp.configure", mfc.id, {
        email,
        host: smtpHost,
        port: "587",
        security: "starttls",
        username: email,
        password,
      });
      send(a, "scan.submit", mfc.id, { destination, document, to: email });
      assert.equal(bank.exportState().assembly.modules.mail[srv.id].messages.length, 1);
    }
    const state = bank.exportState(),
      restored = host(prepare("import", state));
    restored.restore(state);
    assert.deepEqual(restored.exportState(), state);
  });

test("M23 · administration HTTP native, refus sans IPv4 puis activation et arrêt persistants", () => {
  const bank = host(prepare("empty")), a = bank.assembly;
  const server = bank.parc.create(bank.parc.profiles().find(p => p.name === "Ordinateur").id, "WEB").result.asset;
  assert.equal(bank.parc.field(server.id, "type_ordinateur", "Serveur").status, "applied");
  const assetId = server.id, portId = server.ports.find(p => p.type === "ethernet-rj45").id;
  const op = enabled => bank.configureServices({type:"http.service.set", assetId, portId, enabled});
  const status = h => h.assembly.query({type:"network.applicationService", targetId:assetId, portId, service:"http"}).status;
  const before = bank.exportState();
  assert.equal(before.assembly.schemaVersion, 4);
  assert.equal(Object.hasOwn(before.assembly.modules, "scan"), false);
  assert.throws(() => op(true), /IPv4/i);
  assertRefus(before,bank.exportState(),"http.service.set");
  send(a, "network.ipv4.set", assetId, {portId, configuration:{mode:"static",status:"disconnected",address:"192.168.10.5",prefix:24,gateway:null,dns:[]}});
  op(true);
  assert.equal(status(bank), "available");
  const saved = bank.exportState();
  assert.equal(saved.assembly.schemaVersion, 4);
  assert.equal(Object.hasOwn(saved.assembly.modules, "scan"), false);
  const restored = host(prepare("import", saved));
  restored.restore(saved);
  assert.equal(status(restored), "available");
  assert.deepEqual(restored.exportState(), saved);
  op(false);
  assert.equal(status(bank), "unavailable");
  const stopped = bank.exportState();
  assert.equal(stopped.assembly.schemaVersion, 4);
  assert.equal(Object.hasOwn(stopped.assembly.modules, "scan"), false);
  const stoppedRestored = host(prepare("import", stopped));
  stoppedRestored.restore(stopped);
  assert.equal(status(stoppedRestored), "unavailable");
  assert.deepEqual(stoppedRestored.exportState(), stopped);
});
