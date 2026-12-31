// Lecture d’une trace individuelle. Une preuve absente ne vaut jamais réussite.
export function readControlCenterEvidence(
  trace,
  { pc, scanner, actorId, from = 1, requirePlacement = false, requireConnection = false } = {},
) {
  const missing = { coverage: "missing", technical: null, procedure: null, reproduced: null, verified: null };
  if (!pc || !scanner || !Array.isArray(trace?.entries)) return missing;
  let last = null,
    start = null,
    save = null,
    read = null,
    failed = false;
  const viewed = new Set(),
    gestures = new Map();
  for (const e of trace.entries) {
    if (e.sequence < from || e.source !== "assembly") continue;
    if (e.action === "cable.attach" || e.action === "cable.connect") {
      if (e.outcome?.status === "reussie" && e.revisionAfter > e.revisionBefore)
        gestures.set(e.operationId, { kind: "connection", event: e });
      continue;
    }
    if (!e.action?.startsWith("winprint.cc") || (e.targetId !== pc && e.targetId !== scanner)) continue;
    const d = e.r2?.detail033;
    if (!d || d.operation !== e.action.slice(9)) return missing;
    if (d.scanner !== scanner) continue;
    if (d.operation === "ccOriginal") {
      if (d.changed && save) last = null;
      if (
        e.targetId === scanner &&
        d.success &&
        d.changed &&
        d.after === true &&
        e.outcome?.status === "reussie"
      )
        gestures.set(e.operationId, { kind: "placement", source: d.source, event: e });
      continue;
    }
    if (d.pc !== pc || !d.assessment) continue;
    const mine = !actorId || e.context?.actorId === actorId;
    const ok = mine && d.success && e.outcome?.status === "reussie";
    if (d.operation === "ccStart" && d.changed) {
      start = ok ? d.acquisitionId : null;
      save = null;
      read = null;
      viewed.clear();
    }
    if (mine && !d.success && ["denied", "offline"].includes(d.code)) failed = true;
    if (d.operation === "ccRead" && d.acquisitionId === start && ok)
      read = { ...d, sequence: e.sequence, actor: e.context?.actorId };
    if (d.operation === "ccSave" && d.acquisitionId === start && ok && read) save = d;
    if (d.operation === "ccView" && d.acquisitionId === save?.acquisitionId && ok) viewed.add(d.page);
    if (mine) last = d.assessment;
  }
  if (
    !last ||
    (last.saved && !save) ||
    (last.reproduced && !failed) ||
    (last.verified && viewed.size !== save?.count)
  )
    return missing;
  // La référence vient de la lecture effective. Un autre câble, une pose
  // remplacée ou une commande sans changement ne peuvent s'y substituer.
  const result = { coverage: "observed", ...last, acquisitionId: save?.acquisitionId ?? null };
  for (const [kind, required, flag] of [
    ["placement", requirePlacement || last.requirePlacement, "placedByActor"],
    ["connection", requireConnection || last.requireConnection, "connectedByActor"],
  ]) {
    const key = read?.[kind + "Id"],
      gesture = gestures.get(key);
    const valid =
      key &&
      gesture?.kind === kind &&
      gesture.event.sequence < read.sequence &&
      (kind !== "placement" || gesture.source === read.source);
    if (required && key && !valid) return missing;
    const ctx = valid ? gesture.event.context : null;
    result[kind + "ActorId"] = ctx?.actorId ?? null;
    result[flag] =
      !!ctx?.actorId &&
      ctx.actorId === (actorId ?? read.actor) &&
      ["actor", "student"].includes(ctx.provenance);
    if (required && !result[flag] && result.procedure !== null) result.procedure = false;
  }
  return result;
}
