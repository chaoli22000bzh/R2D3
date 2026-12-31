import test from "node:test";
import assert from "node:assert/strict";
import { fixture, open, targets, cloudLogin, smbLogin } from "./canon-fixture.mjs";
import { readCanonEvidence } from "../src/canon-evidence.js";
import { defaults, smbPath } from "../src/canon-scan.js";
const cache = new Map();
function lab(destination = "smtp", goal = {}) {
  const key = JSON.stringify([destination, goal]);
  if (!cache.has(key)) cache.set(key, fixture(destination, goal));
  const data = cache.get(key),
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
for (const k of Object.keys(targets)) test("Canon • dépôt, vérification, export et reprise " + k, t => {
  const h = lab(k);
  t.after(() => h.bank.destroy());
  h.login();
  assert.ok(h.scan().success);
  assert.equal(h.proof().technical, true);
  assert.equal(h.proof().procedure, false);
  if (k === "usb_key") {
    assert.equal(h.view(1).success, false);
    h.send("winprint.canonEject", targets.usb_key);
    h.send("storage.usb.remove", targets.usb_key);
    h.plug(h.pc);
  }
  assert.equal(h.files().length, 1);
  assert.ok(h.view(1).success);
  assert.equal(h.proof().procedure, true);
  const raw = h.save(),
    restored = open({
      ...h.data,
      raw
    });
  t.after(() => restored.bank.destroy());
  assert.equal(h.proof(restored.save().pedagogicalTrace).procedure, true);
  assert.deepEqual(restored.save().autonomous, raw.autonomous);
  assert.equal(restored.save().assembly.modules.canonScan[0].jobs.length, 1);
});
test("E1 • ne jamais fusionner les segments SMB", t => {
  const h = lab("smb");
  t.after(() => h.bank.destroy());
  h.login();
  for (const x of ["Compta\\bilite", "Compta/bilite", "Comptabilite\\", "..", "\\\\Comptabilite", "Comptabilite "]) {
    assert.equal(smbPath("SRV-AGENCE", x), null);
    assert.equal(h.scan({
      path: "\\\\SRV-AGENCE\\" + x
    }).success, false);
  }
  assert.equal(h.files().length, 0);
  assert.ok(h.scan({
    path: smbPath("\\\\srv-agence", "\\COMPTABILITE")
  }).success);
  assert.equal(h.files().length, 1);
});
for (const confidentiality of ["report", "strict"]) test("E2 • erreur irréversible et nouveau succès " + confidentiality, t => {
  const h = lab("smtp", {
    confidentiality
  });
  t.after(() => h.bank.destroy());
  assert.equal(h.scan({
    to: "absent@agence.test"
  }).success, false);
  h.start({
    to: "scan@agence.test"
  });
  h.send("winprint.canonCancel", {
    id: 2
  });
  assert.equal(h.proof().disclosures.length, 0);
  assert.ok(h.scan({
    to: "scan@agence.test"
  }).success);
  assert.equal(h.view(3).success, false);
  assert.equal(h.proof().disclosures.length, 1);
  assert.ok(h.scan().success);
  assert.ok(h.view(4).success);
  const p = h.proof();
  assert.equal(p.disclosures.length, 1);
  assert.ok(p.disclosures[0].delivery.messageIds.length);
  assert.equal(p.technical, true);
  assert.equal(p.confidentialityError, true);
  assert.equal(p.procedure, confidentiality === "report");
  const restored = open({
    ...h.data,
    raw: h.save()
  });
  t.after(() => restored.bank.destroy());
  assert.deepEqual(h.proof(restored.save().pedagogicalTrace), p);
});
test("Canon • la panne doit précéder le premier succès", t => {
  for (const bypass of [true, false]) {
    const h = lab("smb", {
      requireFailure: true
    });
    t.after(() => h.bank.destroy());
    if (bypass) {
      h.login();
      h.scan();
      h.send("scan.smb.disconnect");
    }
    assert.equal(h.scan().success, false);
    h.login();
    assert.ok(h.scan().success);
    assert.ok(h.view(bypass ? 3 : 2).success);
    assert.equal(h.proof().technical, true);
    assert.equal(h.proof().procedure, !bypass);
  }
});
test("Canon • retrait sans éjection, la lecture reste possible", t => {
  const h = lab("usb_key");
  t.after(() => h.bank.destroy());
  h.login();
  h.scan();
  h.send("storage.usb.remove", targets.usb_key);
  h.plug(h.pc);
  assert.ok(h.view(1).success);
  assert.equal(h.proof().technical, true);
  assert.equal(h.proof().procedure, false);
});
test("Canon • vitre vide, mauvais réglage, autre acteur et annulation", t => {
  const h = lab();
  t.after(() => h.bank.destroy());
  h.send("winprint.canonOriginal", {
    loaded: false
  });
  h.scan();
  h.view(1);
  assert.equal(h.proof().technical, false);
  h.send("winprint.canonOriginal", {
    loaded: true
  });
  h.scan({}, {
    dpi: 200
  });
  h.view(2);
  assert.equal(h.proof().technical, false);
  h.scan();
  h.context.actorId = "user-5";
  h.view(3);
  assert.equal(h.proof().procedure, false);
  h.context.actorId = "user-4";
  h.view(3);
  assert.equal(h.proof().procedure, true);
  const trace = h.save().pedagogicalTrace;
  delete trace.entries.at(-1).r2;
  assert.equal(h.proof(trace).coverage, "missing");
  h.start();
  h.send("winprint.canonCancel", {
    id: 4
  });
  assert.notEqual(h.proof().procedure, true);
});
test("Canon • formats image, rejouer une tentative ou falsifier une réception", t => {
  const h = lab();
  t.after(() => h.bank.destroy());
  for (const format of ["JPEG", "TIFF"]) assert.ok(h.scan({}, {
    format
  }).success);
  assert.equal(h.files().length, 2);
  assert.throws(() => h.send("scan.submit", {
    canonId: 2
  }));
  const raw = h.save();
  raw.assembly.modules.canonScan[0].jobs[0].scanId = "scan-1000";
  assert.throws(() => open({
    ...h.data,
    raw
  }), /incohérent/);
});
test("Canon • formulaire historique et destinataires multiples", t => {
  const h = lab();
  t.after(() => h.bank.destroy());
  const r = h.send("scan.submit", {
    destination: "smtp",
    document: "Autre.pdf",
    to: "lea@agence.test;scan@agence.test"
  });
  assert.ok(r.success);
  h.scan();
  h.view(1);
  assert.ok(h.proof().technical);
  assert.equal(h.proof().procedure, false);
  assert.equal(h.proof().disclosures.length, 1);
  const trace = h.save().pedagogicalTrace;
  delete trace.entries.find(e => e.r2?.detail033?.operation === "canonLegacy").r2;
  assert.equal(h.proof(trace).coverage, "missing");
});
test("Canon • changement de technicien entre aperçu et envoi", t => {
  const h = lab();
  t.after(() => h.bank.destroy());
  h.start();
  h.context.actorId = "user-5";
  assert.throws(() => h.send("scan.submit", {
    canonId: 1
  }));
  assert.equal(h.files().length, 0);
  h.context.actorId = "user-4";
  assert.ok(h.send("scan.submit", {
    canonId: 1
  }).success);
  h.view(1);
  assert.equal(h.proof().procedure, true);
});
for (const k of ["smtp", "cloud"]) test("Canon • serveur indisponible puis rétabli " + k, t => {
  const h = lab(k, {
    requireFailure: true
  });
  t.after(() => h.bank.destroy());
  h.login();
  const service = enabled => h.send("network.setApplicationService", {
    portId: h.srv.ports.find(p => p.type === "ethernet-rj45").id,
    service: k === "smtp" ? "smtp" : "https",
    enabled
  }, h.srv);
  service(false);
  assert.equal(h.scan().success, false);
  assert.equal(h.proof().failed, true);
  assert.equal(h.proof().disclosures.length, 0);
  service(true);
  h.login();
  assert.ok(h.scan().success);
  assert.ok(h.view(2).success);
  assert.ok(h.proof().procedure);
});
test("Canon • interruption USB entre aperçu et écriture", t => {
  const h = lab("usb_key");
  t.after(() => h.bank.destroy());
  h.login();
  h.start();
  h.send("storage.usb.remove", targets.usb_key);
  h.plug(h.mfc);
  assert.throws(() => h.send("scan.submit", {
    canonId: 1
  }));
  assert.equal(h.files().length, 0);
  assert.equal(h.save().assembly.modules.canonScan[0].jobs[0].status, "failed");
});
test("Canon • session SMB fermée et contrôle d’une pièce jointe homonyme", t => {
  for (const k of ["smb", "smtp"]) {
    const h = lab(k);
    t.after(() => h.bank.destroy());
    h.login();
    h.scan();
    assert.throws(() => h.view(1, "session-99999"));
    if (k === "smtp") {
      h.scan({
        name: "Bon1"
      });
      assert.ok(h.view(1).success);
      assert.equal(h.proof().verified, false);
      assert.ok(h.view(2).success);
      assert.ok(h.proof().verified);
    }
  }
});
test("Canon • collision de fichier USB puis dépôt sous un nouveau nom", t => {
  const h = lab("usb_key", {
    requireFailure: true
  });
  t.after(() => h.bank.destroy());
  h.login();
  h.send("storage.file.write", {
    letter: "D:",
    file: "Bon1.pdf"
  });
  assert.equal(h.scan().code, "usb_file_exists");
  assert.equal(h.proof().failed, true);
  assert.ok(h.scan().success);
  h.send("winprint.canonEject", targets.usb_key);
  h.send("storage.usb.remove", targets.usb_key);
  h.plug(h.pc);
  assert.deepEqual(h.files().map(j => j.name), ["Bon2.pdf"]);
  assert.ok(h.view(2).success);
  assert.equal(h.proof().procedure, true);
});
test("Canon • la trace projetable conserve les références, sans identifiants de connexion", t => {
  const h = lab();
  t.after(() => h.bank.destroy());
  h.scan({
    to: "scan@agence.test"
  });
  h.scan();
  h.view(2);
  const entries = h.save().pedagogicalTrace.entries.filter(e => e.r2?.detail033?.operation?.startsWith("canon"));
  assert.equal(entries.length, 5);
  assert.doesNotMatch(JSON.stringify(entries), /@agence|demo-agence|Bon1|Bon2/);
  assert.equal(entries[1].request.params.destination, "smtp");
  assert.ok(entries[1].outcome.result.result.delivery.messageIds.length);
  assert.equal(entries[1].r2.detail033.disclosed, true);
});
