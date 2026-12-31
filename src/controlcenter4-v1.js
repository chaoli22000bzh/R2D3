// Acquisition locale Brother. Les pages et le résultat sont produits par l’assemblage.
export const types = [
  "Windows Bitmap (*.bmp)",
  "JPEG (*.jpg)",
  "TIFF monopage (*.tif)",
  "TIFF multipage (*.tif)",
  "Graphiques de réseau transférable (*.png)",
  "PDF monopage (*.pdf)",
  "PDF multipage (*.pdf)",
  "PDF/A monopage (*.pdf)",
  "PDF/A multipage (*.pdf)",
  "PDF sécurisé monopage (*.pdf)",
  "PDF sécurisé multipage (*.pdf)",
  "PDF interrogeable monopage (*.pdf)",
  "PDF interrogeable multipage (*.pdf)",
  "Microsoft Office Word (*.docx)",
  "Microsoft Office PowerPoint (*.pptx)",
  "Microsoft Office Excel (*.xlsx)",
];
export const folderNames = ["Bureau", "Documents", "Images", "Numérisations"];
export const colorNames = ["Noir et blanc", "Gris (Diffusion d’erreur)", "Gris véritable", "Couleur 24 bits"];
export const resolution = [100, 150, 200, 300, 400, 600].map((n) => n + " x " + n + " ppp");
export const sizes = ["A4 210 x 297 mm (8.3 x 11.7 pouces)", "A5 148 x 210 mm", "Lettre 215,9 x 279,4 mm"];
export const defaults = () => ({
  type: 5,
  name: "Scan",
  folder: 0,
  pre: false,
  dpi: 2,
  color: 3,
  size: 0,
  continuous: true,
  show: true,
  ask: false,
  quality: 2,
  light: 0,
  contrast: 0,
  hide: false,
});
export const extension = (d) => types[d.type].split("*.")[1].slice(0, -1);
export const filename = (d) => d.name + "." + extension(d);

