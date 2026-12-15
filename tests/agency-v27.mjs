import {assertRefus} from "./assert-refus-v29.mjs";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { prepareGeneralPark, resolveSmbCredential } from "../recette-convergence-generale-v27/scenario.js";
import { createFunctionalHost } from "../src/functional-host-v26.js";
import * as identityModule from "../vendor/identity-access-v1/identity-access-core.js";
import { defaultNetworkProfiles, networkFamily } from "../src/network-library-v1.js";

const identityTemplate = JSON.parse(
  readFileSync(new URL("../vendor/identity-access-v1/cybernet.json", import.meta.url)),
);

export const eth = (a) => a.ports.find((p) => p.type === "ethernet-rj45").id;
export const email = "lea@agence.test",
  password = "demo-agence",
  url = "https://cloud.agence.test";
export function openAgency(raw, mode = "empty") {
  let sequence = 0;
  const commandId = () => (raw ? "reprise-" : "agence-") + ++sequence;
  const context = { actorId: "user-4", provenance: "student" };
  // Conserver le contrat historique à la création. Une sauvegarde du produit
  // avec réserve doit être relue avec les mêmes contrôles USB que son émetteur.
  const storageV29 = Object.hasOwn(raw?.assembly?.modules?.storage ?? {}, "usbReserveId");
  const { scenario, initialAssembly } = prepareGeneralPark({
    storageV29,
    mode: raw ? "import" : mode,
    identityTemplate,
    raw,
    identityModule,
    commandId,
  });
  const bank = createFunctionalHost({
    storageV29,
    scenario,
    initialAssembly,
    identityModule,
    resolveSmbCredential,
    commandId,
    authoring: true,
    scope: { studentId: "eleve-recette", tpId: "convergence-generale-v27" },
    clock: () => "2026-12-13T10:00:00Z",
    getContext: () => context,
    can: (action) => action !== "services.configure" || context.actorId === "user-7",
    initialUsers: {
      format: "r2d3-users",
      version: 1,
      nextId: 8,
      services: [],
      users: ["Camille", "Noa", "Marc", "Alex"].map((firstName, i) => ({
        firstName,
        lastName: "Agence",
        id: "user-" + (4 + i),
        active: true,
        supportLevel: [1, 2, 2, 0][i],
        serviceIds: [],
        assetIds: [],
        accountRefs: [],
      })),
    },
  });
  if (raw) bank.restore(raw);
  const query = (type, target, params = {}) => bank.assembly.query({ type, targetId: target?.id, ...params });
  const dispatch = (type, target, params = {}) =>
    bank.assembly.dispatch({
      commandVersion: 1,
      id: commandId(),
      type,
      targetId: target.id ?? target,
      params,
    });
  function send(type, target, params) {
    const r = dispatch(type, target, params);
    assert.equal(r.status, "applied", type + JSON.stringify(r));
    assert.equal(r.result.success, true, type + JSON.stringify(r.result));
    return r.result;
  }
  return { bank, context, query, dispatch, send };
}
export function agency() {
  const host = openAgency(),
    { bank, context, query, send } = host;
  assert.deepEqual(query("asset.list").assets, []);
  function make(name, model = "Ordinateur") {
    const profile = query("profile.list").profiles.find((p) => p.name === model);
    const r = bank.parc.create(profile.id, name);
    assert.equal(r.status, "applied", JSON.stringify(r));
    return r.result.asset;
  }
  const dc = make("DC-AGENCE"),
    support = make("PC-SUPPORT");
  assert.equal(bank.parc.field(dc.id, "type_ordinateur", "Serveur").status, "applied");
  const pc = make("PC-ACCUEIL"),
    srv = make("SRV-AGENCE"),
    mfc = make("MFC-ACCUEIL", "Photocopieur multifonction laser couleur");
  const dns = make("DNS"), dhcp = make("DHCP");
  context.actorId="user-7";
  for(const [asset,service] of [[dns,"dns"],[dhcp,"dhcp"]]){
    assert.equal(bank.parc.field(asset.id,"type_ordinateur","Serveur").status,"applied");
    send("network.hosted",asset,{service,action:"install"});
  }
  context.actorId="user-4";
  assert.equal(bank.parc.field(srv.id, "type_ordinateur", "Serveur").status, "applied");
  assert.equal(bank.parc.field(pc.id, "type_ordinateur", "PC fixe").status, "applied");
  const profile = defaultNetworkProfiles().find((p) => networkFamily(p) === "switch-l2");
  const sw = send("asset.library.create", "registry", { profile, info: { name: "SW-ACCUEIL" } }).asset;
  const ports = sw.ports.filter((p) => p.type === "ethernet-rj45");
  const cables = [dns, dhcp, srv, mfc, pc, dc, support].map((asset, i) => {
    const portId = eth(asset);
    const cable = send("cable.create", "registry").cable;
    send("cable.attach", cable, { end: 0, portId });
    send("cable.attach", cable, { end: 1, portId: ports[i].id });
    send("network.ipv4.set", asset, {
      portId,
      configuration: {
        status: "disconnected",
        gateway: asset === pc ? null : "192.168.10.1",
        ...(asset === pc
          ? { mode: "dhcp", address: null, prefix: null, dns: [] }
          : { mode: "static", address: "192.168.10." + (2 + i), prefix: 24, dns: ["192.168.10.2"] }),
      },
    });
    return cable;
  });
  send("network.dhcp.configure", dhcp, {
    configuration: {
      assetId: dhcp.id,
      enabled: true,
      pools: [
        {
          id: "accueil",
          start: "192.168.10.100",
          end: "192.168.10.120",
          prefix: 24,
          gateway: "192.168.10.1",
          dns: ["192.168.10.2"],
          leaseSeconds: 600,
        },
      ],
    },
  });
  send("network.dns.configure", dns, {
    configuration: {
      assetId: dns.id,
      enabled: true,
      zones: [
        {
          domain: "agence.test",
          records: ["smtp", "imap", "cloud", "srv-agence"].map((label) => ({
            name: label + ".agence.test",
            type: "A",
            value: "192.168.10.4",
            ttl: 120,
          })),
        },
      ],
    },
  });
  send("network.dhcp.request", pc, { portId: eth(pc) });
  assert.equal(
    query("network.dns.resolve", pc, { portId: eth(pc), name: "cloud.agence.test" }).address,
    "192.168.10.4",
  );
  const requester = bank.users.addUser({ firstName: "Léa", lastName: "Roux", assetIds: [pc.id, mfc.id] });
  const ticket = bank.tickets.command("create", {
    title: "Dossier accueil",
    requester,
    asset: mfc.id,
    assignee: context.actorId,
  });
  bank.tickets.command("start", { ticketId: ticket.id });
  const configure = (type, a, extra = {}) =>
    bank.configureServices({ type, assetId: a.id, portId: eth(a), ...extra });
  const before = bank.exportState();
  assert.throws(() => configure("identity.machine.add", srv, { login: "Admin" }), /autoris/i);
  assertRefus(before,bank.exportState(),"identity.machine.add");
  context.actorId = "user-7";
  for (const a of [srv, pc, mfc, dc]) configure("identity.machine.add", a, { login: "Admin" });
  configure("identity.domain.create", dc, { shortName: "AGENCE", dnsName: "agence.test", login: "gestion" });
  configure("identity.domain.join", pc);
  configure("identity.domain.join", srv);
  configure("identity.smb.enable", srv);
  for (const address of [email, "scan@agence.test"])
    configure("mail.account.add", srv, {
      email: address,
      password,
      protocol: "imap",
      smtpHost: "smtp.agence.test",
      incomingHost: "imap.agence.test",
    });
  configure("cloud.account.add", srv, { url, login: "lea", password, path: "/Accueil" });
  for (const a of [pc, mfc]) {
    configure("mail.client.add", a, { email });
    configure("cloud.client.add", a);
  }
  context.actorId = "user-4";
  return { ...host, make, support, pc, srv, mfc, sw, cables, ticket, requester };
}

