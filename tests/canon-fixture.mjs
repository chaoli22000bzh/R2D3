import { agency, directory, email, password, url } from "./agency-v27.mjs";
import { emptyGeneralScenario } from "../src/general-profiles-v27.js";
import { exportAutonomousPark, preparePark, resolveSmbCredential } from "../src/general-park-v28.js";
import { createFunctionalHost } from "../src/functional-host-v26.js";
import * as identityModule from "../vendor/identity-access-v1/identity-access-core.js";
export const targets = {
  usb_key: {
    spaceId: "usb-1"
  },
  smtp: {
    to: email
  },
  smb: {
    path: String.raw`\\SRV-AGENCE\Comptabilite`
  },
  cloud: {
    folderId: "folder-1"
  }
};
export const cloudLogin = {
  url,
  login: "lea",
  password
};
export const smbLogin = {
  server: "SRV-AGENCE",
  login: "AGENCE\\lea",
  password: "0"
};
export function fixture(destination, extra = {}) {
  const h = agency(),
    {
      send,
      pc,
      mfc,
      srv,
      bank
    } = h;
  const {
    serverAdmin: manage,
    sessionId,
    dl
  } = directory(h);
  const folderId = manage("folder.create", {
    machineId: srv.id,
    parentId: null,
    name: "Comptabilite"
  }).folder.id;
  const shareId = manage("share.create", {
    machineId: srv.id,
    folderId,
    name: "Comptabilite"
  }).share.id;
  manage("ntfs.setPermission", {
    folderId,
    principalId: dl,
    level: "write",
    inheritable: true
  });
  manage("share.setPermission", {
    shareId,
    principalId: dl,
    level: "write"
  });
  send("scan.smb.configure", mfc, {
    paths: [targets.smb.path]
  });
  const sender = "scan@agence.test";
  send("scan.smtp.configure", mfc, {
    email: sender,
    host: "smtp.agence.test",
    port: "587",
    security: "starttls",
    username: sender,
    password
  });
  const cfg = bank.serviceDefinitions().mail.servers[0].scenario.accounts.find(a => a.email === email);
  send("outlook.operation", pc, {
    sessionId,
    account: {
      id: "accueil",
      email,
      type: cfg.type,
      ...cfg.settings
    },
    operation: "validate",
    data: {}
  });
  const scenario = emptyGeneralScenario();
  scenario.canonScan = [{
    scanner: mfc.id,
    plate: true,
    contacts: [email, sender],
    cloud: {
      url,
      login: "lea"
    },
    goal: {
      pc: pc.id,
      destination,
      ...targets[destination],
      ...extra
    }
  }];
  const raw = exportAutonomousPark(bank, scenario);
  bank.destroy();
  return {
    raw,
    pc,
    mfc,
    srv,
    sessionId
  };
}
let serial = 0;
export function open({
  raw,
  pc,
  mfc,
  srv,
  sessionId,actorId="user-4",storageV29=false
}) {
  raw = JSON.parse(JSON.stringify(raw));
  const {
    scenario,
    initialAssembly
  } = preparePark({
    mode: "import",
    raw,
    identityModule,storageV29
  });
  const context = {
    actorId,
    provenance: "student"
  };
  const bank = createFunctionalHost({
    scenario,
    initialAssembly,
    identityModule,
    resolveSmbCredential,
    authoring: true,storageV29,
    scope: raw.scope,
    clock: () => new Date().toISOString(),
    can: () => true,
    getContext: () => context,
    initialUsers: raw.users
  });
  bank.restore(raw);
  const send = (type, params = {}, asset = mfc) => {
    const r = bank.assembly.dispatch({
      commandVersion: 1,
      id: "canon-" + ++serial,
      type,
      targetId: asset.id,
      params
    });
    if (r.status !== "applied") throw Error(type + " " + JSON.stringify(r));
    return r.result;
  };
  const files = () => bank.assembly.query({
    type: "winprint.canonFiles",
    targetId: pc.id,
    sessionId
  }).files;
  const save = () => exportAutonomousPark(bank, scenario);
  return {
    bank,
    context,
    send,
    save,
    files,
    pc,
    mfc,
    srv,
    sessionId
  };
}
