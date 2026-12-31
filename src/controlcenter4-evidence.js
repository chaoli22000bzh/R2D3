// Lecture d’une trace individuelle. Une preuve absente ne vaut jamais réussite.
export function readControlCenterEvidence(trace, { pc, scanner, actorId, from = 1 } = {}) {
  const missing = { coverage: "missing", technical: null, procedure: null, reproduced: null, verified: null };
  if (!pc || !scanner || !Array.isArray(trace?.entries)) return missing;
  let last = null,
    start = null,
    save = null,
    read = false,
    failed = false;
  const viewed = new Set();
  for (const e of trace.entries) {
    if (e.sequence < from || e.source !== "assembly" || !e.action?.startsWith("winprint.cc")) continue;
    if (e.targetId !== pc && e.targetId !== scanner) continue;
    const d = e.r2?.detail033;
    if (!d || d.operation !== e.action.slice(9)) return missing;
    if (d.scanner !== scanner) continue;
    if (d.operation === "ccOriginal") {
      if (d.changed && save) last = null;
      continue;
    }
    if (d.pc !== pc || !d.assessment) continue;
    const mine = !actorId || e.context?.actorId === actorId;
    const ok = mine && d.success && e.outcome?.status === "reussie";
    if (d.operation === "ccStart" && d.changed) {
      start = ok ? d.acquisitionId : null;
      save = null;
      read = false;
      viewed.clear();
    }
    if (mine && !d.success && ["denied", "offline"].includes(d.code)) failed = true;
    if (d.operation === "ccRead" && d.acquisitionId === start && ok) read = true;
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
  return { coverage: "observed", ...last, acquisitionId: save?.acquisitionId ?? null };
}