export function directory(host) {
  const { bank, send, pc, srv } = host;
  const identity = (type, params, actorSessionId) =>
    send("identity.command", "identity", {
      request: { type, params, ...(actorSessionId ? { actorSessionId } : {}) },
    }).data;
  const open = (a, accountId) =>
    identity("session.open", { machineId: a.id, accountId, credentialRevision: 0 }).session.id;
  const state = bank.exportState().assembly.modules.identity;
  const admin = open(pc, state.accounts.find((a) => a.login === "gestion").id);
  const manage = (type, params) => identity(type, params, admin);
  const ownerId = state.domain.id;
  const create = (login) => manage("account.create", { kind: "domain", ownerId, login }).account.id;
  const lea = create("lea"),
    tech = create("support");
  const group = (kind, name) => manage("group.create", { kind, ownerId, name }).group.id;
  const gg = group("domain-global", "GG_Accueil"),
    dl = group("domain-local", "DL_Accueil_RW");
  const member = (groupId, memberType, memberId) =>
    manage("group.addMember", { groupId, memberType, memberId });
  member(gg, "account", lea);
  member(dl, "group", gg);
  const sessionId = open(pc, lea);
  const local = open(srv, state.accounts.find((a) => a.ownerId === srv.id).id);
  const serverAdmin = (type, params) => identity(type, params, local);
  return { serverAdmin, lea, tech, dl, sessionId };
}
