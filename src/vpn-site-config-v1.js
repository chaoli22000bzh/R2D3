/* Canonical multi-VPN configuration, independent of runtime reachability. */
import {networkOf} from "./internet-addressing-v1.js";
const clone=x=>JSON.parse(JSON.stringify(x));
const text=x=>typeof x==="string"&&x.trim().length>0;
const ip=x=>typeof x==="string"&&/^\d{1,3}(\.\d{1,3}){3}$/.test(x)&&x.split(".").every(n=>Number(n)<=255);
const integerPort=n=>Number.isInteger(n)&&n>=1&&n<=65535;
const metric=n=>Number.isSafeInteger(n)&&n>=1;
const transport=t=>!!t&&["tcp","udp"].includes(t.protocol)&&integerPort(t.port);
const keys=(items,fn)=>new Set(items.map(fn)).size===items.length;
const number=x=>x.split(".").reduce((v,n)=>(v*256+Number(n))>>>0,0);
const format=n=>[24,16,8,0].map(b=>(n>>>b)&255).join(".");
export const vpnSelectorKey=s=>s.network+"/"+s.prefix;
export function vpnSelector(address,prefix){
 if(!ip(address)||!Number.isInteger(prefix)||prefix<1||prefix>30)return null;
 const n=networkOf(address,prefix);
 return n?{network:format(n.first),prefix}:null;
}
function validSelector(s){
 return !!s&&ip(s.network)&&vpnSelector(s.network,s.prefix)?.network===s.network;
}
function validSelectors(items,empty=false){
 return Array.isArray(items)&&(empty||items.length>0)&&items.every(validSelector)&&keys(items,vpnSelectorKey);
}
export function vpnSelectorsOverlap(a,b){
 const left=networkOf(a.network,a.prefix),right=networkOf(b.network,b.prefix);
 return !!left&&!!right&&left.first<=right.last&&right.first<=left.last;
}
export function vpnSelectorIncludes(s,address){
 if(!ip(address))return false;
 const n=networkOf(s.network,s.prefix),v=number(address);
 return !!n&&v>=n.first&&v<=n.last;
}
function legacyValid(t){
 return !!t&&text(t.wanPortId)&&text(t.lanPortId)&&t.wanPortId!==t.lanPortId&&ip(t.peerAddress)&&
  validSelector({network:t.remoteNetwork,prefix:t.remotePrefix})&&typeof t.enabled==="boolean"&&
  (t.sharedKey===undefined||text(t.sharedKey));
}
export function validSiteVpnTunnel(t){
 if(!t||!text(t.id)||!text(t.wanPortId)||!Array.isArray(t.lanPortIds)||
    !t.lanPortIds.every(p=>text(p)&&p!==t.wanPortId)||!keys(t.lanPortIds,p=>p)||
    !ip(t.peerAddress)||typeof t.enabled!=="boolean"||!metric(t.metric)||
    (t.legacy!==undefined&&t.legacy!==true)||
    (!text(t.sharedKey)&&!(t.legacy===true&&t.sharedKey===undefined))||
    !validSelectors(t.localNetworks,t.legacy===true)||!validSelectors(t.remoteNetworks))return false;
 if(t.peerTunnelId!==undefined&&!text(t.peerTunnelId))return false;
 if(t.transport!==undefined&&!transport(t.transport))return false;
 if(t.publishedAddress!==undefined&&(!ip(t.publishedAddress)||!transport(t.transport)||!integerPort(t.publishedPort)))return false;
 if(t.publishedAddress===undefined&&t.publishedPort!==undefined)return false;
 if(t.peerPort!==undefined&&(!transport(t.transport)||!integerPort(t.peerPort)))return false;
 return true;
}
export function validSiteVpnStorage(c){
 if(c.siteVpns!==undefined){
  return c.siteVpn==null&&Array.isArray(c.siteVpns)&&c.siteVpns.every(validSiteVpnTunnel)&&keys(c.siteVpns,t=>t.id)&&
   (c.siteVpnSequence===undefined||Number.isSafeInteger(c.siteVpnSequence)&&c.siteVpnSequence>=0);
 }
 return c.siteVpn==null||legacyValid(c.siteVpn);
}
export function siteVpnTunnels(c){
 if(!c)return [];
 if(Array.isArray(c.siteVpns))return clone(c.siteVpns);
 if(!c.siteVpn)return [];
 const t=c.siteVpn,lan=c.interfaces?.[t.lanPortId],local=vpnSelector(lan?.address,lan?.prefix);
 return [{id:"legacy-site-vpn",legacy:true,wanPortId:t.wanPortId,lanPortIds:[t.lanPortId],
  peerAddress:t.peerAddress,localNetworks:local?[local]:[],remoteNetworks:[{network:t.remoteNetwork,prefix:t.remotePrefix}],
  ...(t.sharedKey===undefined?{}:{sharedKey:t.sharedKey}),enabled:t.enabled,metric:1}];
}
export function validRemoteVpnStorage(c){
 const v=c.remoteVpn;
 if(v==null)return true;
 if(!text(v.wanPortId)||!text(v.lanPortId)||v.wanPortId===v.lanPortId||
    !validSelector({network:v.vpnNetwork,prefix:v.vpnPrefix})||typeof v.enabled!=="boolean")return false;
 const users=v.accounts??(v.username!==undefined?[{username:v.username,password:v.password,enabled:true}]:null);
 if(!Array.isArray(users)||!users.every(u=>u&&text(u.username)&&typeof u.password==="string"&&u.password.length>0&&typeof u.enabled==="boolean")||
    !keys(users,u=>u.username.trim().toLowerCase()))return false;
 const dns=v.dnsServers??(v.dnsServer?[v.dnsServer]:[]);
 return Array.isArray(dns)&&dns.length<=2&&dns.every(ip)&&keys(dns,x=>x)&&
  (v.transport===undefined||transport(v.transport));
}

// A keyless singleton may be imported, but an ordinary mutation cannot create
// a new keyless tunnel or repurpose the old one.
export function validSiteVpnMutation(before,after){
 const old=siteVpnTunnels(before);
 return siteVpnTunnels(after).every(t=>{
  if(text(t.sharedKey))return true;
  const previous=old.find(p=>p.id===t.id&&p.legacy===true&&p.sharedKey===undefined);
  return !!previous&&t.legacy===true&&previous.wanPortId===t.wanPortId&&
   previous.peerAddress===t.peerAddress&&JSON.stringify(previous.lanPortIds)===JSON.stringify(t.lanPortIds)&&
   JSON.stringify(previous.remoteNetworks)===JSON.stringify(t.remoteNetworks)&&
   (!Array.isArray(after.siteVpns)||JSON.stringify(previous.localNetworks)===JSON.stringify(t.localNetworks))&&
   t.publishedAddress===undefined&&t.peerPort===undefined&&t.transport===undefined;
 });
}