const integer = (n, max, min = 0) => Number.isInteger(n) && n >= min && n <= max;
const flags = ["pre", "continuous", "show", "ask", "hide"];
function valid(c) {
  return (
    c &&
    Object.keys(c).length === Object.keys(defaults()).length &&
    typeof c.name === "string" &&
    c.name.length <= 70 &&
    !!c.name.trim() &&
    !/[<>:"/\\|?*\x00-\x1f]|[. ]$/.test(c.name) &&
    integer(c.type, 8) &&
    integer(c.folder, 3) &&
    integer(c.color, 3) &&
    integer(c.dpi, 5) &&
    integer(c.size, 2) &&
    integer(c.quality, 5, 1) &&
    integer(c.light, 50, -50) &&
    integer(c.contrast, 50, -50) &&
    flags.every((k) => typeof c[k] === "boolean")
  );
}
const fresh = (pc, scanner) => ({
  pc,
  scanner,
  profile: defaults(),
  files: [],
  serial: 0,
  job: null,
  offline: false,
  connected: false,
  denied: false,
  lateNetwork: false,
  lateSave: false,
});
export const local = (state, pc, scanner) =>
  state.sessions.find((s) => s.pc === pc && s.scanner === scanner) ?? fresh(pc, scanner);
export function centerConfig(config = {}) {
  const invalid = () => {
    throw Error("Configuration ControlCenter4 invalide");
  };
  if (!config || typeof config !== "object" || Array.isArray(config)) invalid();
  const { devices = [], stations = [] } = config;
  if (!Array.isArray(devices) || !Array.isArray(stations)) invalid();
  const used = new Set();
  for (const d of devices) {
    if (
      !d ||
      typeof d.scanner !== "string" ||
      used.has(d.scanner) ||
      ["adf", "plate"].some((k) => k in d && typeof d[k] !== "boolean")
    )
      invalid();
    used.add(d.scanner);
  }
  used.clear();
  for (const s of stations) {
    if (
      !s ||
      typeof s.pc !== "string" ||
      typeof s.scanner !== "string" ||
      !Array.isArray(s.denied ?? []) ||
      s.denied?.some((i) => !integer(i, 3))
    )
      invalid();
    const key = JSON.stringify([s.pc, s.scanner]);
    if (used.has(key)) invalid();
    used.add(key);
    const g = s.goal;
    if (
      g !== undefined &&
      (!g ||
        !["plate", "adf"].includes(g.source) ||
        ![undefined, null, "denied", "offline"].includes(g.failure) ||
        !integer(g.type, 8) ||
        !integer(g.dpi, 5) ||
        !integer(g.color, 3) ||
        !integer(g.size, 2) ||
        !integer(g.folder, 3) ||
        ["preview", "requirePlacement", "requireConnection"].some((k) => k in g && typeof g[k] !== "boolean"))
    )
      invalid();
  }
  return { devices, stations };
}
const empty = () => ({ devices: [], sessions: [] });
export function restoreCenter(raw, registry) {
  if (raw === undefined) return empty();
  const reject = () => {
    throw Error("État ControlCenter4 incompatible");
  };
  const pages = (a) =>
    Array.isArray(a) && a.length <= 50 && a.every((x) => ["bon", "blank", "1", "2"].includes(x));
  if (!raw || !Array.isArray(raw.devices) || !Array.isArray(raw.sessions)) reject();
  const gesture = (g) =>
    g == null ||
    (typeof g.operationId === "string" &&
      g.operationId.length > 0 &&
      (g.actorId === null || typeof g.actorId === "string"));
  const keys = new Set();
  for (const d of raw.devices) {
    if (
      !d ||
      !gesture(d.adfPlacement) ||
      !gesture(d.platePlacement) ||
      keys.has(d.scanner) ||
      !registry.getAsset(d.scanner) ||
      typeof d.adf !== "boolean" ||
      typeof d.plate !== "boolean" ||
      !integer(d.rev, Number.MAX_SAFE_INTEGER)
    )
      reject();
    keys.add(d.scanner);
  }
  for (const s of raw.sessions) {
    const key = JSON.stringify([s?.pc, s?.scanner]);
    if (
      !s ||
      !gesture(s.connection) ||
      keys.has(key) ||
      !registry.getAsset(s.pc) ||
      !registry.getAsset(s.scanner) ||
      !valid(s.profile) ||
      !integer(s.serial, Number.MAX_SAFE_INTEGER) ||
      !Array.isArray(s.files) ||
      !["offline", "connected", "denied", "lateNetwork", "lateSave"].every((k) => typeof s[k] === "boolean")
    )
      reject();
    keys.add(key);
    let last = 0;
    for (const f of [...s.files, ...(s.job ? [s.job] : [])]) {
      if (
        !f ||
        !gesture(f.placement) ||
        !gesture(f.connection) ||
        !valid(f.cfg) ||
        !integer(f.id, s.serial, last + 1) ||
        !integer(f.rev, Number.MAX_SAFE_INTEGER) ||
        typeof f.preview !== "boolean" ||
        !pages(f.pages)
      )
        reject();
      last = f.id;
      if (f === s.job) continue;
      if (
        !f.pages.length ||
        !Array.isArray(f.seen) ||
        new Set(f.seen).size !== f.seen.length ||
        f.seen.some((i) => !integer(i, f.pages.length - 1)) ||
        f.multi !== [3, 6, 8].includes(f.cfg.type) ||
        !Array.isArray(f.names) ||
        f.names.length !== (f.multi ? 1 : f.pages.length) ||
        f.names.some((n) => typeof n !== "string")
      )
        reject();
    }
  }
  return structuredClone(raw);
}
export function originals(state, scanner, config) {
  const seed = config.devices?.find((d) => d.scanner === scanner);
  return (
    state.devices.find((d) => d.scanner === scanner) ?? {
      scanner,
      adf: seed?.adf === true,
      plate: seed?.plate === true,
      rev: 0,
    }
  );
}
function device(state, scanner, config) {
  const d = originals(state, scanner, config);
  if (!state.devices.includes(d)) state.devices.push(d);
  return d;
}
function session(state, pc, scanner) {
  const s = local(state, pc, scanner);
  if (!state.sessions.includes(s)) state.sessions.push(s);
  return s;
}
// L'ordre reste acquis même si la liaison est coupée de nouveau ou la copie rouverte.
export function connection(state, pc, scanner, gesture) {
  const s = session(state, pc, scanner);
  if (!s.connected && !s.offline) s.lateNetwork = true;
  s.connection = gesture;
  s.connected = true;
}
export function assessment(s, d, goal, actorId) {
  const f = s.files.at(-1),
    c = f?.cfg;
  const saved = !!f && f.id === s.serial && f.rev === d.rev && !f.pages.includes("blank");
  const verified = saved && f.seen.length === f.pages.length;
  const failure = goal?.failure;
  const reproduced = failure === "offline" ? s.offline : failure === "denied" ? s.denied : null;
  const late = failure === "offline" ? s.lateNetwork : failure === "denied" ? s.lateSave : false;
  const prior = failure ? reproduced && !late : null;
  const source = !!f && f.pages.join(",") === (goal?.source === "adf" ? "1,2" : "bon");
  const correct = !!c && ["type", "dpi", "folder", "color", "size"].every((k) => c[k] === goal?.[k]);
  const technical = goal ? !!(saved && correct && source && f.names.length === 1) : saved;
  // Le document initial ou une simple consultation ne valent pas une pose.
  const requirePlacement = goal?.requirePlacement === true,
    requireConnection = goal?.requireConnection === true;
  const placedByActor = !!actorId && !!f?.placement && f.placement.actorId === actorId;
  const connectedByActor = !!actorId && !!f?.connection && f.connection.actorId === actorId;
  return {
    requirePlacement,
    requireConnection,
    placedByActor,
    connectedByActor,
    saved,
    verified,
    reproduced,
    prior,
    technical,
    procedure: goal
      ? !!(
          technical &&
          verified &&
          (!requirePlacement || placedByActor) &&
          (!requireConnection || connectedByActor) &&
          (!failure || prior) &&
          (!goal.preview || f.preview)
        )
      : null,
  };
}
function names(s, f) {
  const count = f.multi ? 1 : f.pages.length;
  const taken = new Set(
    s.files.filter((x) => x.cfg.folder === f.cfg.folder).flatMap((x) => x.names.map((n) => n.toLowerCase())),
  );
  return Array.from({ length: count }, (_, i) => {
    const base = f.cfg.name + (count > 1 ? "_" + String(i + 1).padStart(3, "0") : "");
    let name = base + "." + extension(f.cfg),
      n = 1;
    while (taken.has(name.toLowerCase())) name = base + " (" + ++n + ")." + extension(f.cfg);
    return name;
  });
}
export function operateCenter({ state, config, pc, scanner, op, p, online, actorId, operationId }) {
  const d = device(state, scanner, config);
  const detail = { operation: "cc" + op, pc, scanner, changed: false };
  const finish = (code, success = true) => {
    // La trace exportable ne contient ni chemin personnel ni nom libre du fichier.
    const packet = structuredClone(detail);
    for (const key of ["settings", "before", "after"])
      if (packet[key] && typeof packet[key] === "object") delete packet[key].name;
    return { success, code, detail033: { ...packet, code, success } };
  };
  if (op === "Original") {
    if (!["plate", "adf"].includes(p.source) || typeof p.loaded !== "boolean")
      return finish("invalid_original", false);
    detail.before = d[p.source];
    detail.after = p.loaded;
    detail.source = p.source;
    if (d[p.source] !== p.loaded) {
      d[p.source] = p.loaded;
      d[p.source + "Placement"] = p.loaded ? { actorId, operationId } : null;
      d.rev++;
      detail.changed = true;
    }
    return finish("original");
  }
  const policy = config.stations?.find((x) => x.pc === pc && x.scanner === scanner);
  const s = session(state, pc, scanner);
  const done = (code, ok = true) => {
    detail.assessment = assessment(s, d, policy?.goal, actorId);
    return finish(code, ok);
  };
  const fail = (code) => done(code, false);
  const job = s.job;
  if (op === "Open" || op === "Discard") {
    detail.defaults = p.defaults === true;
    if (op === "Open") detail.settings = s.profile;
    return done(op === "Open" ? "opened" : "discarded");
  }
  if (op === "Defaults") {
    if (!valid(p.cfg)) return fail("invalid_settings");
    detail.before = s.profile;
    detail.after = p.cfg;
    detail.renamed = s.profile.name !== p.cfg.name;
    detail.changed = Object.keys(s.profile).some((k) => s.profile[k] !== p.cfg[k]);
    s.profile = p.cfg;
    return done("defaults");
  }
  if (op === "View") {
    const f = s.files.find((x) => x.id === p.id);
    if (!f || !integer(p.page, f.pages.length - 1)) return fail("missing_page");
    detail.acquisitionId = f.id;
    detail.page = p.page + 1;
    detail.count = f.pages.length;
    if (!f.seen.includes(p.page)) {
      f.seen.push(p.page);
      detail.changed = true;
    }
    return done("viewed");
  }
  if (op === "Start") {
    if (!valid(p.cfg)) return fail("invalid_settings");
    if (job) detail.replaces = job.id;
    detail.changed = true;
    detail.settings = p.cfg;
    detail.acquisitionId = ++s.serial;
    s.job = null;
    if (!online) {
      if (!s.offline) s.lateNetwork = s.connected;
      s.offline = true;
      return fail("offline");
    }
    if (p.cfg.pre && d.adf) return fail("preview_adf");
    s.job = { id: s.serial, cfg: p.cfg, pages: [], rev: d.rev, preview: p.cfg.pre };
    if (p.cfg.pre) detail.preview = d.plate ? "bon" : "blank";
    return done(p.cfg.pre ? "preview" : "started");
  }
  if (!job || job.id !== p.id) return fail("stale_job");
  detail.acquisitionId = job.id;
  if (op === "Cancel") {
    s.job = null;
    detail.changed = true;
    return done("cancelled");
  }
  if (op === "Read") {
    if (!online || (job.rev !== d.rev && !job.pages.length)) {
      s.job = null;
      detail.changed = true;
      if (!online) {
        s.offline = true;
        return fail("offline");
      }
      return fail("original_changed");
    }
    if (job.pages.length && !job.cfg.continuous) return fail("already_read");
    const batch = d.adf ? ["1", "2"] : [d.plate ? "bon" : "blank"];
    if (job.pages.length + batch.length > 50) return fail("page_limit");
    detail.source = d.adf ? "adf" : "plate";
    // Références figées au moment de la lecture, avant de vider le chargeur.
    job.placement = d[detail.source + "Placement"] ?? null;
    job.connection = s.connection ?? null;
    detail.placementId = job.placement?.operationId ?? null;
    detail.connectionId = job.connection?.operationId ?? null;
    if (d.adf) {
      d.adfPlacement = null;
      d.adf = false;
      d.rev++;
    }
    job.rev = d.rev;
    job.pages.push(...batch);
    detail.pages = batch;
    detail.count = job.pages.length;
    detail.changed = true;
    return done("acquired");
  }
  if (
    op !== "Save" ||
    !job.pages.length ||
    !integer(p.folder, 3) ||
    (!job.cfg.ask && p.folder !== job.cfg.folder)
  )
    return fail("invalid_save");
  s.job = null;
  detail.changed = true;
  job.cfg.folder = p.folder;
  detail.settings = job.cfg;
  detail.count = job.pages.length;
  detail.preview = job.preview;
  if (policy?.denied?.includes(p.folder)) {
    if (!s.denied) s.lateSave = s.files.length > 0;
    s.denied = true;
    return fail("denied");
  }
  job.multi = [3, 6, 8].includes(job.cfg.type);
  job.names = names(s, job);
  job.seen = [];
  s.files.push(job);
  detail.fileCount = job.names.length;
  detail.pages = job.pages;
  return done("saved");
}
