import {assertRefus} from "./assert-refus-v29.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { agency, directory, eth, email, openAgency, password, url } from "./agency-v27.mjs";
import { createAssemblyRemoteAccess } from "../src/assembly-remote-access-v1.js";
import { defaultNetworkProfiles, networkFamily } from "../src/network-library-v1.js";
import { createAssemblyAdminRegistry } from "../src/assembly-network-admin-v1.js";
import { addSwitchVlan, setSwitchAccessPort, setSwitchTrunkPort } from "../src/vlan-v1.js";
import { configureWifiAp } from "../src/wifi-ap-v1.js";
import { configureRouterPort } from "../src/router-interfaces-v1.js";
import { configureRemoteVpn } from "../src/router-vpn-remote-v1.js";
import { executeWindowsNetworkCommand } from "../src/assembly-windows-network-v1.js";

function reload(bank) {
  const raw = JSON.parse(JSON.stringify(bank.exportState()));
  assert.equal(raw.version, 2);
  const restored = openAgency(raw);
  assert.deepEqual(restored.bank.exportState(), raw);
  return restored;
}
test("Accueil • impression, scan USB et Cloud, escalade et retour V2", () => {
  const { bank, pc, mfc, srv, send, query, dispatch, requester, ticket } = agency();
  const ip = query("network.interfaces", pc).interfaces.find((i) => i.id === eth(pc)).ipv4;
  assert.equal(ip.address, "192.168.10.100");
  assert.deepEqual(ip.dns, ["192.168.10.2"]);
  const document = "dossier.pdf",
    spaceId = "usb-1",
    folderId = "folder-1";
  send("print.submit", mfc, {
    sourceAssetId: pc.id,
    sourcePortId: eth(pc),
    targetPortId: eth(mfc),
    document,
    pages: 2,
  });
  const mount = (a) =>
    send("storage.usb.mount", a, { spaceId, portId: a.ports.find((p) => p.type === "usb-a").id });
  mount(mfc);
  send("scan.submit", mfc, { destination: "usb_key", document, spaceId });
  send("storage.usb.remove", mfc, { spaceId });
  mount(pc);
  const usb = (q) => q("storage.files", pc, { letter: "D:" }).files;
  assert.deepEqual(usb(query), [document]);
  send("storage.file.write", pc, { letter: "D:", file: "note.txt" });
  assert.deepEqual(usb(query).sort(), [document, "note.txt"]);
  const login = { url, login: "lea", password };
  for (const a of [pc, mfc]) send("cloud.authenticate", a, login);
  const https = (enabled) =>
    send("network.setApplicationService", srv, { portId: eth(srv), service: "https", enabled });
  const params = { destination: "cloud", document, folderId };
  https(false);
  const failed = dispatch("scan.submit", mfc, params);
  assert.equal(failed.status, "applied");
  assert.equal(failed.result.success, false);
  bank.tickets.command("escalate", { ticketId: ticket.id, n2: "user-5" });
  const before = bank.exportState();
  assert.throws(() => bank.users.setActive("user-5", false), /escalade|ticket/i);
  assertRefus(before,bank.exportState(),"users.setActive");
  https(true);
  const files = (q) => q("cloud.files", pc, { folderId });
  assert.deepEqual(files(query).files, []);
  send("scan.submit", mfc, params);
  assert.deepEqual(files(query).files, [document]);
  const r = reload(bank);
  assert.deepEqual(usb(r.query).sort(), [document, "note.txt"]);
  assert.equal(files(r.query).success, false);
  r.send("cloud.authenticate", pc, login);
  assert.deepEqual(files(r.query).files, [document]);
  assert.equal(r.bank.tickets.isBusy("user-5"), true);
  assert.deepEqual(r.bank.users.getUser(requester).assetIds, [pc.id, mfc.id]);
  r.context.actorId = "user-5";
  r.bank.tickets.command("return", { ticketId: ticket.id });
  r.context.actorId = "user-4";
  r.bank.tickets.command("resolve", { ticketId: ticket.id });
  r.bank.tickets.command("close", { ticketId: ticket.id });
  assert.equal(r.bank.tickets.hasOpenResponsibility("user-4"), false);
  const saved = r.bank.exportState();
  // Échec tardif dans D3 après validation du registre et de Users.
  const invalid = structuredClone(saved);
  invalid.users.users.find((u) => u.id === requester).lastName = "Remplacé";
  invalid.d3.tickets[0].assignee = "inconnu";
  assert.throws(() => r.bank.restore(invalid), /Référence technicien invalide/);
  assert.deepEqual(r.bank.exportState(), saved);
  assert.throws(
    () => r.bank.restore({ ...saved, scope: { ...saved.scope, tpId: "autre" } }),
    /incompatible/i,
  );
  assert.deepEqual(r.bank.exportState(), saved);
});
test("Accueil • scan SMTP reçu dans Outlook sous la session de Léa", () => {
  const h = agency(),
    { send, pc, mfc, bank, query } = h;
  const { sessionId } = directory(h);
  const sender = "scan@agence.test";
  send("scan.smtp.configure", mfc, {
    email: sender,
    host: "smtp.agence.test",
    port: "587",
    security: "starttls",
    username: sender,
    password,
  });
  send("scan.submit", mfc, { destination: "smtp", document: "contrat.pdf", to: email });
  const cfg = bank.serviceDefinitions().mail.servers[0].scenario.accounts.find((a) => a.email === email);
  const account = { id: "accueil", email, type: cfg.type, ...cfg.settings };
  send("outlook.operation", pc, { sessionId, account, operation: "validate", data: {} });
  const messages = (q) => q("outlook.messages", pc, { sessionId, email }).messages;
  assert.equal(messages(query).length, 1);
  assert.equal(messages(query)[0].from, sender);
  assert.deepEqual(messages(query)[0].attachments, [{ name: "contrat.pdf", type: "application/pdf" }]);
  send("outlook.operation", pc, {
    sessionId,
    account,
    operation: "send",
    data: { to: sender, subject: "Reçu", body: "Accusé de réception" },
  });
  const sent = bank.exportState().assembly.modules.mail[h.srv.id].messages;
  assert.ok(sent.some((m) => m.from === email && m.accountEmail === sender && m.subject === "Reçu"));
  assert.deepEqual(messages(reload(bank).query), messages(query));
});
test("Accueil • premier droit NTFS et dépôt SMB depuis un parc vide", () => {
  const h = agency(),
    { send, dispatch, bank, srv, mfc, query } = h;
  const { serverAdmin: manage, dl, sessionId } = directory(h);
  const folderId = manage("folder.create", { machineId: srv.id, parentId: null, name: "Accueil" }).folder.id;
  const shareId = manage("share.create", { machineId: srv.id, folderId, name: "Accueil" }).share.id;
  manage("ntfs.setPermission", { folderId, principalId: dl, level: "write", inheritable: true });
  const access = (level) => manage("share.setPermission", { shareId, principalId: dl, level });
  access("write");
  const path = String.raw`\\SRV-AGENCE\Accueil`;
  send("scan.smb.configure", mfc, { paths: [path] });
  send("scan.smb.authenticate", mfc, { server: srv.name, login: "AGENCE\\lea", password: "0" });
  send("scan.submit", mfc, { destination: "smb", path, document: "devis.pdf" });
  const browse = (q) =>
    q("identity.query", null, {
      request: { type: "smb.folderBrowse", sessionId, folderId, shareId },
    }).data.files.map((f) => f.name);
  assert.deepEqual(browse(query), ["devis.pdf"]);
  access("read");
  const denied = dispatch("scan.submit", mfc, { destination: "smb", path, document: "refus.pdf" });
  assert.equal(denied.result.code, "smb_share_insufficient_permission");
  const r = reload(bank);
  assert.deepEqual(browse(r.query), ["devis.pdf"]);
  assert.equal(r.query("scan.smb.status", mfc).identity, null);
});

