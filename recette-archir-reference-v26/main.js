import {startReference} from "./fixture.js";
import {mountArchirCore} from "../recette-archir-v26/src/archir-ui-v1.js";
import {mountParkView} from "../recette-archir-v26/src/assembly-park-ui-v1.js";
import {mountAssemblyAdmin} from "../recette-archir-v26/src/assembly-network-admin-ui-v1.js";
import {mountAssemblyNetwork} from "../recette-archir-v26/src/assembly-network-ui-v1.js";
import {mountAssemblyServices} from "../recette-archir-v26/src/assembly-services-ui-v1.js";
import {mountAssemblyMailInbox} from "../recette-archir-v26/src/assembly-mail-inbox-ui-v1.js";
import {mountAssemblyCabling} from "../recette-archir-v26/src/assembly-cabling-ui-v1.js";
import {mountIdentityLogin} from "../recette-archir-v26/vendor/identity-access-v1/identity-login-ui-v1.js";

const element = id => document.getElementById(id);
const status = element("status");
element("reset").onclick = () => {
 if (window.confirm("Rétablir les réglages initiaux du banc de recette ?")) location.reload();
};
try {
 const {assembly, observations} = startReference();
 let sequence = 0;
 const commandId = () => "interactive-" + (++sequence);
 const mount = (id, view, options = {}) => view({root:element(id), assembly, commandId, ...options});
 const catalog = mount("inventory", mountParkView);
 const cabling = mount("cabling", mountAssemblyCabling);
 mount("archir", mountArchirCore, {
  onOpenAsset(id) { if (catalog.selectAsset(id)) element("inventory").scrollIntoView(); },
  onOpenCable(id) { if (cabling.selectCable(id)) element("cabling").scrollIntoView(); }
 });
 mount("places", mountParkView, {mode:"places"});
 mount("admin", mountAssemblyAdmin, {mountIdentityLogin});
 mount("network", mountAssemblyNetwork);
 mount("services", mountAssemblyServices);
 mount("mail", mountAssemblyMailInbox);
 const sessions = observations.filter(o => o.result.session).map(o => o.result.session.vpnAddress);
 status.textContent = "VPN nomades actifs au chargement · " + sessions.join(" et ");
} catch (error) {
 status.textContent = "Impossible d’initialiser le banc · " + error.message;
 throw error;
}
