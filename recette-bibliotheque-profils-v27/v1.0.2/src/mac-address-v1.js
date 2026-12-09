/* Attribution MAC pédagogique : fonction utilitaire du registre, sans état global.
 * Les identités attribuées appartiennent aux interfaces du parc, pas à ce module.
 */
import {findManufacturerOui} from "./mac-oui-registry-v1.js";

export function normalizeInterfaceMac(value){
 if(typeof value!=="string"||!/^([0-9a-f]{2}-){5}[0-9a-f]{2}$/i.test(value))return null;
 const mac=value.toUpperCase();
 if((parseInt(mac.slice(0,2),16)&1)!==0||mac==="00-00-00-00-00-00")return null;
 return mac;
}

const format=(prefix,suffix)=>(prefix+suffix.toString(16).padStart(6,"0")).toUpperCase().match(/../g).join("-");

// FNV-1a, déterministe sans API réseau ni générateur aléatoire.
function suffixFor(assetId,interfaceId){
 let hash=2166136261;
 for(const c of JSON.stringify([assetId,interfaceId])){
  hash=Math.imul(hash^c.charCodeAt(0),16777619)>>>0;
 }
 return hash&0xffffff;
}

export function allocateInterfaceMac({manufacturer,assetId,interfaceId,occupied=[]}={}){
 if(typeof assetId!=="string"||!assetId||typeof interfaceId!=="string"||!interfaceId)
  throw Error("Identité d’interface requise pour l’attribution MAC");
 const used=new Set();
 for(const mac of occupied){
  const key=normalizeInterfaceMac(mac);
  if(!key)throw Error("Adresse MAC occupée invalide");
  used.add(key);
 }
 // Préfixe local unicast, distinct des générateurs historiques 02-00-00/01/02.
 const prefix=findManufacturerOui(manufacturer)?.prefix??"020003";
 const start=suffixFor(assetId,interfaceId);
 for(let offset=0;offset<0x1000000;offset++){
  const mac=format(prefix,(start+offset)&0xffffff);
  if(normalizeInterfaceMac(mac)&&!used.has(mac))return mac;
 }
 throw Error("Espace d’adresses MAC épuisé pour ce préfixe");
}