test("Référence • AGDLP, retrait et rétablissement du droit SMB sur le MFC", () => {
  const { bank, context, query, send, dispatch } = openAgency(undefined, "reference");
  const mfc = query("asset.list").assets.find((a) => a.name === "MFC01");
  const pc = query("asset.list").assets.find((a) => a.name === "PC01");
  const julie = bank.users.listAccounts().find((a) => a.login === "julie");
  context.identitySessionId = "session-1";
  assert.equal(bank.users.openAgdlp(julie).reference.context, "domain-1");
  const path = String.raw`\\SRV-FICHIERS\Comptabilite`;
  send("scan.smb.authenticate", mfc, {
    server: "SRV-FICHIERS",
    login: "CYBERNET\\julie",
    password: "demo-julie",
  });
  const sessionId = send("identity.command", "identity", {
    request: {
      type: "session.open",
      params: { machineId: pc.id, accountId: "account-2", credentialRevision: 0 },
    },
  }).data.session.id;
  const permission = (level) =>
    send("identity.command", "identity", {
      request: {
        type: "share.setPermission",
        actorSessionId: "session-1",
        params: { shareId: "share-1", principalId: "group-2", level },
      },
    });
  const params = { destination: "smb", path, document: "compta.pdf" };
  permission("read");
  const before = bank.exportState().assembly.modules.identity;
  const denied = dispatch("scan.submit", mfc, params);
  assert.equal(denied.result.code, "smb_share_insufficient_permission");
  assert.deepEqual(bank.exportState().assembly.modules.identity, before);
  permission("write");
  send("scan.submit", mfc, params);
  const r = reload(bank);
  const listing = r.query("identity.query", null, {
    request: { type: "smb.folderBrowse", sessionId, shareId: "share-1", folderId: "folder-2" },
  });
  assert.equal(listing.success, true, JSON.stringify(listing));
  assert.ok(listing.data.files.some((file) => file.name === params.document));
  assert.equal(
    r.bank
      .exportState()
      .assembly.modules.identity.files.filter((f) => f.folderId === "folder-2" && f.name === params.document)
      .length,
    1,
  );
  assert.equal(r.query("scan.smb.status", mfc).identity, null);
});

