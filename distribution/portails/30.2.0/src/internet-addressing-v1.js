import {classifyIPv4} from "../vendor/ipcalc/address-classification.js";
import {numberToIPv4} from "../vendor/ipcalc/ipv4.js";
import {ipv4ToInt} from "./r2d3-core.js?v=1.3.0";

// Bloc public réservé à la simulation automatique dans R2D3.
export const automaticInternetBlock="92.64.0.0/12";
const automaticFirst=ipv4ToInt(automaticInternetBlock.split("/")[0]);
const automaticSize=2**20;
const slotSize=16;
const slots=automaticSize/slotSize;
export const internetDns=["80.10.246.2","80.10.246.129"];

export function publicIpv4(address){
 return ipv4ToInt(address)!==null&&classifyIPv4(address).type==="global";
}

export function networkOf(address,prefix){
 const value=ipv4ToInt(address);
 if(value===null||!Number.isInteger(prefix)||prefix<1||prefix>30)return null;
 const size=2**(32-prefix),first=Math.floor(value/size)*size;
 return {first,last:first+size-1};
}

export function isAutomaticInternetAddress(address){
 const value=ipv4ToInt(address);
 return value!==null&&value>=automaticFirst&&value<automaticFirst+automaticSize;
}

export function validInternetDomain(domain){
 const {network,prefix}=domain??{};
 const bounds=networkOf(network,prefix);
 return [28,29].includes(prefix)&&!!bounds&&bounds.first===ipv4ToInt(network)&&bounds.first%slotSize===0&&
  publicIpv4(network)&&isAutomaticInternetAddress(network)&&isAutomaticInternetAddress(numberToIPv4(bounds.last));
}

export function allocateInternetDomain(ordinal,domains,reserved){
 const used=new Set(domains.map(x=>Math.floor((ipv4ToInt(x.network)-automaticFirst)/slotSize)));
 const reservedSlots=new Set(reserved.map(ipv4ToInt).filter(x=>x!==null).map(x=>Math.floor((x-automaticFirst)/slotSize)));
 const prefix=ordinal%2?28:29;
 for(let probe=0;probe<slots;probe++){
  // Odd stride visits the entire IPv4 slot space without depending on inventory order.
  const slot=((ordinal+probe)*834997) % slots;
  if(used.has(slot)||reservedSlots.has(slot))continue;
  const network=numberToIPv4(automaticFirst+slot*slotSize);
  if(validInternetDomain({network,prefix}))return {network,prefix};
 }
 return null;
}

export function internetPool(domain,exclusions=[]){
 const bounds=networkOf(domain.network,domain.prefix);
 const low=bounds.first+(domain.prefix===29?1:2);
 const high=bounds.last-(domain.prefix===29?2:1);
 return {id:"internet-wan",start:numberToIPv4(low),end:numberToIPv4(high),prefix:domain.prefix,
  gateway:numberToIPv4(domain.prefix===29?bounds.last-1:bounds.first+1),dns:[...internetDns],
  leaseSeconds:3600,exclusions:[...new Set(exclusions.map(ipv4ToInt).filter(n=>n!==null&&n>=low&&n<=high))].sort((a,b)=>a-b).map(numberToIPv4)};
}

export function internetAddressPlan(domain){
 const {last}=networkOf(domain.network,domain.prefix);
 const {start,end,gateway,dns}=internetPool(domain);
 return {network:domain.network,prefix:domain.prefix,gateway,dns,
  automatic:{start,end},broadcast:numberToIPv4(last)};
}

export function staticInternetPlan(address,prefix){
 const bounds=networkOf(address,prefix);
 if(!bounds||!publicIpv4(address)||!publicIpv4(numberToIPv4(bounds.first))||
    !publicIpv4(numberToIPv4(bounds.last))||bounds.first<automaticFirst+automaticSize&&bounds.last>=automaticFirst)
  return null;
 const size=bounds.last-bounds.first+1;
 const gateway=numberToIPv4((bounds.first/size)%2?bounds.last-1:bounds.first+1);
 return {network:numberToIPv4(bounds.first),prefix,gateway};
}
