// Adaptation C². La session et les droits sont relus à chaque appel.
// Les objets natifs et les anciennes affectations ne sortent pas de l'assemblage.
export function readDomainMachineMemberships(request, {query, machines, profileFor, exportIdentity}) {
 const {sourceMachineId, actorSessionId} = request;
 const deny = code => ({success:false, code});
 if (![sourceMachineId, actorSessionId].every(v => typeof v === "string" && v && v.trim() === v))
  return deny("invalid_query");
 const session = profileFor(sourceMachineId, actorSessionId);
 if (!session?.active || session.machineId !== sourceMachineId || session.id !== actorSessionId)
  return deny("session_invalid");
 const ask = request => query({type:"identity.query", request});
 const state = exportIdentity();
 const actor = state.accounts.find(a => a.id === session.accountId);
 if (!state.domain) return deny("domain_not_configured");
 if (actor?.kind !== "domain" || actor.ownerId !== state.domain.id ||
     !ask({type:"identity.administration", machineId:sourceMachineId, accountId:actor.id,
           reference:{engine:"identity-access", id:actor.id, context:actor.ownerId}}).data?.allowed)
  return deny("administrator_required");
 const status = ask({type:"domain.status", sourceMachineId});
 if (!status.success || !status.data?.directoryAvailable)
  return deny(status.data?.code || status.code || "domain_controller_unavailable");

 const memberships = new Map(state.machineMemberships.map(m => [m.machineId, m]));
 const items = [];
 for (const machineId of new Set(machines.map(m => m.assetId))) {
  // Même périmètre que le sélecteur d'ordinateurs du lot AD.
  if (!ask({type:"identity.machine", machineId}).success) continue;
  const entry = memberships.get(machineId);
  const joined = entry?.joined === true;
  items.push({machineId, joined, ouId:joined ? (entry.ouId ?? null) : null});
 }
 return {success:true, code:"ok", data:{items}};
}