test("Assistance • TeamViewer suspendu, réparation sur place et RDS limité au support", () => {
  const h = agency(),
    { bank, pc, srv, support, cables, send } = h;
  const { sessionId, lea, tech, serverAdmin } = directory(h);
  const groupId = serverAdmin("group.create", { kind: "machine-local", ownerId: srv.id, name: "RDS" }).group
    .id;
  serverAdmin("group.addMember", { groupId, memberType: "account", memberId: tech });
  const endpoint = (a) => ({ assetId: a.id, portId: eth(a) });
  const teamviewer = { partnerId: "123456789", password: "4321" };
  let n = 0;
  const remote = createAssemblyRemoteAccess({
    assembly: bank.assembly,
    commandId: () => "support-" + ++n,
    source: endpoint(support),
    can: () => true,
    targets: [
      {
        ...endpoint(pc),
        kind: "computer",
        modes: ["local", "teamviewer"],
        teamviewer,
        userSessionId: sessionId,
      },
      { ...endpoint(srv), kind: "server", modes: ["rds"], rdsGroupIds: [groupId] },
    ],
  });
  const ok = (r) => assert.equal(r.status, "ok", JSON.stringify(r));
  const row = () => remote.observe().find((r) => r.assetId === pc.id);
  try {
    assert.equal(remote.beginTeamViewer(pc.id).code, "authorization_required");
    ok(remote.setTeamViewerAuthorization(pc.id, true));
    ok(
      remote.connectTeamViewer(
        remote.beginTeamViewer(pc.id).attempt,
        teamviewer.partnerId,
        teamviewer.password,
      ),
    );
    assert.equal(row().sessionId, sessionId);
    const scope = remote.scopedAssembly(pc.id);
    const cable = cables.find(
      (c) =>
        c.id ===
        h.query("network.interfaces", pc).interfaces.find((i) => i.id === eth(pc)).connectedCableIds[0],
    );
    assert.equal(
      scope.dispatch({
        commandVersion: 1,
        id: "remote-cut",
        type: "cable.detach",
        targetId: cable.id,
        params: { end: 0 },
      }).code,
      "physical_forbidden",
    );
    send("cable.detach", cable, { end: 0 });
    assert.equal(row().state, "suspended");
    assert.equal(remote.scopedAssembly(pc.id), null);
    ok(remote.close(pc.id));
    ok(remote.openLocal(pc.id));
    assert.equal(row().sessionId, sessionId);
    assert.equal(
      remote.scopedAssembly(pc.id).dispatch({
        commandVersion: 1,
        id: "local-repair",
        type: "cable.attach",
        targetId: cable.id,
        params: { end: 0, portId: eth(pc) },
      }).status,
      "applied",
    );
    assert.equal(row().networkAvailable, true);
    assert.equal(remote.openRds(srv.id, lea, 0).code, "rds_permission_required");
    ok(remote.openRds(srv.id, tech, 0));
    assert.equal(
      remote.scopedAssembly(srv.id).dispatch({
        commandVersion: 1,
        id: "stop-smb",
        type: "network.setApplicationService",
        targetId: srv.id,
        params: { portId: eth(srv), service: "smb", enabled: false },
      }).code,
      "operation_forbidden",
    );
  } finally {
    remote.destroy();
  }
});

