/* M06 : façade consommateur du registre natif. L'assemblage conserve sa
 * propre façade autorisée ; aucune règle de câblage n'est réimplémentée.
 * Voir le témoin M04 graphicalRegistry et cabling-actions canonique. */
import {mountCablingFrontpanel as mount} from "../assembly-park-demo/shared/cabling-frontpanel.js";
import {connectorsForPoints} from "../assembly-park-demo/shared/cabling-actions.js";
export {arrangePorts,buildFrontpanelSnapshot} from "../assembly-park-demo/shared/cabling-frontpanel.js";
export {connectorsForPoints,attachExistingCable,detachExistingCable} from "../assembly-park-demo/shared/cabling-actions.js";
export function connectNewCable(registry,from,to){
 return registry.connectNewCable(from,to,connectorsForPoints(registry,from,to));
}
export function mountCablingFrontpanel({registry,...options}={}){
 return mount({...options,registry:{...registry,connectNewCable:(from,to)=>connectNewCable(registry,from,to)}});
}
