import { parseSmbUnc } from "./smb-scan-client-v1.js";
export const options = {
  color: ["Auto (Coul./N&B)", "Quadrichromie", "Noir et blanc", "Niveaux de gris"],
  dpi: [200, 300, 600],
  size: ["A4", "A3", "A5"],
  format: ["PDF", "JPEG", "TIFF"],
  sides: ["Recto", "Recto verso"]
};
export const defaults = {
  color: options.color[0],
  dpi: 300,
  size: "A4",
  format: "PDF",
  sides: "Recto"
};
const keys = {
  smtp: "to",
  smb: "path",
  cloud: "folderId",
  usb_key: "spaceId"
};
const text = x => typeof x === "string" && x.length > 0 && x.length <= 255 && x.trim() === x && !/[\x00-\x1f]/.test(x);
const email = x => text(x) && /^[^\s@,;]+@[^\s@,;]+$/.test(x);
const valid = x => x && Object.keys(options).every(k => options[k].includes(x[k])) && Object.keys(x).every(k => Object.hasOwn(options, k));
const norm = x => x.toLowerCase();
function route(p) {
  const k = keys[p?.destination];
  return Object.hasOwn(keys, p?.destination) && text(p[k]) && (k !== "to" || email(p.to)) && (k !== "path" || !!parseSmbUnc(p.path));
}
export function canonConfig(raw = []) {
  if (!Array.isArray(raw)) throw Error("Liste des photocopieurs invalide.");
  const seen = new Set();
  return raw.map(d => {
    const g = d?.goal,
      contacts = d?.contacts ?? [];
    if (!text(d?.scanner) || seen.has(d.scanner) || !Array.isArray(contacts) || !contacts.every(email) || d.plate !== undefined && typeof d.plate !== "boolean" || d.cloud && (!text(d.cloud.url) || !text(d.cloud.login)) || g && (!route(g) || !text(g.pc) || !valid({
      ...defaults,
      ...g.settings
    }) || !["strict", "report"].includes(g.confidentiality ?? "strict") || g.requireFailure !== undefined && typeof g.requireFailure !== "boolean" || g.accountId !== undefined && !text(g.accountId))) throw Error("Configuration de numérisation invalide.");
    seen.add(d.scanner);
    return {
      scanner: d.scanner,
      contacts: [...contacts],
      plate: d.plate ?? false,
      ...(d.cloud ? {
        cloud: {
          login: d.cloud.login,
          url: d.cloud.url
        }
      } : {}),
      ...(g ? {
        goal: {
          destination: g.destination,
          [keys[g.destination]]: g[keys[g.destination]],
          pc: g.pc,
          settings: {
            ...defaults,
            ...g.settings
          },
          requireFailure: g.requireFailure ?? false,
          confidentiality: g.confidentiality ?? "strict",
          ...(g.accountId ? {
            accountId: g.accountId
          } : {})
        }
      } : {})
    };
  });
}
export function smbPath(host, share) {
  if (typeof host !== "string" || typeof share !== "string") return null;
  const server = host.startsWith("\\\\") ? host.slice(2) : host,
    folder = share.startsWith("\\") ? share.slice(1) : share;
  const path = "\\\\" + server + "\\" + folder;
  return parseSmbUnc(path) ? path : null;
}
export const validContact=value=>email(value)&&value.length<=254;
export function restoreCanon(saved = [], scans) {
  if (!Array.isArray(saved) || new Set(saved.map(s => s.scanner)).size !== saved.length) throw Error("Historique Canon invalide.");
  for (const s of saved) {
    if(s.extraContacts!==undefined&&(!Array.isArray(s.extraContacts)||!s.extraContacts.every(validContact)||new Set(s.extraContacts.map(x=>x.toLowerCase())).size!==s.extraContacts.length))throw Error("Carnet incorrect.");
    const attempts = scans[s.scanner]?.attempts;
    if (!Array.isArray(attempts) || typeof s.plate !== "boolean" || !Array.isArray(s.jobs) || s.jobs.some((j, i) => {
      const a = attempts[Number(j.scanId?.split("-")[1]) - 1];
      if (j.status === "done" && (!a || a.id !== j.scanId || j.destination === "smtp" && (!text(j.delivery?.serverId) || !Array.isArray(j.delivery.messageIds) || !j.delivery.messageIds.length || !j.delivery.messageIds.every(text)) || j.destination === "smb" && ![j.delivery?.fileId, j.delivery?.shareId, j.delivery?.folderId].every(text))) return true;
      return j.id !== i + 1 || !valid(j.settings) || !text(j.name) || typeof j.original !== "boolean" || !["pending", "cancelled", "failed", "done"].includes(j.status) || j.status === "pending" && (i !== s.jobs.length - 1 || !route(j)) || j.status === "done" && (!route(j) || a?.status !== "termine" || a.document !== j.name || a.destination !== j.destination);
    })) throw Error("Historique de numérisation incohérent.");
  }
  return structuredClone(saved);
}
export function isCanon(asset, config) {
  return asset?.scanner && !/brother/i.test(asset.manufacturer ?? "") && (!!config || /canon|imagerunner/i.test([asset.manufacturer, asset.model].join(" ")));
}
export function current(state, scanner, config) {
  return state.find(s => s.scanner === scanner) ?? {
    scanner,
    plate: config?.plate ?? false,
    jobs: []
  };
}
export function mounted(query, scanner) {
  return query({
    type: "storage.usb.list"
  }).spaces?.find(s => s.mount?.assetId === scanner);
}
export function prepareJob(p, s, query, acquisition) {
  if (!valid(p.settings) || !text(p.name) || p.name.length > 48 || /[\\/:*?"<>|,]/.test(p.name) || p.name.endsWith(".") || !Object.hasOwn(keys, p.destination)) return null;
  const ext = {
    PDF: "pdf",
    JPEG: "jpg",
    TIFF: "tif"
  }[p.settings.format];
  const k = keys[p.destination],
    value = text(p[k]) ? p[k] : "";
  const j = {
    id: s.jobs.length + 1,
    destination: p.destination,
    [k]: value,
    settings: {
      ...p.settings
    },
    original: s.plate,
    name: p.name + "." + ext,
    status: "pending"
  };
  if (k === "path") {
    const paths = query({
      type: "scan.smb.config",
      targetId: s.scanner
    }).paths ?? [];
    j.path = paths.find(x => norm(x) === norm(value)) ?? value;
  }
  if (!route(j)) j.error = "Destination non valide.";else if (!acquisition && j.settings.sides !== "Recto") j.error = "Placer les originaux recto verso dans le chargeur.";else if (k === "folderId" && j.settings.format === "PDF" && j.settings.dpi === 200) j.error = "Choisir 300 ou 600 ppp pour le PDF.";else if (k === "spaceId" && (mounted(query, s.scanner)?.id !== value || s.ejected === value)) j.error = "Support mémoire non disponible.";
  if (j.error) j.status = "failed";
  return j;
}
export function requestFor(j) {
  return {
    document: j.name,
    destination: j.destination,
    [keys[j.destination]]: j[keys[j.destination]]
  };
}
export function assess(j, goal) {
  if (!goal) return {};
  const k = keys[j.destination];
  const right = j.destination === goal.destination && (["path", "to"].includes(k) ? norm(j[k]) === norm(goal[k]) : j[k] === goal[k]) && (!goal.accountId || j.accountId === goal.accountId);
  const correct = j.original && Object.entries(goal.settings).every(([k, v]) => v === j.settings[k]);
  const disclosed = j.destination === "smtp" && j.status === "done" && !right;
  return {
    right,
    correct,
    disclosed,
    strict: goal.confidentiality === "strict",
    requireFailure: goal.requireFailure,
    pc: goal.pc
  };
}
// Vérifier le fichier dans son service de destination, avec les droits du poste courant.
export function available(j, pc, sessionId, query) {
  if (j.status !== "done") return false;
  const read = (type, params = {}) => query({
    type,
    targetId: pc,
    ...params
  });
  switch (j.destination) {
    case "usb_key":
      {
        const key = read("storage.usb.list").spaces?.find(s => s.id === j.spaceId && s.mount?.assetId === pc);
        return !!key && read("storage.files", {
          letter: key.mount.letter
        }).files?.includes(j.name);
      }
    case "smtp":
      {
        const inbox = sessionId ? read("outlook.messages", {
          sessionId,
          email: j.to
        }) : read("mail.inbox");
        return inbox.messages?.some(m => (!m.serverId || m.serverId === j.delivery?.serverId) && j.delivery?.messageIds.includes(m.canonicalId ?? m.id) && norm(m.accountEmail ?? m.to) === norm(j.to) && m.folder === "inbox" && m.attachments?.some(a => a.name === j.name));
      }
    case "smb":
      {
        if (!sessionId || !j.delivery) return false;
        const {
          folderId,
          shareId,
          fileId
        } = j.delivery;
        return read("identity.query", {
          request: {
            type: "smb.folderBrowse",
            sessionId,
            folderId,
            shareId
          }
        }).data?.files?.some(f => f.id === fileId && f.name === j.name);
      }
    case "cloud":
      return !!j.accountId && read("cloud.status").identity?.accountId === j.accountId && read("cloud.files", {
        folderId: j.folderId
      }).files?.includes(j.name);
  }
}
export function transfer(state, type, spaceId, asset) {
  for (const s of state) {
    if (s.ejected === spaceId) delete s.ejected;
    for (const j of s.jobs) {
      if (j.spaceId !== spaceId) continue;
      if (j.status === "pending") {
        j.status = "failed";
        j.error = "Support retiré.";
      }
      if (j.status !== "done") continue;
      if (type === "storage.usb.remove" && s.scanner === asset) {
        j.unsafe = !!j.unsafe || !j.ejected;
        j.removed = true;
      }
      if (type === "storage.usb.mount" && j.removed) j.mountedAt = asset;
    }
  }
}

// Les pièces mobiles sont indépendantes des positions des originaux.
// Les commandes mécaniques gardent leur trace générique dans l’hôte.
const parts=["lid","one","two"];
export function validateHardware(h){
 if(!h||typeof h!=="object"||Array.isArray(h)||Object.keys(h).some(k=>!parts.includes(k)||typeof h[k]!=="boolean"))
  throw Error("État mécanique invalide.");
}
export function moveHardware(s,p,actorId){
 if(!parts.includes(p.part)||typeof p.open!=="boolean"||p.part==="lid"&&s.jobs.at(-1)?.status==="pending")
  return {success:false,code:"hardware_unavailable",message:"Manipulation indisponible."};
 const before=s.hardware?.[p.part]??false;
 s.hardware={...s.hardware,[p.part]:p.open};
 return {success:true,code:"hardware_updated",part:p.part,before,after:p.open,actorId:actorId??null};
}

// Les parcs antérieurs ne décrivent que la présence de papier dans le premier bac.
export function trays(asset,state,legacyPaper){
 if(!/C3826i\b/i.test(asset?.model??""))return null;
 const capacities=[1,2].map(n=>asset.values?.["printer_bac"+n]??550);
 const stock=state.paperStock??[legacyPaper?capacities[0]:0,0];
 if(!Array.isArray(stock)||stock.length!==2||capacities.some((max,i)=>
   !Number.isSafeInteger(max)||max<1||!Number.isSafeInteger(stock[i])||stock[i]<0||stock[i]>max))
  throw Error("Stock de papier Canon incohérent.");
 return capacities.map((capacity,i)=>({capacity,count:stock[i],open:!!state.hardware?.[i?"two":"one"]}));
}
export function supply(trays,sheets){
 const counts=trays.map(t=>t.count);
 for(const [i,t] of trays.entries()){
  if(t.open)continue;
  const used=Math.min(sheets,t.count);
  counts[i]-=used;sheets-=used;
 }
 return sheets?null:counts;
}