function network(h) {
  let n = 0;
  const commandId = () => "reseau-" + ++n;
  const admin = createAssemblyAdminRegistry({ assembly: h.bank.assembly, commandId });
  function add(family, name) {
    const profile = defaultNetworkProfiles().find((p) => networkFamily(p) === family);
    return h.send("asset.library.create", "registry", { profile, info: { name } }).asset;
  }
  const wire = (fromPortId, toPortId) => h.send("cable.connect", "registry", { fromPortId, toPortId });
  const ok = (r) => assert.equal(r.success, true, JSON.stringify(r));
  return { admin, add, wire, ok, commandId };
}
test("Mobilité • Wi-Fi professionnel, VLAN, bail, résolution et impression", () => {
  const h = agency(),
    { sw, make, send, dispatch, query, mfc } = h;
  const { admin, add, wire, ok } = network(h);
  const laptop = make("PC-MOBILE"),
    ap = add("wifi", "AP-ACCUEIL");
  const portId = laptop.ports.find((p) => p.type === "wifi").id;
  ok(addSwitchVlan(admin, sw.id, 10, "Accueil"));
  for (const p of sw.ports.slice(0, 7)) ok(setSwitchAccessPort(admin, sw.id, p.id, 10));
  ok(setSwitchTrunkPort(admin, sw.id, sw.ports[7].id, [10]));
  wire(eth(ap), sw.ports[7].id);
  const security = "wpa2-personal",
    ssid = "AGENCE";
  ok(
    configureWifiAp(admin, ap.id, {
      enabled: true,
      ssids: [
        {
          id: "pro",
          name: ssid,
          enabled: true,
          security,
          password,
          clientIsolation: false,
          vlanNumber: 10,
          bands: ["5"],
        },
      ],
    }),
  );
  send("network.ipv4.set", laptop, {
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
  const configure = (password) =>
    send("network.wifi.set", laptop, { portId, configuration: { ssid, security, password } });
  const params = { portId, apId: ap.id, ssidId: "pro" };
  configure("mauvais-code");
  assert.equal(dispatch("network.wifi.connect", laptop, params).status, "rejected");
  assert.equal(query("network.wifi.association", laptop, { portId }).code, "not_associated");
  configure(password);
  send("network.wifi.connect", laptop, params);
  const lease = send("network.dhcp.request", laptop, { portId });
  assert.equal(lease.configuration.address, "192.168.10.101");
  assert.equal(
    query("network.dns.resolve", laptop, { portId, name: "imap.agence.test" }).address,
    "192.168.10.4",
  );
  const job = {
    sourceAssetId: laptop.id,
    sourcePortId: portId,
    targetPortId: eth(mfc),
    document: "accueil.pdf",
    pages: 1,
  };
  send("print.submit", mfc, job);
  ok(addSwitchVlan(admin, sw.id, 20, "Invités"));
  ok(setSwitchAccessPort(admin, sw.id, sw.ports[3].id, 20));
  assert.equal(dispatch("print.submit", mfc, job).result.success, false);
  ok(setSwitchAccessPort(admin, sw.id, sw.ports[3].id, 10));
  send("print.submit", mfc, job);
});

test("Télétravail • DNS poussé, HTTPS et diagnostic Windows via VPN non persistant", () => {
  const h = agency(),
    { bank, sw, make, srv, send, query } = h;
  const { admin, add, wire, ok, commandId } = network(h);
  const client = make("PC-NOMADE"),
    router = add("router", "RTR-AGENCE");
  const [wan, lan] = router.ports;
  const serverAddress = "203.0.113.1",
    portId = eth(client);
  ok(
    configureRouterPort(admin, router.id, wan.id, {
      role: "wan",
      mode: "static",
      address: serverAddress,
      prefix: 24,
    }),
  );
  ok(
    configureRouterPort(admin, router.id, lan.id, {
      role: "lan",
      mode: "static",
      address: "192.168.10.1",
      prefix: 24,
    }),
  );
  wire(portId, wan.id);
  wire(sw.ports[7].id, lan.id);
  send("network.ipv4.set", client, {
    portId,
    configuration: {
      mode: "static",
      status: "connected",
      address: "203.0.113.2",
      prefix: 24,
      gateway: serverAddress,
      dns: [],
    },
  });
  const username = "lea";
  ok(
    configureRemoteVpn(admin, router.id, {
      wanPortId: wan.id,
      lanPortId: lan.id,
      vpnNetwork: "10.10.10.0",
      vpnPrefix: 24,
      username,
      password,
      enabled: true,
      dnsServers: ["192.168.10.2"],
    }),
  );
  const resolve = (q) => q("network.dns.resolve", client, { portId, name: "cloud.agence.test" });
  const https = (q) =>
    q("network.applicationReachability", srv, {
      targetPortId: eth(srv),
      sourceId: client.id,
      sourcePortId: portId,
      service: "https",
    });
  assert.equal(resolve(query).status, "unavailable");
  assert.notEqual(https(query).status, "reachable");
  send("network.vpn.remote.connect", client, {
    routerId: router.id,
    clientPortId: portId,
    serverAddress,
    username,
    password,
  });
  assert.equal(resolve(query).address, "192.168.10.4");
  assert.equal(https(query).status, "reachable");
  const diagnostic = executeWindowsNetworkCommand({
    assembly: bank.assembly,
    assetId: client.id,
    portId,
    commandId,
    command: "ipconfig /all",
  });
  assert.match(diagnostic.output, /Carte VPN nomade[\s\S]*10\.10\.10\./);
  const r = reload(bank);
  assert.equal(r.query("network.vpn.remote.status", null, { clientId: client.id }).connected, false);
  assert.equal(resolve(r.query).status, "unavailable");
  assert.notEqual(https(r.query).status, "reachable");
});
