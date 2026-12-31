// Lecture d'une seule copie. Le plan du TP est fourni par l'appelant, jamais par le poste élève.
import { numberOf } from "./printer-web-v1.js";
function conforms(ip, plan, mode) {
  const n = numberOf(ip.address);
  if (
    n === null ||
    (plan.prefix != null && ip.prefix !== plan.prefix) ||
    (Object.hasOwn(plan, "gateway") && ip.gateway !== plan.gateway)
  )
    return false;
  if (ip.mode === "dhcp") return mode !== "printer" && ip.address === plan.lease;
  if (ip.mode !== "static" || mode === "windows") return false;
  const [start, end] = (plan.pool ?? []).map(numberOf);
  if (start == null || end == null || end < start) return null;
  const reserved = plan.reservations?.some(
    (r) => r.address === ip.address && r.mac && r.mac === ip.mac && r.allowStatic === true,
  );
  if (((n >= start && n <= end) || ip.address === plan.lease) && !reserved) return false;
  return ip.address === plan.fixed || (mode === "free" && (!!reserved || !!plan.extra?.includes(ip.address)));
}
export function readPrinterDiagnostic(
  trace,
  { pc, id, printerId, plan, mode = "printer", actorId, from = 1, strict = true } = {},
) {
  const missing = {
    coverage: "missing",
    communication: null,
    resolved: null,
    conformity: null,
    procedure: null,
    test: null,
    preview: null,
  };
  if (
    !Array.isArray(trace?.entries) ||
    !pc ||
    !printerId ||
    !Number.isSafeInteger(id) ||
    !["printer", "windows", "free"].includes(mode) ||
    !plan ||
    numberOf(plan.lease) === null ||
    numberOf(plan.fixed) === null ||
    plan.fixed === plan.lease
  )
    return missing;
  let observed = null;
  let correction = null,
    attempt = null,
    printed = null,
    preview = null,
    delivery = null,
    violation = null,
    actorOK = true;
  let failure = null,
    ports = null,
    scan = null,
    tcp = null,
    first = null,
    seen = false,
    communication = null;
  const submissions = new Map();
  for (const e of trace.entries) {
    const seq = e.sequence;
    if (seq < from) continue;
    const local = e.targetId === pc,
      physical = e.targetId === printerId;
    const mine = (!actorId || e.context?.actorId === actorId) && e.context?.provenance !== "system";
    const ok = e.outcome?.status === "reussie",
      d = e.r2?.detail033;
    if (local && e.source === "scanner.ip" && e.action === "scanner.ip.scan" && ok && mine && !first) {
      if (!d?.found) return missing;
      const hit = d.found.find((a) => a.assetId === printerId && a.ip === plan.lease);
      if (hit) scan = { seq, portId: hit.portId, completed: e.completionSequence };
      continue;
    }
    if (e.source !== "assembly" || e.action?.startsWith("winprint.cc")) continue;
    const native =
      physical && ["network.ipv4.set", "network.dhcp.request", "network.dhcp.release"].includes(e.action) && ok;
    if (native && !e.r2?.rows) return missing;
    const direct = native && e.r2.rows.some((r) => r.type === "interface");
    if (!direct && !e.action?.startsWith("winprint.")) continue;
    if (!direct && !d) {
      if (local || physical || e.action === "winprint.webSave") return missing;
      continue;
    }
    const op = d?.operation,
      web = d?.printerId === printerId;
    if (!local && !physical && !web) continue;
    seen = true;
    const before = d?.before?.installation,
      after = d?.after?.installation;
    if (ok && local && op === "remove" && d.changed && before?.id === id) {
      attempt = printed = preview = delivery = null;
      communication = false;
      actorOK = false;
    }
    const route =
      local &&
      op === "properties" &&
      ok &&
      d.changed &&
      (d.affectedIds?.includes(id) ||
        (after?.id === id && JSON.stringify(before?.endpoint) !== JSON.stringify(after.endpoint)));
    const device = direct || (web && op === "webSave" && ok && d.changed);
    const service =
      ok &&
      d?.changed &&
      ((local &&
        (op === "service" ||
          (op === "pause" && d.id === id) ||
          (op === "properties" && after?.id === id && after.driver !== before?.driver))) ||
        (physical && op === "paper"));
    if (route || device || service) {
      if (route || device) {
        if (!first) {
          first = seq;
          if (scan && scan.completed >= e.completionSequence) scan = null;
        }
        if ((mode === "printer" && route) || (mode === "windows" && device)) violation ??= seq;
        if (!mine || !local || direct) actorOK = false;
      }
      correction = seq;
      attempt = printed = preview = delivery = communication = null;
      if (direct) observed = null;
      if (device && !direct) {
        observed = { ...d.after, mac: d.mac };
        if (local && d.connectedIds) communication = d.connectedIds.includes(id);
      }
      if (route && after?.id === id && d.identification)
        communication = d.identification.device?.assetId === printerId;
    }
    if (ok && web && op === "webView" && d.page === "tcp" && d.before) observed = { ...d.before, mac: d.mac };
    if (!first && mine && ok && local) {
      if (
        op === "view" &&
        d.installation?.id === id &&
        ["ports", "configure"].includes(d.page) &&
        d.endpoint?.ip === plan.fixed
      )
        ports = seq;
      if (
        op === "webView" &&
        web &&
        d.page === "tcp" &&
        d.before?.mode === "dhcp" &&
        d.before.address === plan.lease
      )
        tcp = { seq, portId: d.portId };
    }
    if (
      physical &&
      mine &&
      ok &&
      op === "preview" &&
      d.pc === pc &&
      d.id === id &&
      printed &&
      d.jobId === printed.jobId &&
      d.nativeId === printed.nativeId
    )
      preview = seq;
    if (!local || d?.id !== id) continue;
    if (op === "test" && mine) {
      if (ok && d.changed) {
        submissions.set(d.jobId, { seq, endpoint: d.endpoint });
        if (correction && first) {
          attempt = { seq, jobId: d.jobId };
          printed = preview = null;
        }
      } else if (!ok) {
        attempt = printed = preview = null;
      }
    }
    if (op !== "advance" || !d.automatic || !d.test || !d.changed) continue;
    if (d.after?.status === "blocked") {
      const previous = submissions.get(d.jobId);
      if (
        !first &&
        previous?.endpoint?.ip === plan.fixed &&
        previous.endpoint.number === 9100 &&
        d.endpoint?.ip === plan.fixed &&
        d.after.reason === "printer_unreachable"
      )
        failure = seq;
      if (attempt?.jobId === d.jobId) attempt = printed = preview = null;
      communication = d.device?.assetId === printerId;
      delivery = null;
    }
    if (!ok || d.after?.status !== "printed" || d.device?.assetId !== printerId || !d.nativeId) continue;
    if (!d.physical || d.physical.address !== d.endpoint?.ip || d.endpoint.number !== 9100) return missing;
    communication = true;
    delivery = { seq, jobId: d.jobId, nativeId: d.nativeId, physical: d.physical };
    if (attempt?.jobId === d.jobId && seq > attempt.seq) printed = delivery;
  }
  if (!seen) return missing;
  const config = delivery?.physical ?? observed;
  const conformity =
    communication === false ? false : communication && config ? conforms(config, plan, mode) : null;
  const prior = { failure, ports, scan: scan?.seq ?? null, tcp: tcp?.seq ?? null };
  const required = !strict || (Object.values(prior).every(Boolean) && scan.portId === tcp.portId);
  return {
    coverage: "observed",
    prior,
    first,
    correction,
    violation,
    communication,
    resolved: communication === true && !!delivery,
    conformity,
    attempt,
    test: printed,
    preview,
    procedure: !!(actorOK && first && !violation && conformity && required && printed && preview),
  };
}
