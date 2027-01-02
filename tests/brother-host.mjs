import { exportAutonomousPark, preparePark, resolveSmbCredential } from "../src/general-park-v28.js";
import { createFunctionalHost } from "../src/functional-host-v26.js";
import * as identityModule from "../vendor/identity-access-v1/identity-access-core.js";
export function open({
  raw,
  actorId,storageV29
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
  return {bank,save:()=>exportAutonomousPark(bank,scenario)};
}
