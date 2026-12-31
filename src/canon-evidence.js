// Ne jamais déduire une réception de la seule demande de lecture.
export function readCanonEvidence(trace, {
  scanner,
  pc,
  actorId,
  from = 1
} = {}) {
  const missing = {
    coverage: "missing",
    technical: null,
    procedure: null,
    verified: null,
    disclosures: []
  };
  if (!scanner || !pc || !Array.isArray(trace?.entries)) return missing;
  let start = null,
    last = null,
    verified = false,
    failed = false,
    firstDelivery = false,
    prior = true;
  const disclosures = [],
    moves = new Map();
  let safe = false,
    removed = false,
    plugged = false;
  for (const e of trace.entries) {
    if (e.sequence < from || e.source !== "assembly") continue;
    const mine = !actorId || e.context?.actorId === actorId;
    const ok = e.outcome?.status === "reussie";
    if (e.action === "storage.usb.mount" || e.action === "storage.usb.remove") {
      const m = e.r2?.detail295;
      if (!ok || !m?.spaceId) continue;
      const mount = e.action === "storage.usb.mount";
      moves.set(m.spaceId, mount && mine ? e.targetId : null);
      if (last?.spaceId === m.spaceId) {
        if (!mount && e.targetId === scanner) removed = safe && mine;
        plugged = removed && mount && mine && e.targetId === pc;
      }
      continue;
    }
    if (!mine || ![scanner, pc].includes(e.targetId)) continue;
    const d = e.r2?.detail033;
    if (!d) {
      if (e.action?.startsWith("winprint.canon") || e.action === "scan.submit" && e.targetId === scanner && (e.r2?.limite || Object.hasOwn(e.request?.params ?? {}, "id"))) return {
        ...missing,
        disclosures
      };
      continue;
    }
    if (d.scanner !== scanner) continue;
    if (e.action === "scan.submit" && d.disclosed && ok && d.success) disclosures.push({
      sequence: e.sequence,
      scanId: d.scanId,
      delivery: e.outcome.result?.result?.delivery
    });
    if (d.operation === "canonLegacy" && ok) {
      firstDelivery = true;
      last = null;
      verified = false;
    }
    if (e.action === "winprint.canonStart" && d.changed) {
      start = ok ? d.id : null;
      last = null;
      verified = false;
      safe = removed = plugged = false;
    }
    if (e.action === "winprint.canonCancel" && ok) {
      start = null;
      last = null;
    }
    if (e.action === "scan.submit" && d.operation === "canonSend" && d.id === start && d.pc === pc) {
      start = null;
      if (!ok && d.right && d.correct && !firstDelivery) failed = true;
      if (ok && d.success) {
        if (!firstDelivery) prior = !d.requireFailure || failed;
        firstDelivery = true;
        last = d;
        safe = removed = plugged = false;
        if (d.spaceId && moves.get(d.spaceId) !== scanner) last = {
          ...d,
          missingMount: true
        };
      }
    }
    if (!last || !ok) continue;
    if (e.action === "winprint.canonEject" && d.spaceId === last.spaceId) safe = true;
    if (e.action === "winprint.canonView" && d.pc === pc && d.id === last.id && d.scanId === last.scanId) {
      verified = true;
      if (last.spaceId && !d.safe) plugged = false;
    }
  }
  if (!last) return {
    ...missing,
    coverage: failed || start || disclosures.length ? "partial" : "missing",
    failed,
    disclosures,
    confidentialityError: disclosures.length > 0
  };
  const technical = !!(last.right && last.correct && last.scanId);
  const usb = !last.spaceId || !!(plugged && !last.missingMount);
  const confidentialityError = disclosures.length > 0;
  return {
    coverage: "observed",
    scanId: last.scanId,
    technical,
    verified,
    failed,
    prior,
    usb,
    disclosures,
    confidentialityError,
    procedure: technical && verified && usb && prior && !(last.strict && confidentialityError)
  };
}
